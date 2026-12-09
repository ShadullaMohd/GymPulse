import type { Prisma, WhatsAppIntegration } from '@prisma/client';
import {
  addDaysToCalendar,
  formatCurrency,
  formatDateIN,
  getTodayInTimezone,
  normalizeGymFeatures,
  normalizeIndianPhone,
  type UpdateWhatsAppConfigInput,
  type WhatsAppLogsQueryInput,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import { logger } from '../../config/logger.js';
import { decryptSecret, encryptSecret, maskSecretTail } from '../../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { buildPaginationMeta } from '../../utils/response.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { generateReportSummary } from '../reports/reports.service.js';
import { getWhatsAppProvider } from './whatsapp.provider.js';

const RETRY_BACKOFF_MINUTES = [5, 30, 120];

function computeNextRetryAt(attemptCount: number): Date | null {
  const idx = Math.max(0, attemptCount - 1);
  const mins = RETRY_BACKOFF_MINUTES[idx];
  if (mins === undefined) return null;
  return new Date(Date.now() + mins * 60 * 1000);
}

export function serializeWhatsAppConfig(cfg: WhatsAppIntegration) {
  return {
    id: cfg.id,
    provider: cfg.provider,
    isEnabled: cfg.isEnabled,
    phoneNumberId: cfg.phoneNumberId,
    businessAccountId: cfg.businessAccountId,
    hasAccessToken: Boolean(cfg.accessTokenEncrypted),
    accessTokenLast4: cfg.accessTokenLast4,
    apiVersion: cfg.apiVersion,
    reminderTemplateName: cfg.reminderTemplateName,
    reminderTemplateLanguage: cfg.reminderTemplateLanguage,
    dailyReportTemplateName: cfg.dailyReportTemplateName,
    reminderDaysBefore: cfg.reminderDaysBefore,
    reminderSendHour: cfg.reminderSendHour,
    ownerReportEnabled: cfg.ownerReportEnabled,
    ownerWhatsAppNumber: cfg.ownerWhatsAppNumber,
    ownerReportHour: cfg.ownerReportHour,
    updatedAt: cfg.updatedAt,
  };
}

export async function getWhatsAppConfig(gymId: string) {
  const cfg = await prisma.whatsAppIntegration.upsert({
    where: { gymId },
    create: { gymId },
    update: {},
  });
  return serializeWhatsAppConfig(cfg);
}

export async function updateWhatsAppConfig(
  gymId: string,
  actorUserId: string,
  input: UpdateWhatsAppConfigInput,
) {
  const existing = await prisma.whatsAppIntegration.upsert({
    where: { gymId },
    create: { gymId },
    update: {},
  });

  let accessTokenEncrypted = existing.accessTokenEncrypted;
  let accessTokenLast4 = existing.accessTokenLast4;

  if (input.clearAccessToken) {
    accessTokenEncrypted = null;
    accessTokenLast4 = null;
  } else if (input.accessToken && input.accessToken.trim() !== '') {
    accessTokenEncrypted = encryptSecret(input.accessToken.trim());
    accessTokenLast4 = maskSecretTail(input.accessToken.trim());
  }

  if (input.isEnabled && (!input.phoneNumberId || !accessTokenEncrypted)) {
    throw new BadRequestError(
      'Phone Number ID and Access Token are required before enabling WhatsApp automation',
    );
  }

  if (input.ownerReportEnabled && !input.ownerWhatsAppNumber) {
    throw new BadRequestError(
      'Enter an owner WhatsApp number to enable daily owner report messages',
    );
  }

  const dedupedDays = Array.from(new Set(input.reminderDaysBefore)).sort((a, b) => b - a);

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.whatsAppIntegration.update({
      where: { gymId },
      data: {
        provider: input.provider ?? 'META_CLOUD_API',
        isEnabled: input.isEnabled,
        phoneNumberId: input.phoneNumberId ?? null,
        businessAccountId: input.businessAccountId ?? null,
        accessTokenEncrypted,
        accessTokenLast4,
        apiVersion: input.apiVersion,
        reminderTemplateName: input.reminderTemplateName,
        reminderTemplateLanguage: input.reminderTemplateLanguage,
        dailyReportTemplateName: input.dailyReportTemplateName,
        reminderDaysBefore: dedupedDays,
        reminderSendHour: input.reminderSendHour,
        ownerReportEnabled: input.ownerReportEnabled,
        ownerWhatsAppNumber: input.ownerWhatsAppNumber
          ? normalizeIndianPhone(input.ownerWhatsAppNumber)
          : null,
        ownerReportHour: input.ownerReportHour,
      },
    });

    await recordAuditLog({
      gymId,
      actorUserId,
      action: 'WHATSAPP_CONFIG_UPDATED',
      entityType: 'WhatsAppIntegration',
      entityId: row.id,
      metadata: {
        isEnabled: row.isEnabled,
        reminderDaysBefore: row.reminderDaysBefore,
        ownerReportEnabled: row.ownerReportEnabled,
        tokenUpdated: Boolean(input.accessToken),
      },
      tx,
    });

    return row;
  });

  return serializeWhatsAppConfig(updated);
}

