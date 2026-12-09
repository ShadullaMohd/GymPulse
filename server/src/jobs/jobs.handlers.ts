import type { Prisma } from '@prisma/client';
import { getCurrentHourInTimezone, getTodayInTimezone } from '@fitledger/shared';
import { prisma } from '../config/prisma.js';
import { logger } from '../config/logger.js';
import { reconcileGymMembershipStatuses } from '../modules/memberships/memberships.domain.js';
import {
  retryFailedWhatsAppMessages,
  sendAutomatedExpiryRemindersForGym,
  sendDailyOwnerReportWhatsAppForGym,
} from '../modules/whatsapp/whatsapp.service.js';

async function withJobLog<T extends Record<string, unknown>>(
  jobName: string,
  executionKey: string,
  gymId: string | null,
  fn: () => Promise<{ processedCount: number; details: T }>,
) {
  const started = await prisma.jobExecutionLog.create({
    data: {
      gymId,
      jobName,
      executionKey,
      status: 'STARTED',
    },
  });

  try {
    const result = await fn();
    await prisma.jobExecutionLog.update({
      where: { id: started.id },
      data: {
        status: 'SUCCESS',
        processedCount: result.processedCount,
        details: result.details as Prisma.InputJsonValue,
        finishedAt: new Date(),
      },
    });
    return result;
  } catch (err) {
    logger.error({ err, jobName, gymId }, 'Background job execution failed');
    await prisma.jobExecutionLog.update({
      where: { id: started.id },
      data: {
        status: 'FAILED',
        errorMessage: err instanceof Error ? err.message : 'Unknown job error',
        finishedAt: new Date(),
      },
    });
    throw err;
  }
}

export async function runGlobalReconciliationJob() {
  const key = `reconcile:${new Date().toISOString().slice(0, 13)}`;
  return withJobLog('MEMBERSHIP_RECONCILIATION', key, null, async () => {
    const gyms = await prisma.gym.findMany({
      where: { isActive: true },
      select: { id: true, timezone: true, expiryThresholdDays: true },
    });

    let updatedCount = 0;
    for (const gym of gyms) {
      const res = await reconcileGymMembershipStatuses(
        gym.id,
        gym.timezone,
        gym.expiryThresholdDays,
      );
      updatedCount += res.updatedCount;
    }

    return {
      processedCount: updatedCount,
      details: { gymsChecked: gyms.length, statusesUpdated: updatedCount },
    };
  });
}

export async function runGlobalReminderSweepJob() {
  const key = `reminders:${new Date().toISOString().slice(0, 13)}`;
  return withJobLog('WHATSAPP_EXPIRY_REMINDERS', key, null, async () => {
    const gyms = await prisma.gym.findMany({
      where: {
        isActive: true,
        whatsappIntegration: { isEnabled: true },
      },
      include: { whatsappIntegration: true },
    });

    let totalSent = 0;
    let totalFailed = 0;
    let totalSkipped = 0;

    for (const gym of gyms) {
      const cfg = gym.whatsappIntegration;
      if (!cfg) continue;
      const currentHour = getCurrentHourInTimezone(gym.timezone);
      if (currentHour < cfg.reminderSendHour) {
        continue;
      }
      await reconcileGymMembershipStatuses(gym.id, gym.timezone, gym.expiryThresholdDays);
      const res = await sendAutomatedExpiryRemindersForGym(gym.id);
      totalSent += res.sent;
      totalFailed += res.failed;
      totalSkipped += res.skipped;
    }

    return {
      processedCount: totalSent,
      details: { sent: totalSent, failed: totalFailed, skipped: totalSkipped },
    };
  });
}

export async function runGlobalRetryJob() {
  const key = `retry:${new Date().toISOString().slice(0, 16)}`;
  return withJobLog('WHATSAPP_RETRY_FAILED', key, null, async () => {
    const res = await retryFailedWhatsAppMessages();
    return {
      processedCount: res.retried,
      details: res,
    };
  });
}

export async function runGlobalOwnerReportSweepJob() {
  const key = `owner_report:${new Date().toISOString().slice(0, 13)}`;
  return withJobLog('DAILY_OWNER_WHATSAPP_REPORT', key, null, async () => {
    const gyms = await prisma.gym.findMany({
      where: {
        isActive: true,
        whatsappIntegration: { isEnabled: true, ownerReportEnabled: true },
      },
      include: { whatsappIntegration: true },
    });

    let sentCount = 0;
    for (const gym of gyms) {
      const cfg = gym.whatsappIntegration;
      if (!cfg) continue;
      const currentHour = getCurrentHourInTimezone(gym.timezone);
      if (currentHour < cfg.ownerReportHour) continue;
      const res = await sendDailyOwnerReportWhatsAppForGym(gym.id);
      if (res.sent) sentCount += 1;
    }

    return {
      processedCount: sentCount,
      details: { gymsChecked: gyms.length, reportsSent: sentCount },
    };
  });
}

export async function runGymAutomationCycle(gymId: string) {
  const gym = await prisma.gym.findUniqueOrThrow({ where: { id: gymId } });
  const todayIso = getTodayInTimezone(gym.timezone);

  return withJobLog('MANUAL_AUTOMATION_CYCLE', `manual:${gymId}:${Date.now()}`, gymId, async () => {
    const reconciled = await reconcileGymMembershipStatuses(
      gym.id,
      gym.timezone,
      gym.expiryThresholdDays,
    );
    const reminders = await sendAutomatedExpiryRemindersForGym(gym.id);
    const retries = await retryFailedWhatsAppMessages(gym.id);

    return {
      processedCount: reconciled.updatedCount + reminders.sent + retries.retried,
      details: {
        todayIso,
        reconciled: reconciled.updatedCount,
        reminders,
        retries,
      },
    };
  });
}

export async function runAllScheduledSweeps() {
  await runGlobalReconciliationJob();
  await runGlobalReminderSweepJob();
  await runGlobalRetryJob();
  await runGlobalOwnerReportSweepJob();
}
