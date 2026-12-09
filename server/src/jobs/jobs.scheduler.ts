import os from 'node:os';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { prisma } from '../config/prisma.js';
import {
  runAllScheduledSweeps,
  runGlobalOwnerReportSweepJob,
  runGlobalReconciliationJob,
  runGlobalReminderSweepJob,
  runGlobalRetryJob,
} from './jobs.handlers.js';

export interface JobSchedulerAdapter {
  readonly mode: 'bullmq' | 'postgres';
  start(): Promise<void>;
  stop(): Promise<void>;
}

const JOB_NAMES = {
  RECONCILE: 'reconcile_memberships',
  REMINDERS: 'dispatch_expiry_reminders',
  RETRIES: 'retry_failed_whatsapp',
  OWNER_REPORT: 'daily_owner_reports',
} as const;

async function executeNamedJob(jobName: string) {
  switch (jobName) {
    case JOB_NAMES.RECONCILE:
      await runGlobalReconciliationJob();
      break;
    case JOB_NAMES.REMINDERS:
      await runGlobalReminderSweepJob();
      break;
    case JOB_NAMES.RETRIES:
      await runGlobalRetryJob();
      break;
    case JOB_NAMES.OWNER_REPORT:
      await runGlobalOwnerReportSweepJob();
      break;
    default:
      await runAllScheduledSweeps();
  }
}

class BullMQJobAdapter implements JobSchedulerAdapter {
  readonly mode = 'bullmq' as const;
  private connection: Redis | null = null;
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(private readonly redisUrl: string) {}

  async start(): Promise<void> {
    this.connection = new Redis(this.redisUrl, { maxRetriesPerRequest: null });
    this.queue = new Queue('fitledger-automation', { connection: this.connection });

    this.worker = new Worker(
      'fitledger-automation',
      async (job) => {
        await executeNamedJob(job.name);
      },
      { connection: this.connection.duplicate(), concurrency: 1 },
    );

    this.worker.on('failed', (job, err) => {
      logger.error({ jobId: job?.id, jobName: job?.name, err }, 'BullMQ job failed');
    });

    await this.queue.upsertJobScheduler(
      'sweep-reconcile',
      { every: 15 * 60 * 1000 },
      { name: JOB_NAMES.RECONCILE },
    );
    await this.queue.upsertJobScheduler(
      'sweep-reminders',
      { every: 15 * 60 * 1000 },
      { name: JOB_NAMES.REMINDERS },
    );
    await this.queue.upsertJobScheduler(
      'sweep-retries',
      { every: 5 * 60 * 1000 },
      { name: JOB_NAMES.RETRIES },
    );
    await this.queue.upsertJobScheduler(
      'sweep-owner-report',
      { every: 15 * 60 * 1000 },
      { name: JOB_NAMES.OWNER_REPORT },
    );

    logger.info('Background scheduler started using BullMQ + Redis');
  }

  async stop(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
    await this.connection?.quit();
  }
}

class PostgresJobAdapter implements JobSchedulerAdapter {
  readonly mode = 'postgres' as const;
  private timer: NodeJS.Timeout | null = null;
  private isTicking = false;
  private readonly workerId = `${os.hostname()}-${process.pid}`;

  private async enqueueDueRecurringBuckets(): Promise<void> {
    const now = new Date();
    const bucket15m = `${now.toISOString().slice(0, 13)}:${Math.floor(now.getUTCMinutes() / 15) * 15}`;
    const bucket5m = `${now.toISOString().slice(0, 13)}:${Math.floor(now.getUTCMinutes() / 5) * 5}`;

    const seeds = [
      { jobName: JOB_NAMES.RECONCILE, key: `pg:${JOB_NAMES.RECONCILE}:${bucket15m}` },
      { jobName: JOB_NAMES.REMINDERS, key: `pg:${JOB_NAMES.REMINDERS}:${bucket15m}` },
      { jobName: JOB_NAMES.OWNER_REPORT, key: `pg:${JOB_NAMES.OWNER_REPORT}:${bucket15m}` },
      { jobName: JOB_NAMES.RETRIES, key: `pg:${JOB_NAMES.RETRIES}:${bucket5m}` },
    ];

    for (const s of seeds) {
      await prisma.backgroundJob.upsert({
        where: { idempotencyKey: s.key },
        create: {
          queueName: 'fitledger-automation',
          jobName: s.jobName,
          idempotencyKey: s.key,
          payload: {},
          status: 'PENDING',
          runAt: now,
        },
        update: {},
      });
    }
  }

  private async processNextJobs(): Promise<void> {
    const claimed = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string; jobName: string; attempts: number; maxAttempts: number }>>`
        SELECT id, "jobName", attempts, "maxAttempts"
        FROM "BackgroundJob"
        WHERE status IN ('PENDING', 'FAILED')
          AND "runAt" <= NOW()
        ORDER BY "runAt" ASC
        LIMIT 4
        FOR UPDATE SKIP LOCKED
      `;

      if (rows.length === 0) return [];

      await tx.backgroundJob.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: {
          status: 'PROCESSING',
          lockedAt: new Date(),
          lockedBy: this.workerId,
        },
      });

      return rows;
    });

    for (const job of claimed) {
      const nextAttempts = job.attempts + 1;
      try {
        await executeNamedJob(job.jobName);
        await prisma.backgroundJob.update({
          where: { id: job.id },
          data: {
            status: 'COMPLETED',
            attempts: nextAttempts,
            lockedAt: null,
          },
        });
      } catch (err) {
        const exhausted = nextAttempts >= job.maxAttempts;
        const nextRunAt = new Date(Date.now() + nextAttempts * 60_000);
        await prisma.backgroundJob.update({
          where: { id: job.id },
          data: {
            status: exhausted ? 'DEAD_LETTER' : 'FAILED',
            attempts: nextAttempts,
            runAt: nextRunAt,
            lockedAt: null,
            lastError: err instanceof Error ? err.message : 'Job failed',
          },
        });
      }
    }
  }

  private async tick(): Promise<void> {
    if (this.isTicking) return;
    this.isTicking = true;
    try {
      await this.enqueueDueRecurringBuckets();
      await this.processNextJobs();
    } catch (err) {
      logger.error({ err }, 'PostgreSQL scheduler tick failed');
    } finally {
      this.isTicking = false;
    }
  }

  async start(): Promise<void> {
    await this.tick();
    this.timer = setInterval(() => {
      void this.tick();
    }, env.SCHEDULER_POLL_INTERVAL_MS);
    this.timer.unref();
    logger.info(
      { pollMs: env.SCHEDULER_POLL_INTERVAL_MS },
      'Background scheduler started using PostgreSQL persistent queue',
    );
  }

  async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export function createJobScheduler(): JobSchedulerAdapter {
  if (env.REDIS_URL && env.REDIS_URL.trim() !== '') {
    return new BullMQJobAdapter(env.REDIS_URL.trim());
  }
  return new PostgresJobAdapter();
}