interface WhatsAppEligibleGym {
  isActive: boolean;
  enabledFeatures?: unknown;
}

function isWhatsAppFeatureReady(
  gym: WhatsAppEligibleGym,
  cfg: WhatsAppIntegration,
): boolean {
  if (!gym.isActive || !normalizeGymFeatures(gym.enabledFeatures).whatsapp) {
    return false;
  }
  return Boolean(cfg.isEnabled && cfg.phoneNumberId && cfg.accessTokenEncrypted);
}

function buildReadyConfig(cfg: WhatsAppIntegration): {
  phoneNumberId: string;
  accessToken: string;
  apiVersion: string;
  provider: WhatsAppIntegration['provider'];
} {
  if (!cfg.isEnabled) {
    throw new BadRequestError('WhatsApp automation is disabled in settings');
  }
  if (!cfg.phoneNumberId || !cfg.accessTokenEncrypted) {
    throw new BadRequestError(
      'Configure WhatsApp Phone Number ID and Access Token in WhatsApp Settings first',
    );
  }
  return {
    provider: cfg.provider,
    phoneNumberId: cfg.phoneNumberId,
    accessToken: decryptSecret(cfg.accessTokenEncrypted),
    apiVersion: cfg.apiVersion,
  };
}

async function dispatchLoggedMessage(
  logId: string,
  cfg: WhatsAppIntegration,
  payload: {
    recipientPhone: string;
    templateName: string;
    languageCode: string;
    bodyParameters: string[];
  },
) {
  const ready = buildReadyConfig(cfg);
  const provider = getWhatsAppProvider(ready.provider);
  const result = await provider.sendTemplateMessage(ready, payload);

  const existing = await prisma.whatsAppMessageLog.findUniqueOrThrow({ where: { id: logId } });
  const nextAttempts = existing.attemptCount + 1;

  if (result.ok) {
    return prisma.whatsAppMessageLog.update({
      where: { id: logId },
      data: {
        status: 'SENT',
        attemptCount: nextAttempts,
        providerMessageId: result.providerMessageId || null,
        apiResponse: result.rawResponse as Prisma.InputJsonValue,
        errorCode: null,
        errorMessage: null,
        nextRetryAt: null,
        sentAt: new Date(),
      },
    });
  }

  const shouldRetry = result.retryable && nextAttempts < existing.maxAttempts;
  const nextRetryAt = shouldRetry ? computeNextRetryAt(nextAttempts) : null;

  return prisma.whatsAppMessageLog.update({
    where: { id: logId },
    data: {
      status: 'FAILED',
      attemptCount: nextAttempts,
      errorCode: result.errorCode,
      errorMessage: result.errorMessage,
      apiResponse: (result.rawResponse ?? {}) as Prisma.InputJsonValue,
      nextRetryAt,
    },
  });
}

