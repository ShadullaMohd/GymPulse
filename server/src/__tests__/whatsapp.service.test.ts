import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WhatsAppIntegration } from '@prisma/client';
import { DEFAULT_GYM_FEATURES } from '@fitledger/shared';

const {
  prismaMock,
  providerSendMock,
  getWhatsAppProviderMock,
  recordAuditLogMock,
  generateReportSummaryMock,
  loggerErrorMock,
} = vi.hoisted(() => ({
  prismaMock: {
    whatsAppIntegration: {
      upsert: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    gym: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    membership: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    whatsAppMessageLog: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    jobExecutionLog: {
      findMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
  providerSendMock: vi.fn(),
  getWhatsAppProviderMock: vi.fn(),
  recordAuditLogMock: vi.fn(),
  generateReportSummaryMock: vi.fn(),
  loggerErrorMock: vi.fn(),
}));

vi.mock('../config/prisma.js', () => ({
  prisma: prismaMock,
}));

vi.mock('../modules/whatsapp/whatsapp.provider.js', () => ({
  getWhatsAppProvider: getWhatsAppProviderMock,
}));

vi.mock('../modules/audit/audit.service.js', () => ({
  recordAuditLog: recordAuditLogMock,
}));

vi.mock('../modules/reports/reports.service.js', () => ({
  generateReportSummary: generateReportSummaryMock,
}));

vi.mock('../config/logger.js', () => ({
  logger: {
    error: loggerErrorMock,
    info: vi.fn(),
    warn: vi.fn(),
  },
}));

import {
  getWhatsAppConfig,
  listJobLogs,
  listWhatsAppLogs,
  retryFailedWhatsAppMessages,
  sendAutomatedExpiryRemindersForGym,
  sendDailyOwnerReportWhatsAppForGym,
  sendManualExpiryReminder,
  serializeWhatsAppConfig,
  updateWhatsAppConfig,
} from '../modules/whatsapp/whatsapp.service.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';

const GYM_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const MEMBERSHIP_ID = '33333333-3333-4333-8333-333333333333';
const MEMBER_ID = '44444444-4444-4444-8444-444444444444';
const LOG_ID = '55555555-5555-4555-8555-555555555555';
const CONFIG_ID = '66666666-6666-4666-8666-666666666666';

function makeIntegration(overrides: Partial<WhatsAppIntegration> = {}): WhatsAppIntegration {
  return {
    id: CONFIG_ID,
    gymId: GYM_ID,
    provider: 'META_CLOUD_API',
    isEnabled: true,
    phoneNumberId: '100200300400',
    businessAccountId: 'waba-999',
    accessTokenEncrypted: encryptSecret('EAAG-live-secret-token-9876'),
    accessTokenLast4: '9876',
    apiVersion: 'v21.0',
    reminderTemplateName: 'membership_expiry_reminder',
    reminderTemplateLanguage: 'en',
    dailyReportTemplateName: 'daily_gym_report',
    reminderDaysBefore: [2],
    reminderSendHour: 9,
    ownerReportEnabled: false,
    ownerWhatsAppNumber: null,
    ownerReportHour: 21,
    createdAt: new Date('2026-06-01T00:00:00.000Z'),
    updatedAt: new Date('2026-06-10T00:00:00.000Z'),
    ...overrides,
  };
}

function makeGym(overrides: Record<string, unknown> = {}) {
  return {
    id: GYM_ID,
    name: 'Iron Forge Studio',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    expiryThresholdDays: 7,
    isActive: true,
    enabledFeatures: { ...DEFAULT_GYM_FEATURES },
    ...overrides,
  };
}

function makeMembership(overrides: Record<string, unknown> = {}) {
  return {
    id: MEMBERSHIP_ID,
    gymId: GYM_ID,
    memberId: MEMBER_ID,
    expiryDate: new Date('2026-06-17T00:00:00.000Z'),
    cancelledAt: null,
    member: {
      id: MEMBER_ID,
      fullName: 'Aarav Sharma',
      phone: '+919876543210',
      isArchived: false,
      whatsappOptIn: true,
      whatsappOptedOut: false,
    },
    ...overrides,
  };
}

describe('whatsapp.service unit tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    // 2026-06-15 06:00 UTC => 2026-06-15 11:30 Asia/Kolkata
    vi.setSystemTime(new Date('2026-06-15T06:00:00.000Z'));

    getWhatsAppProviderMock.mockReturnValue({
      providerType: 'META_CLOUD_API',
      sendTemplateMessage: providerSendMock,
    });
    recordAuditLogMock.mockResolvedValue(undefined);
    prismaMock.$transaction.mockImplementation(
      async (callback: (tx: typeof prismaMock) => Promise<unknown>) => callback(prismaMock),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('serializeWhatsAppConfig', () => {
    it('never leaks accessTokenEncrypted and exposes only safe token indicators', () => {
      const cfg = makeIntegration();

      const serialized = serializeWhatsAppConfig(cfg);

      expect(serialized).not.toHaveProperty('accessTokenEncrypted');
      expect(serialized).toEqual({
        id: CONFIG_ID,
        provider: 'META_CLOUD_API',
        isEnabled: true,
        phoneNumberId: '100200300400',
        businessAccountId: 'waba-999',
        hasAccessToken: true,
        accessTokenLast4: '9876',
        apiVersion: 'v21.0',
        reminderTemplateName: 'membership_expiry_reminder',
        reminderTemplateLanguage: 'en',
        dailyReportTemplateName: 'daily_gym_report',
        reminderDaysBefore: [2],
        reminderSendHour: 9,
        ownerReportEnabled: false,
        ownerWhatsAppNumber: null,
        ownerReportHour: 21,
        updatedAt: cfg.updatedAt,
      });
    });

    it('reports hasAccessToken as false when encrypted token is null or empty', () => {
      expect(
        serializeWhatsAppConfig(
          makeIntegration({ accessTokenEncrypted: null, accessTokenLast4: null }),
        ).hasAccessToken,
      ).toBe(false);

      expect(
        serializeWhatsAppConfig(
          makeIntegration({ accessTokenEncrypted: '', accessTokenLast4: null }),
        ).hasAccessToken,
      ).toBe(false);
    });
  });

  describe('getWhatsAppConfig', () => {
    it('upserts config for the authenticated gym and returns sanitized view', async () => {
      const cfg = makeIntegration({ isEnabled: false, accessTokenEncrypted: null, accessTokenLast4: null });
      prismaMock.whatsAppIntegration.upsert.mockResolvedValue(cfg);

      const result = await getWhatsAppConfig(GYM_ID);

      expect(prismaMock.whatsAppIntegration.upsert).toHaveBeenCalledWith({
        where: { gymId: GYM_ID },
        create: { gymId: GYM_ID },
        update: {},
      });
      expect(result.hasAccessToken).toBe(false);
      expect(result).not.toHaveProperty('accessTokenEncrypted');
    });

    it('propagates database errors from upsert', async () => {
      prismaMock.whatsAppIntegration.upsert.mockRejectedValue(new Error('DB connection lost'));

      await expect(getWhatsAppConfig(GYM_ID)).rejects.toThrow('DB connection lost');
    });
  });

  describe('updateWhatsAppConfig', () => {
    const baseInput = {
      isEnabled: true,
      phoneNumberId: '100200300400',
      businessAccountId: 'waba-001',
      accessToken: '  EAAG-new-token-4321  ',
      apiVersion: 'v21.0',
      reminderTemplateName: 'expiry_tpl',
      reminderTemplateLanguage: 'en_IN',
      dailyReportTemplateName: 'owner_daily_tpl',
      reminderDaysBefore: [2, 7, 2, 0],
      reminderSendHour: 9,
      ownerReportEnabled: true,
      ownerWhatsAppNumber: '98765 43210',
      ownerReportHour: 21,
    };

    it('encrypts token, dedupes & descending-sorts reminderDaysBefore, normalizes owner phone, and logs audit inside transaction', async () => {
      const existing = makeIntegration({ accessTokenEncrypted: null, accessTokenLast4: null });
      prismaMock.whatsAppIntegration.upsert.mockResolvedValue(existing);
      prismaMock.whatsAppIntegration.update.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => makeIntegration(data as Partial<WhatsAppIntegration>),
      );

      const result = await updateWhatsAppConfig(GYM_ID, USER_ID, baseInput);

      const updateCall = prismaMock.whatsAppIntegration.update.mock.calls[0]![0];
      expect(updateCall.where).toEqual({ gymId: GYM_ID });
      expect(updateCall.data.provider).toBe('META_CLOUD_API');
      expect(updateCall.data.accessTokenLast4).toBe('4321');
      expect(decryptSecret(updateCall.data.accessTokenEncrypted)).toBe('EAAG-new-token-4321');
      expect(updateCall.data.reminderDaysBefore).toEqual([7, 2, 0]);
      expect(updateCall.data.ownerWhatsAppNumber).toBe('+919876543210');

      expect(recordAuditLogMock).toHaveBeenCalledWith(
        expect.objectContaining({
          gymId: GYM_ID,
          actorUserId: USER_ID,
          action: 'WHATSAPP_CONFIG_UPDATED',
          entityType: 'WhatsAppIntegration',
          tx: prismaMock,
          metadata: expect.objectContaining({
            isEnabled: true,
            reminderDaysBefore: [7, 2, 0],
            ownerReportEnabled: true,
            tokenUpdated: true,
          }),
        }),
      );
      expect(result.accessTokenLast4).toBe('4321');
      expect(result.hasAccessToken).toBe(true);
    });

    it('defaults provider to META_CLOUD_API or honors explicit provider while preserving existing token on whitespace accessToken', async () => {
      const existing = makeIntegration();
      prismaMock.whatsAppIntegration.upsert.mockResolvedValue(existing);
      prismaMock.whatsAppIntegration.update.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => makeIntegration(data as Partial<WhatsAppIntegration>),
      );

      await updateWhatsAppConfig(GYM_ID, USER_ID, {
        ...baseInput,
        provider: 'META_CLOUD_API',
        accessToken: '   ',
        phoneNumberId: '100200300400',
        businessAccountId: undefined,
        ownerReportEnabled: false,
        ownerWhatsAppNumber: undefined,
      });

      const updateData = prismaMock.whatsAppIntegration.update.mock.calls[0]![0].data;
      expect(updateData.provider).toBe('META_CLOUD_API');
      expect(updateData.accessTokenEncrypted).toBe(existing.accessTokenEncrypted);
      expect(updateData.accessTokenLast4).toBe('9876');
      expect(updateData.businessAccountId).toBeNull();
      expect(updateData.ownerWhatsAppNumber).toBeNull();
    });

    it('masks short <=4 character tokens with bullet dots', async () => {
      prismaMock.whatsAppIntegration.upsert.mockResolvedValue(
        makeIntegration({ accessTokenEncrypted: null, accessTokenLast4: null }),
      );
      prismaMock.whatsAppIntegration.update.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => makeIntegration(data as Partial<WhatsAppIntegration>),
      );

      const res = await updateWhatsAppConfig(GYM_ID, USER_ID, {
        ...baseInput,
        accessToken: '1234',
      });

      expect(res.accessTokenLast4).toBe('••••');
    });

    it('clears token when clearAccessToken is true (prioritizing clear over supplied token) and allows disabled save', async () => {
      prismaMock.whatsAppIntegration.upsert.mockResolvedValue(makeIntegration());
      prismaMock.whatsAppIntegration.update.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => makeIntegration(data as Partial<WhatsAppIntegration>),
      );

      const res = await updateWhatsAppConfig(GYM_ID, USER_ID, {
        ...baseInput,
        isEnabled: false,
        ownerReportEnabled: false,
        ownerWhatsAppNumber: undefined,
        clearAccessToken: true,
        phoneNumberId: undefined,
      });

      const updateData = prismaMock.whatsAppIntegration.update.mock.calls[0]![0].data;
      expect(updateData.accessTokenEncrypted).toBeNull();
      expect(updateData.accessTokenLast4).toBeNull();
      expect(updateData.phoneNumberId).toBeNull();
      expect(res.hasAccessToken).toBe(false);
    });

    it('throws BadRequestError when enabling automation without phoneNumberId or token (or while clearing token)', async () => {
      prismaMock.whatsAppIntegration.upsert.mockResolvedValue(
        makeIntegration({ accessTokenEncrypted: null, accessTokenLast4: null }),
      );

      await expect(
        updateWhatsAppConfig(GYM_ID, USER_ID, {
          ...baseInput,
          isEnabled: true,
          phoneNumberId: undefined,
        }),
      ).rejects.toThrow(BadRequestError);

      await expect(
        updateWhatsAppConfig(GYM_ID, USER_ID, {
          ...baseInput,
          isEnabled: true,
          accessToken: undefined,
        }),
      ).rejects.toThrow(
        'Phone Number ID and Access Token are required before enabling WhatsApp automation',
      );

      prismaMock.whatsAppIntegration.upsert.mockResolvedValue(makeIntegration());
      await expect(
        updateWhatsAppConfig(GYM_ID, USER_ID, {
          ...baseInput,
          isEnabled: true,
          clearAccessToken: true,
        }),
      ).rejects.toThrow(BadRequestError);

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('throws BadRequestError when ownerReportEnabled is true without ownerWhatsAppNumber', async () => {
      prismaMock.whatsAppIntegration.upsert.mockResolvedValue(makeIntegration());

      await expect(
        updateWhatsAppConfig(GYM_ID, USER_ID, {
          ...baseInput,
          ownerReportEnabled: true,
          ownerWhatsAppNumber: undefined,
        }),
      ).rejects.toThrow('Enter an owner WhatsApp number to enable daily owner report messages');

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('propagates transaction error when updating settings fails', async () => {
      prismaMock.whatsAppIntegration.upsert.mockResolvedValue(makeIntegration());
      prismaMock.$transaction.mockRejectedValue(new Error('Transaction deadlock'));

      await expect(updateWhatsAppConfig(GYM_ID, USER_ID, baseInput)).rejects.toThrow(
        'Transaction deadlock',
      );
    });
  });

  describe('sendManualExpiryReminder', () => {
    it('creates queued log, dispatches via provider with gym timezone date, updates to SENT, and writes audit log', async () => {
      const cfg = makeIntegration();
      const gym = makeGym();
      const membership = makeMembership();
      const queuedLog = {
        id: LOG_ID,
        gymId: GYM_ID,
        status: 'QUEUED',
        attemptCount: 0,
        maxAttempts: 3,
      };
      const sentLog = {
        ...queuedLog,
        status: 'SENT',
        attemptCount: 1,
        providerMessageId: 'wamid.manual.1',
      };

      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(cfg);
      prismaMock.gym.findUniqueOrThrow.mockResolvedValue(gym);
      prismaMock.membership.findFirst.mockResolvedValue(membership);
      prismaMock.whatsAppMessageLog.findUnique.mockResolvedValue(null);
      prismaMock.whatsAppMessageLog.create.mockResolvedValue(queuedLog);
      prismaMock.whatsAppMessageLog.findUniqueOrThrow.mockResolvedValue(queuedLog);
      prismaMock.whatsAppMessageLog.update.mockResolvedValue(sentLog);
      providerSendMock.mockResolvedValue({
        ok: true,
        providerMessageId: 'wamid.manual.1',
        rawResponse: { messages: [{ id: 'wamid.manual.1' }] },
      });

      const result = await sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID);

      expect(prismaMock.whatsAppMessageLog.findUnique).toHaveBeenCalledWith({
        where: { gymId_idempotencyKey: { gymId: GYM_ID, idempotencyKey: `manual:${MEMBERSHIP_ID}:2026-06-15` } },
      });
      expect(providerSendMock).toHaveBeenCalledWith(
        {
          provider: 'META_CLOUD_API',
          phoneNumberId: '100200300400',
          accessToken: 'EAAG-live-secret-token-9876',
          apiVersion: 'v21.0',
        },
        {
          recipientPhone: '+919876543210',
          templateName: 'membership_expiry_reminder',
          languageCode: 'en',
          bodyParameters: ['Aarav Sharma', 'Iron Forge Studio', '17/06/2026'],
        },
      );
      expect(prismaMock.whatsAppMessageLog.update).toHaveBeenCalledWith({
        where: { id: LOG_ID },
        data: expect.objectContaining({
          status: 'SENT',
          attemptCount: 1,
          providerMessageId: 'wamid.manual.1',
          errorCode: null,
          errorMessage: null,
          nextRetryAt: null,
          sentAt: new Date('2026-06-15T06:00:00.000Z'),
        }),
      });
      expect(recordAuditLogMock).toHaveBeenCalledWith({
        gymId: GYM_ID,
        actorUserId: USER_ID,
        action: 'WHATSAPP_REMINDER_TRIGGERED',
        entityType: 'WhatsAppMessageLog',
        entityId: LOG_ID,
        metadata: {
          memberId: MEMBER_ID,
          membershipId: MEMBERSHIP_ID,
          status: 'SENT',
        },
      });
      expect(result).toEqual(sentLog);
    });

    it('stores providerMessageId as null when provider succeeds with empty string id', async () => {
      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(makeIntegration());
      prismaMock.gym.findUniqueOrThrow.mockResolvedValue(makeGym());
      prismaMock.membership.findFirst.mockResolvedValue(makeMembership());
      prismaMock.whatsAppMessageLog.findUnique.mockResolvedValue(null);
      prismaMock.whatsAppMessageLog.create.mockResolvedValue({ id: LOG_ID, attemptCount: 0, maxAttempts: 3 });
      prismaMock.whatsAppMessageLog.findUniqueOrThrow.mockResolvedValue({ id: LOG_ID, attemptCount: 0, maxAttempts: 3 });
      prismaMock.whatsAppMessageLog.update.mockResolvedValue({ id: LOG_ID, status: 'SENT' });
      providerSendMock.mockResolvedValue({ ok: true, providerMessageId: '', rawResponse: {} });

      await sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID);

      expect(prismaMock.whatsAppMessageLog.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ providerMessageId: null }),
        }),
      );
    });

    it.each(['FAILED', 'QUEUED', 'SKIPPED'] as const)(
      'reuses existing %s log instead of creating a duplicate same-day record',
      async (existingStatus) => {
        const existingLog = { id: LOG_ID, status: existingStatus, attemptCount: 1, maxAttempts: 3 };
        prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(makeIntegration());
        prismaMock.gym.findUniqueOrThrow.mockResolvedValue(makeGym());
        prismaMock.membership.findFirst.mockResolvedValue(makeMembership());
        prismaMock.whatsAppMessageLog.findUnique.mockResolvedValue(existingLog);
        prismaMock.whatsAppMessageLog.findUniqueOrThrow.mockResolvedValue(existingLog);
        prismaMock.whatsAppMessageLog.update.mockResolvedValue({
          ...existingLog,
          status: 'SENT',
          attemptCount: 2,
        });
        providerSendMock.mockResolvedValue({ ok: true, providerMessageId: 'wamid.retry.2', rawResponse: {} });

        const result = await sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID);

        expect(prismaMock.whatsAppMessageLog.create).not.toHaveBeenCalled();
        expect(prismaMock.whatsAppMessageLog.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ attemptCount: 2, status: 'SENT' }),
          }),
        );
        expect(result.status).toBe('SENT');
      },
    );

    it.each(['SENT', 'DELIVERED', 'READ'] as const)(
      'throws ConflictError when an existing log today already has status %s',
      async (status) => {
        prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(makeIntegration());
        prismaMock.gym.findUniqueOrThrow.mockResolvedValue(makeGym());
        prismaMock.membership.findFirst.mockResolvedValue(makeMembership());
        prismaMock.whatsAppMessageLog.findUnique.mockResolvedValue({ id: LOG_ID, status });

        await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
          ConflictError,
        );
        expect(providerSendMock).not.toHaveBeenCalled();
      },
    );

    it('throws NotFoundError when membership does not exist or belongs to another gym', async () => {
      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(makeIntegration());
      prismaMock.gym.findUniqueOrThrow.mockResolvedValue(makeGym());
      prismaMock.membership.findFirst.mockResolvedValue(null);

      await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
        NotFoundError,
      );
    });

    it('rejects archived members and opted-out/non-opted-in members', async () => {
      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(makeIntegration());
      prismaMock.gym.findUniqueOrThrow.mockResolvedValue(makeGym());

      prismaMock.membership.findFirst.mockResolvedValue(
        makeMembership({
          member: {
            id: MEMBER_ID,
            fullName: 'Archived Member',
            phone: '+919876543210',
            isArchived: true,
            whatsappOptIn: true,
            whatsappOptedOut: false,
          },
        }),
      );
      await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
        'Cannot send reminder to an archived member',
      );

      prismaMock.membership.findFirst.mockResolvedValue(
        makeMembership({
          member: {
            id: MEMBER_ID,
            fullName: 'Opted Out',
            phone: '+919876543210',
            isArchived: false,
            whatsappOptIn: true,
            whatsappOptedOut: true,
          },
        }),
      );
      await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
        'This member has opted out of WhatsApp reminders',
      );

      prismaMock.membership.findFirst.mockResolvedValue(
        makeMembership({
          member: {
            id: MEMBER_ID,
            fullName: 'No Opt In',
            phone: '+919876543210',
            isArchived: false,
            whatsappOptIn: false,
            whatsappOptedOut: false,
          },
        }),
      );
      await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
        BadRequestError,
      );
    });

    it('throws BadRequestError when WhatsApp config is missing, disabled, or lacks credentials', async () => {
      prismaMock.gym.findUniqueOrThrow.mockResolvedValue(makeGym());
      prismaMock.membership.findFirst.mockResolvedValue(makeMembership());

      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(null);
      await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
        'Configure WhatsApp settings before sending reminders',
      );

      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(makeIntegration({ isEnabled: false }));
      await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
        'WhatsApp automation is disabled in settings',
      );

      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(
        makeIntegration({ phoneNumberId: null }),
      );
      await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
        'Configure WhatsApp Phone Number ID and Access Token in WhatsApp Settings first',
      );

      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(
        makeIntegration({ accessTokenEncrypted: null, accessTokenLast4: null }),
      );
      await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
        'Configure WhatsApp Phone Number ID and Access Token in WhatsApp Settings first',
      );
    });

    it('schedules backoff retries for retryable failures (5m, 30m, 120m -> null beyond schedule) and clears nextRetryAt on non-retryable errors', async () => {
      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(makeIntegration());
      prismaMock.gym.findUniqueOrThrow.mockResolvedValue(makeGym());
      prismaMock.membership.findFirst.mockResolvedValue(makeMembership());

      const cases: Array<{
        startingAttempts: number;
        maxAttempts: number;
        retryable: boolean;
        expectedOffsetMin: number | null;
        errorMessage: string;
        rawResponse?: Record<string, unknown>;
        expectedMsg: string;
      }> = [
        {
          startingAttempts: 0,
          maxAttempts: 3,
          retryable: true,
          expectedOffsetMin: 5,
          errorMessage: 'Upstream 503',
          rawResponse: { error: { code: 503 } },
          expectedMsg: 'WhatsApp delivery failed: Upstream 503',
        },
        {
          startingAttempts: 1,
          maxAttempts: 3,
          retryable: true,
          expectedOffsetMin: 30,
          errorMessage: 'Rate limited',
          rawResponse: { error: { code: 429 } },
          expectedMsg: 'WhatsApp delivery failed: Rate limited',
        },
        {
          startingAttempts: 2,
          maxAttempts: 3,
          retryable: true,
          expectedOffsetMin: null,
          errorMessage: 'Exhausted retries',
          expectedMsg: 'WhatsApp delivery failed: Exhausted retries',
        },
        {
          startingAttempts: 2,
          maxAttempts: 5,
          retryable: true,
          expectedOffsetMin: 120,
          errorMessage: 'Third retry delay 120m',
          expectedMsg: 'WhatsApp delivery failed: Third retry delay 120m',
        },
        {
          startingAttempts: 3,
          maxAttempts: 5,
          retryable: true,
          expectedOffsetMin: null,
          errorMessage: 'Beyond backoff table',
          expectedMsg: 'WhatsApp delivery failed: Beyond backoff table',
        },
        {
          startingAttempts: 0,
          maxAttempts: 3,
          retryable: false,
          expectedOffsetMin: null,
          errorMessage: '',
          expectedMsg: 'WhatsApp delivery failed: Provider returned an error',
        },
      ];

      for (const tc of cases) {
        vi.clearAllMocks();
        getWhatsAppProviderMock.mockReturnValue({
          providerType: 'META_CLOUD_API',
          sendTemplateMessage: providerSendMock,
        });
        recordAuditLogMock.mockResolvedValue(undefined);
        prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(makeIntegration());
        prismaMock.gym.findUniqueOrThrow.mockResolvedValue(makeGym());
        prismaMock.membership.findFirst.mockResolvedValue(makeMembership());

        const row = {
          id: LOG_ID,
          status: 'FAILED',
          attemptCount: tc.startingAttempts,
          maxAttempts: tc.maxAttempts,
        };
        prismaMock.whatsAppMessageLog.findUnique.mockResolvedValue(
          tc.startingAttempts === 0 ? null : row,
        );
        prismaMock.whatsAppMessageLog.create.mockResolvedValue(row);
        prismaMock.whatsAppMessageLog.findUniqueOrThrow.mockResolvedValue(row);

        const expectedRetryDate =
          tc.expectedOffsetMin === null
            ? null
            : new Date(Date.now() + tc.expectedOffsetMin * 60 * 1000);

        prismaMock.whatsAppMessageLog.update.mockResolvedValue({
          ...row,
          status: 'FAILED',
          attemptCount: tc.startingAttempts + 1,
          errorMessage: tc.errorMessage,
          nextRetryAt: expectedRetryDate,
        });
        providerSendMock.mockResolvedValue({
          ok: false,
          retryable: tc.retryable,
          errorCode: 'ERR',
          errorMessage: tc.errorMessage,
          rawResponse: tc.rawResponse,
        });

        await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
          tc.expectedMsg,
        );

        expect(prismaMock.whatsAppMessageLog.update).toHaveBeenCalledWith({
          where: { id: LOG_ID },
          data: {
            status: 'FAILED',
            attemptCount: tc.startingAttempts + 1,
            errorCode: 'ERR',
            errorMessage: tc.errorMessage,
            apiResponse: tc.rawResponse ?? {},
            nextRetryAt: expectedRetryDate,
          },
        });
        expect(recordAuditLogMock).toHaveBeenCalledTimes(1);
      }
    });

    it('rejects cleanly when stored encrypted token cannot be decrypted', async () => {
      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(
        makeIntegration({ accessTokenEncrypted: 'corrupt-token-format' }),
      );
      prismaMock.gym.findUniqueOrThrow.mockResolvedValue(makeGym());
      prismaMock.membership.findFirst.mockResolvedValue(makeMembership());

      await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
        'Invalid encrypted secret payload',
      );
      expect(prismaMock.whatsAppMessageLog.create).not.toHaveBeenCalled();
    });

    it('propagates unexpected provider exceptions (leaving queued row unreconciled)', async () => {
      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(makeIntegration());
      prismaMock.gym.findUniqueOrThrow.mockResolvedValue(makeGym());
      prismaMock.membership.findFirst.mockResolvedValue(makeMembership());
      prismaMock.whatsAppMessageLog.findUnique.mockResolvedValue(null);
      prismaMock.whatsAppMessageLog.create.mockResolvedValue({
        id: LOG_ID,
        status: 'QUEUED',
        attemptCount: 0,
        maxAttempts: 3,
      });
      providerSendMock.mockRejectedValue(new Error('Provider SDK crash'));

      await expect(sendManualExpiryReminder(GYM_ID, MEMBERSHIP_ID, USER_ID)).rejects.toThrow(
        'Provider SDK crash',
      );
      expect(prismaMock.whatsAppMessageLog.update).not.toHaveBeenCalled();
    });
  });

  describe('sendAutomatedExpiryRemindersForGym', () => {
    it('returns zero counts immediately when gym/config missing, disabled, suspended, or Super Admin toggled off feature', async () => {
      const inactiveScenarios = [
        { cfg: null, gym: makeGym() },
        { cfg: makeIntegration(), gym: null },
        { cfg: makeIntegration(), gym: makeGym({ isActive: false }) },
        { cfg: makeIntegration(), gym: makeGym({ enabledFeatures: { ...DEFAULT_GYM_FEATURES, whatsapp: false } }) },
        { cfg: makeIntegration({ isEnabled: false }), gym: makeGym() },
        { cfg: makeIntegration({ phoneNumberId: null }), gym: makeGym() },
        { cfg: makeIntegration({ accessTokenEncrypted: null }), gym: makeGym() },
      ];

      for (const s of inactiveScenarios) {
        vi.clearAllMocks();
        prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(s.cfg);
        prismaMock.gym.findUnique.mockResolvedValue(s.gym);

        const res = await sendAutomatedExpiryRemindersForGym(GYM_ID);
        expect(res).toEqual({ sent: 0, skipped: 0, failed: 0 });
        expect(prismaMock.membership.findMany).not.toHaveBeenCalled();
      }
    });

    it('handles empty schedule arrays and empty query results cleanly', async () => {
      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(
        makeIntegration({ reminderDaysBefore: [] }),
      );
      prismaMock.gym.findUnique.mockResolvedValue(makeGym());

      await expect(sendAutomatedExpiryRemindersForGym(GYM_ID)).resolves.toEqual({
        sent: 0,
        skipped: 0,
        failed: 0,
      });
      expect(prismaMock.membership.findMany).not.toHaveBeenCalled();
    });

    it('processes multi-day reminders respecting gym timezone, deduplication, opt-outs, special characters, and mixed provider outcomes', async () => {
      // 2026-06-15 06:00 UTC is STILL 2026-06-14 23:00 in America/Los_Angeles
      const laGym = makeGym({
        name: 'Iron & Steel "Pro" — Club',
        timezone: 'America/Los_Angeles',
      });
      const cfg = makeIntegration({ reminderDaysBefore: [2, 0] });

      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(cfg);
      prismaMock.gym.findUnique.mockResolvedValue(laGym);

      const msEligible = makeMembership({
        id: 'ms-1',
        memberId: 'mem-1',
        member: {
          id: 'mem-1',
          fullName: "Rohan O'Connor",
          phone: '+919876543211',
          isArchived: false,
          whatsappOptIn: true,
          whatsappOptedOut: false,
        },
      });
      const msDuplicate = makeMembership({ id: 'ms-2', memberId: 'mem-2' });
      const msOptedOut = makeMembership({
        id: 'ms-3',
        memberId: 'mem-3',
        member: {
          id: 'mem-3',
          fullName: 'Priya OptOut',
          phone: '+919876543213',
          isArchived: false,
          whatsappOptIn: true,
          whatsappOptedOut: true,
        },
      });
      const msNoOptInFails = makeMembership({
        id: 'ms-4',
        memberId: 'mem-4',
        member: {
          id: 'mem-4',
          fullName: 'Vikram Disabled',
          phone: '+919876543214',
          isArchived: false,
          whatsappOptIn: false,
          whatsappOptedOut: false,
        },
      });
      const msDay0Fail = makeMembership({
        id: 'ms-5',
        memberId: 'mem-5',
        member: {
          id: 'mem-5',
          fullName: 'Neha Singh',
          phone: '+919876543215',
          isArchived: false,
          whatsappOptIn: true,
          whatsappOptedOut: false,
        },
      });

      prismaMock.membership.findMany
        .mockResolvedValueOnce([msEligible, msDuplicate, msOptedOut, msNoOptInFails])
        .mockResolvedValueOnce([msDay0Fail]);

      prismaMock.whatsAppMessageLog.findUnique
        .mockResolvedValueOnce(null) // ms-1 eligible
        .mockResolvedValueOnce({ id: 'already-sent' }) // ms-2 duplicate
        .mockResolvedValueOnce(null) // ms-3 opted out
        .mockResolvedValueOnce(null) // ms-4 optIn false
        .mockResolvedValueOnce(null); // ms-5 day 0 fail

      let createCounter = 0;
      prismaMock.whatsAppMessageLog.create.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => ({
          id: `log-${++createCounter}`,
          attemptCount: 0,
          maxAttempts: 3,
          ...data,
        }),
      );
      prismaMock.whatsAppMessageLog.findUniqueOrThrow.mockImplementation(
        async ({ where }: { where: { id: string } }) => ({
          id: where.id,
          attemptCount: 0,
          maxAttempts: 3,
        }),
      );

      providerSendMock
        .mockResolvedValueOnce({ ok: true, providerMessageId: 'wamid.auto.1', rawResponse: {} })
        .mockResolvedValueOnce({
          ok: false,
          retryable: true,
          errorCode: '503',
          errorMessage: 'Temp outage',
        });

      prismaMock.whatsAppMessageLog.update
        .mockResolvedValueOnce({ id: 'log-1', status: 'SENT', attemptCount: 1 })
        .mockResolvedValueOnce({ id: 'log-4', status: 'FAILED', attemptCount: 1 });

      const result = await sendAutomatedExpiryRemindersForGym(GYM_ID);

      // d2 from LA local date 2026-06-14 -> 2026-06-16; d0 -> 2026-06-14
      expect(prismaMock.membership.findMany).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: expect.objectContaining({
            gymId: GYM_ID,
            cancelledAt: null,
            expiryDate: new Date('2026-06-16T00:00:00.000Z'),
          }),
        }),
      );
      expect(prismaMock.membership.findMany).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          where: expect.objectContaining({
            expiryDate: new Date('2026-06-14T00:00:00.000Z'),
          }),
        }),
      );
      expect(providerSendMock).toHaveBeenNthCalledWith(
        1,
        expect.anything(),
        expect.objectContaining({
          bodyParameters: ["Rohan O'Connor", 'Iron & Steel "Pro" — Club', '16/06/2026'],
        }),
      );
      expect(prismaMock.whatsAppMessageLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'SKIPPED',
            idempotencyKey: 'expiry:ms-3:d2:2026-06-16',
          }),
        }),
      );
      expect(result).toEqual({ sent: 1, skipped: 3, failed: 1 });
    });
  });

  describe('retryFailedWhatsAppMessages', () => {
    it('retries eligible logs globally or filtered by gym, skipping exhausted/unready logs and isolating thrown errors', async () => {
      const readyCfg = makeIntegration({ reminderTemplateLanguage: 'hi' });
      const activeGym = makeGym({ whatsappIntegration: readyCfg });
      const disabledGym = makeGym({ isActive: false, whatsappIntegration: readyCfg });
      const disabledFeatureGym = makeGym({
        enabledFeatures: { ...DEFAULT_GYM_FEATURES, whatsapp: false },
        whatsappIntegration: readyCfg,
      });

      const dueLogs = [
        // Skipped: attemptCount >= maxAttempts
        {
          id: 'log-maxed',
          gymId: GYM_ID,
          attemptCount: 3,
          maxAttempts: 3,
          recipientPhone: '+919876543210',
          templateName: 'tpl',
          templatePayload: {},
          gym: activeGym,
        },
        // Skipped: integration record missing on gym
        {
          id: 'log-no-cfg',
          gymId: GYM_ID,
          attemptCount: 1,
          maxAttempts: 3,
          recipientPhone: '+919876543210',
          templateName: 'tpl',
          templatePayload: {},
          gym: makeGym({ whatsappIntegration: null }),
        },
        // Skipped: gym suspended
        {
          id: 'log-suspended',
          gymId: GYM_ID,
          attemptCount: 1,
          maxAttempts: 3,
          recipientPhone: '+919876543210',
          templateName: 'tpl',
          templatePayload: {},
          gym: disabledGym,
        },
        // Skipped: Super Admin feature disabled
        {
          id: 'log-flag-off',
          gymId: GYM_ID,
          attemptCount: 1,
          maxAttempts: 3,
          recipientPhone: '+919876543210',
          templateName: 'tpl',
          templatePayload: {},
          gym: disabledFeatureGym,
        },
        // Eligible 1 -> succeeds; falls back language & empty array for malformed payload
        {
          id: 'log-ok',
          gymId: GYM_ID,
          attemptCount: 1,
          maxAttempts: 3,
          recipientPhone: '+919876543210',
          templateName: 'tpl',
          templatePayload: null,
          gym: activeGym,
        },
        // Eligible 2 -> provider rejects unexpectedly; caught & logged, loop continues
        {
          id: 'log-throws',
          gymId: GYM_ID,
          attemptCount: 1,
          maxAttempts: 3,
          recipientPhone: '+919876543211',
          templateName: 'tpl',
          templatePayload: { languageCode: 'en', bodyParameters: ['Vikram'] },
          gym: activeGym,
        },
        // Eligible 3 -> provider returns retryable failure with non-array bodyParameters fallback
        {
          id: 'log-fail-again',
          gymId: GYM_ID,
          attemptCount: 1,
          maxAttempts: 3,
          recipientPhone: '+919876543212',
          templateName: 'tpl',
          templatePayload: { languageCode: 'en', bodyParameters: 'malformed-string' },
          gym: activeGym,
        },
      ];

      prismaMock.whatsAppMessageLog.findMany.mockResolvedValue(dueLogs);
      prismaMock.whatsAppMessageLog.findUniqueOrThrow
        .mockResolvedValueOnce({ id: 'log-ok', attemptCount: 1, maxAttempts: 3 })
        .mockResolvedValueOnce({ id: 'log-fail-again', attemptCount: 1, maxAttempts: 3 });

      providerSendMock
        .mockResolvedValueOnce({ ok: true, providerMessageId: 'wamid.recovered', rawResponse: {} })
        .mockRejectedValueOnce(new Error('Unexpected socket hang up'))
        .mockResolvedValueOnce({
          ok: false,
          retryable: true,
          errorCode: '502',
          errorMessage: 'Bad gateway',
        });

      prismaMock.whatsAppMessageLog.update
        .mockResolvedValueOnce({ id: 'log-ok', status: 'SENT', attemptCount: 2 })
        .mockResolvedValueOnce({ id: 'log-fail-again', status: 'FAILED', attemptCount: 2 });

      const result = await retryFailedWhatsAppMessages(GYM_ID);

      expect(prismaMock.whatsAppMessageLog.findMany).toHaveBeenCalledWith({
        where: {
          gymId: GYM_ID,
          status: 'FAILED',
          nextRetryAt: { lte: new Date('2026-06-15T06:00:00.000Z') },
        },
        include: { gym: { include: { whatsappIntegration: true } } },
        take: 50,
      });
      expect(providerSendMock).toHaveBeenNthCalledWith(
        1,
        expect.anything(),
        {
          recipientPhone: '+919876543210',
          templateName: 'tpl',
          languageCode: 'hi',
          bodyParameters: [],
        },
      );
      expect(loggerErrorMock).toHaveBeenCalledWith(
        expect.objectContaining({ logId: 'log-throws' }),
        'Error retrying WhatsApp message',
      );
      expect(result).toEqual({ retried: 3, succeeded: 1 });
    });

    it('omits gymId from query when invoked globally without filter and handles empty batch', async () => {
      prismaMock.whatsAppMessageLog.findMany.mockResolvedValue([]);

      const res = await retryFailedWhatsAppMessages();

      const queryWhere = prismaMock.whatsAppMessageLog.findMany.mock.calls[0]![0].where;
      expect(queryWhere).not.toHaveProperty('gymId');
      expect(res).toEqual({ retried: 0, succeeded: 0 });
    });
  });

  describe('sendDailyOwnerReportWhatsAppForGym', () => {
    it('skips when integration disabled, owner report disabled, owner number missing, or report already logged today', async () => {
      const skipScenarios = [
        { cfg: null, gym: makeGym(), existing: null },
        { cfg: makeIntegration(), gym: null, existing: null },
        { cfg: makeIntegration({ isEnabled: false, ownerReportEnabled: true, ownerWhatsAppNumber: '+919999999999' }), gym: makeGym(), existing: null },
        { cfg: makeIntegration({ ownerReportEnabled: true, ownerWhatsAppNumber: '+919999999999' }), gym: makeGym({ enabledFeatures: undefined }), existing: { id: 'already-sent' } },
        { cfg: makeIntegration({ ownerReportEnabled: false, ownerWhatsAppNumber: '+919999999999' }), gym: makeGym(), existing: null },
        { cfg: makeIntegration({ ownerReportEnabled: true, ownerWhatsAppNumber: null }), gym: makeGym(), existing: null },
        { cfg: makeIntegration({ ownerReportEnabled: true, ownerWhatsAppNumber: '+919999999999' }), gym: makeGym({ isActive: false }), existing: null },
        { cfg: makeIntegration({ ownerReportEnabled: true, ownerWhatsAppNumber: '+919999999999' }), gym: makeGym(), existing: { id: 'already-sent' } },
      ];

      for (const s of skipScenarios) {
        vi.clearAllMocks();
        prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(s.cfg);
        prismaMock.gym.findUnique.mockResolvedValue(s.gym);
        prismaMock.whatsAppMessageLog.findUnique.mockResolvedValue(s.existing);

        const res = await sendDailyOwnerReportWhatsAppForGym(GYM_ID);
        expect(res).toEqual({ sent: false, skipped: true });
        expect(generateReportSummaryMock).not.toHaveBeenCalled();
      }
    });

    it('generates daily report, formats 7 owner parameters, dispatches, and returns sent status on success and failure', async () => {
      const cfg = makeIntegration({
        ownerReportEnabled: true,
        ownerWhatsAppNumber: '+919876500000',
        dailyReportTemplateName: 'daily_gym_report',
        reminderTemplateLanguage: 'en',
      });
      const gym = makeGym();
      const summary = {
        summary: {
          totalActiveMembers: 120,
          newRegistrations: 4,
          expiringSoon: 9,
          paymentsCollectedToday: 18500,
          pendingPaymentsAmount: 6400,
        },
      };

      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(cfg);
      prismaMock.gym.findUnique.mockResolvedValue(gym);
      prismaMock.whatsAppMessageLog.findUnique.mockResolvedValue(null);
      generateReportSummaryMock.mockResolvedValue(summary);
      prismaMock.whatsAppMessageLog.create.mockResolvedValue({
        id: LOG_ID,
        attemptCount: 0,
        maxAttempts: 3,
      });
      prismaMock.whatsAppMessageLog.findUniqueOrThrow.mockResolvedValue({
        id: LOG_ID,
        attemptCount: 0,
        maxAttempts: 3,
      });
      providerSendMock.mockResolvedValue({ ok: true, providerMessageId: 'wamid.owner.1', rawResponse: {} });
      prismaMock.whatsAppMessageLog.update.mockResolvedValue({ id: LOG_ID, status: 'SENT', attemptCount: 1 });

      const okRes = await sendDailyOwnerReportWhatsAppForGym(GYM_ID);

      expect(generateReportSummaryMock).toHaveBeenCalledWith(GYM_ID, 'Asia/Kolkata', 7, {
        period: 'daily',
        date: '2026-06-15',
      });
      expect(providerSendMock).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          recipientPhone: '+919876500000',
          templateName: 'daily_gym_report',
          bodyParameters: [
            'Iron Forge Studio',
            '15/06/2026',
            '120',
            '4',
            '9',
            expect.stringContaining('18,500'),
            expect.stringContaining('6,400'),
          ],
        }),
      );
      expect(okRes).toEqual({ sent: true, skipped: false, status: 'SENT' });

      // Failure path returns { sent: false, skipped: false, status: 'FAILED' }
      providerSendMock.mockResolvedValueOnce({
        ok: false,
        retryable: false,
        errorCode: '132001',
        errorMessage: 'Template missing',
      });
      prismaMock.whatsAppMessageLog.update.mockResolvedValueOnce({
        id: LOG_ID,
        status: 'FAILED',
        attemptCount: 1,
      });

      const failRes = await sendDailyOwnerReportWhatsAppForGym(GYM_ID);
      expect(failRes).toEqual({ sent: false, skipped: false, status: 'FAILED' });
    });

    it('propagates errors if generateReportSummary fails', async () => {
      prismaMock.whatsAppIntegration.findUnique.mockResolvedValue(
        makeIntegration({ ownerReportEnabled: true, ownerWhatsAppNumber: '+919876500000' }),
      );
      prismaMock.gym.findUnique.mockResolvedValue(makeGym());
      prismaMock.whatsAppMessageLog.findUnique.mockResolvedValue(null);
      generateReportSummaryMock.mockRejectedValue(new Error('Report query timeout'));

      await expect(sendDailyOwnerReportWhatsAppForGym(GYM_ID)).rejects.toThrow(
        'Report query timeout',
      );
      expect(prismaMock.whatsAppMessageLog.create).not.toHaveBeenCalled();
    });
  });

  describe('listWhatsAppLogs & listJobLogs', () => {
    it('builds combined status, messageType, and search filters with pagination metadata', async () => {
      prismaMock.whatsAppMessageLog.count.mockResolvedValue(25);
      prismaMock.whatsAppMessageLog.findMany.mockResolvedValue([{ id: LOG_ID }]);

      const result = await listWhatsAppLogs(GYM_ID, {
        page: 3,
        pageSize: 10,
        status: 'FAILED',
        messageType: 'EXPIRY_REMINDER',
        search: 'Aarav',
      });

      expect(prismaMock.whatsAppMessageLog.count).toHaveBeenCalledWith({
        where: {
          gymId: GYM_ID,
          status: 'FAILED',
          messageType: 'EXPIRY_REMINDER',
          OR: [
            { recipientPhone: { contains: 'Aarav', mode: 'insensitive' } },
            { member: { fullName: { contains: 'Aarav', mode: 'insensitive' } } },
            { member: { memberCode: { contains: 'Aarav', mode: 'insensitive' } } },
          ],
        },
      });
      expect(prismaMock.whatsAppMessageLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 10,
          orderBy: { createdAt: 'desc' },
        }),
      );
      expect(result).toEqual({
        items: [{ id: LOG_ID }],
        meta: { page: 3, pageSize: 10, total: 25, totalPages: 3 },
      });
    });

    it('handles omitted optional filters and empty results cleanly', async () => {
      prismaMock.whatsAppMessageLog.count.mockResolvedValue(0);
      prismaMock.whatsAppMessageLog.findMany.mockResolvedValue([]);

      const result = await listWhatsAppLogs(GYM_ID, { page: 1, pageSize: 20 });

      expect(prismaMock.whatsAppMessageLog.count).toHaveBeenCalledWith({
        where: { gymId: GYM_ID },
      });
      expect(result.meta).toEqual({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
    });

    it('lists recent 30 job execution logs scoped strictly to gymId', async () => {
      prismaMock.jobExecutionLog.findMany.mockResolvedValue([{ id: 'job-1' }]);

      const jobs = await listJobLogs(GYM_ID);

      expect(prismaMock.jobExecutionLog.findMany).toHaveBeenCalledWith({
        where: { gymId: GYM_ID },
        orderBy: { startedAt: 'desc' },
        take: 30,
      });
      expect(jobs).toEqual([{ id: 'job-1' }]);
    });
  });
});