export async function sendManualExpiryReminder(
  gymId: string,
  membershipId: string,
  actorUserId: string,
) {
  const [cfg, gym, membership] = await Promise.all([
    prisma.whatsAppIntegration.findUnique({ where: { gymId } }),
    prisma.gym.findUniqueOrThrow({ where: { id: gymId } }),
    prisma.membership.findFirst({
      where: { id: membershipId, gymId },
      include: { member: true },
    }),
  ]);

  if (!membership) {
    throw new NotFoundError('Membership not found');
  }
  if (membership.member.isArchived) {
    throw new BadRequestError('Cannot send reminder to an archived member');
  }
  if (membership.member.whatsappOptedOut || !membership.member.whatsappOptIn) {
    throw new BadRequestError('This member has opted out of WhatsApp reminders');
  }
  if (!cfg) {
    throw new BadRequestError('Configure WhatsApp settings before sending reminders');
  }
  buildReadyConfig(cfg);

  const todayIso = getTodayInTimezone(gym.timezone);
  const idempotencyKey = `manual:${membership.id}:${todayIso}`;

  const existing = await prisma.whatsAppMessageLog.findUnique({
    where: { gymId_idempotencyKey: { gymId, idempotencyKey } },
  });
  if (existing && (existing.status === 'SENT' || existing.status === 'DELIVERED' || existing.status === 'READ')) {
    throw new ConflictError('A WhatsApp reminder has already been sent for this membership today');
  }

  const expiryFormatted = formatDateIN(membership.expiryDate);
  const bodyParameters = [membership.member.fullName, gym.name, expiryFormatted];

  const log =
    existing ??
    (await prisma.whatsAppMessageLog.create({
      data: {
        gymId,
        memberId: membership.memberId,
        membershipId: membership.id,
        recipientPhone: membership.member.phone,
        messageType: 'MANUAL_REMINDER',
        templateName: cfg.reminderTemplateName,
        templatePayload: {
          languageCode: cfg.reminderTemplateLanguage,
          bodyParameters,
        },
        provider: cfg.provider,
        status: 'QUEUED',
        idempotencyKey,
      },
    }));

  const updated = await dispatchLoggedMessage(log.id, cfg, {
    recipientPhone: membership.member.phone,
    templateName: cfg.reminderTemplateName,
    languageCode: cfg.reminderTemplateLanguage,
    bodyParameters,
  });

  await recordAuditLog({
    gymId,
    actorUserId,
    action: 'WHATSAPP_REMINDER_TRIGGERED',
    entityType: 'WhatsAppMessageLog',
    entityId: updated.id,
    metadata: {
      memberId: membership.memberId,
      membershipId: membership.id,
      status: updated.status,
    },
  });

  if (updated.status === 'FAILED') {
    throw new BadRequestError(
      `WhatsApp delivery failed: ${updated.errorMessage || 'Provider returned an error'}`,
    );
  }

  return updated;
}

export async function sendAutomatedExpiryRemindersForGym(gymId: string) {
  const [cfg, gym] = await Promise.all([
    prisma.whatsAppIntegration.findUnique({ where: { gymId } }),
    prisma.gym.findUnique({ where: { id: gymId } }),
  ]);

  if (!gym || !cfg || !isWhatsAppFeatureReady(gym, cfg)) {
    return { sent: 0, skipped: 0, failed: 0 };
  }

  const todayIso = getTodayInTimezone(gym.timezone);
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const daysBefore of cfg.reminderDaysBefore) {
    const targetExpiryIso = addDaysToCalendar(todayIso, daysBefore);
    const memberships = await prisma.membership.findMany({
      where: {
        gymId,
        cancelledAt: null,
        expiryDate: new Date(`${targetExpiryIso}T00:00:00.000Z`),
        member: {
          isArchived: false,
        },
      },
      include: { member: true },
    });

    for (const ms of memberships) {
      const idempotencyKey = `expiry:${ms.id}:d${daysBefore}:${targetExpiryIso}`;

      const alreadyLogged = await prisma.whatsAppMessageLog.findUnique({
        where: { gymId_idempotencyKey: { gymId, idempotencyKey } },
        select: { id: true },
      });
      if (alreadyLogged) {
        skipped += 1;
        continue;
      }

      if (ms.member.whatsappOptedOut || !ms.member.whatsappOptIn) {
        await prisma.whatsAppMessageLog.create({
          data: {
            gymId,
            memberId: ms.memberId,
            membershipId: ms.id,
            recipientPhone: ms.member.phone,
            messageType: 'EXPIRY_REMINDER',
            templateName: cfg.reminderTemplateName,
            templatePayload: { reason: 'Member opted out' },
            provider: cfg.provider,
            status: 'SKIPPED',
            errorMessage: 'Member opted out of WhatsApp notifications',
            idempotencyKey,
          },
        });
        skipped += 1;
        continue;
      }

      const bodyParameters = [ms.member.fullName, gym.name, formatDateIN(targetExpiryIso)];
      const log = await prisma.whatsAppMessageLog.create({
        data: {
          gymId,
          memberId: ms.memberId,
          membershipId: ms.id,
          recipientPhone: ms.member.phone,
          messageType: 'EXPIRY_REMINDER',
          templateName: cfg.reminderTemplateName,
          templatePayload: {
            languageCode: cfg.reminderTemplateLanguage,
            bodyParameters,
            daysBefore,
          },
          provider: cfg.provider,
          status: 'QUEUED',
          idempotencyKey,
        },
      });

      const updated = await dispatchLoggedMessage(log.id, cfg, {
        recipientPhone: ms.member.phone,
        templateName: cfg.reminderTemplateName,
        languageCode: cfg.reminderTemplateLanguage,
        bodyParameters,
      });

      if (updated.status === 'SENT') sent += 1;
      else failed += 1;
    }
  }

  return { sent, skipped, failed };
}

export async function retryFailedWhatsAppMessages(gymIdFilter?: string) {
  const dueLogs = await prisma.whatsAppMessageLog.findMany({
    where: {
      ...(gymIdFilter ? { gymId: gymIdFilter } : {}),
      status: 'FAILED',
      nextRetryAt: { lte: new Date() },
    },
    include: {
      gym: { include: { whatsappIntegration: true } },
    },
    take: 50,
  });

  let retried = 0;
  let succeeded = 0;

  for (const log of dueLogs) {
    if (log.attemptCount >= log.maxAttempts) continue;
    const cfg = log.gym.whatsappIntegration;
    if (!cfg || !isWhatsAppFeatureReady(log.gym, cfg)) {
      continue;
    }

    const payload = (log.templatePayload ?? {}) as {
      languageCode?: string;
      bodyParameters?: string[];
    };

    try {
      retried += 1;
      const updated = await dispatchLoggedMessage(log.id, cfg, {
        recipientPhone: log.recipientPhone,
        templateName: log.templateName,
        languageCode: payload.languageCode || cfg.reminderTemplateLanguage,
        bodyParameters: Array.isArray(payload.bodyParameters) ? payload.bodyParameters : [],
      });
      if (updated.status === 'SENT') succeeded += 1;
    } catch (err) {
      logger.error({ err, logId: log.id }, 'Error retrying WhatsApp message');
    }
  }

  return { retried, succeeded };
}

export async function sendDailyOwnerReportWhatsAppForGym(gymId: string) {
  const [cfg, gym] = await Promise.all([
    prisma.whatsAppIntegration.findUnique({ where: { gymId } }),
    prisma.gym.findUnique({ where: { id: gymId } }),
  ]);

  if (
    !gym ||
    !cfg ||
    !isWhatsAppFeatureReady(gym, cfg) ||
    !cfg.ownerReportEnabled ||
    !cfg.ownerWhatsAppNumber
  ) {
    return { sent: false, skipped: true };
  }

  const todayIso = getTodayInTimezone(gym.timezone);
  const idempotencyKey = `owner_report:${gymId}:${todayIso}`;
  const existing = await prisma.whatsAppMessageLog.findUnique({
    where: { gymId_idempotencyKey: { gymId, idempotencyKey } },
    select: { id: true },
  });
  if (existing) {
    return { sent: false, skipped: true };
  }

  const report = await generateReportSummary(
    gymId,
    gym.timezone,
    gym.expiryThresholdDays,
    { period: 'daily', date: todayIso },
  );

  const bodyParameters = [
    gym.name,
    formatDateIN(todayIso),
    String(report.summary.totalActiveMembers),
    String(report.summary.newRegistrations),
    String(report.summary.expiringSoon),
    formatCurrency(report.summary.paymentsCollectedToday, gym.currency),
    formatCurrency(report.summary.pendingPaymentsAmount, gym.currency),
  ];

  const log = await prisma.whatsAppMessageLog.create({
    data: {
      gymId,
      recipientPhone: cfg.ownerWhatsAppNumber,
      messageType: 'DAILY_OWNER_REPORT',
      templateName: cfg.dailyReportTemplateName,
      templatePayload: {
        languageCode: cfg.reminderTemplateLanguage,
        bodyParameters,
      },
      provider: cfg.provider,
      status: 'QUEUED',
      idempotencyKey,
    },
  });

  const updated = await dispatchLoggedMessage(log.id, cfg, {
    recipientPhone: cfg.ownerWhatsAppNumber,
    templateName: cfg.dailyReportTemplateName,
    languageCode: cfg.reminderTemplateLanguage,
    bodyParameters,
  });

  return { sent: updated.status === 'SENT', skipped: false, status: updated.status };
}

export async function listWhatsAppLogs(gymId: string, query: WhatsAppLogsQueryInput) {
  const where: Prisma.WhatsAppMessageLogWhereInput = {
    gymId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.messageType ? { messageType: query.messageType } : {}),
    ...(query.search
      ? {
          OR: [
            { recipientPhone: { contains: query.search, mode: 'insensitive' } },
            { member: { fullName: { contains: query.search, mode: 'insensitive' } } },
            { member: { memberCode: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, items] = await Promise.all([
    prisma.whatsAppMessageLog.count({ where }),
    prisma.whatsAppMessageLog.findMany({
      where,
      include: {
        member: { select: { id: true, fullName: true, memberCode: true } },
        membership: { select: { id: true, planNameSnapshot: true, expiryDate: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
  ]);

  return {
    items,
    meta: buildPaginationMeta(query.page, query.pageSize, total),
  };
}

export async function listJobLogs(gymId: string) {
  return prisma.jobExecutionLog.findMany({
    where: { gymId },
    orderBy: { startedAt: 'desc' },
    take: 30,
  });
}
