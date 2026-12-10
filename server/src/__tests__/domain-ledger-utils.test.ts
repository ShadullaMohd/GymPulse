import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDaysToCalendar, getTodayInTimezone } from '@fitledger/shared';
import { prisma } from '../config/prisma.js';
import { runGlobalReconciliationJob } from '../jobs/jobs.handlers.js';
import { reconcileGymMembershipStatuses } from '../modules/memberships/memberships.domain.js';
import {
  appendPaymentLedgerTx,
  deriveMembershipPaymentStatus,
} from '../modules/payments/paymentLedger.js';
import { generateReportSummary } from '../modules/reports/reports.service.js';
import { decryptSecret, encryptSecret, hashPassword, maskSecretTail } from '../utils/crypto.js';
import { buildCsv, escapeCsvCell } from '../utils/csv.js';
import {
  resolveDatePresetRange,
  resolveReportWindow,
  utcToZonedCalendarDate,
  zonedRangeToUtc,
  zonedStartOfDayUtc,
} from '../utils/timezoneRange.js';

describe('@fitledger/server utilities, ledger math, timezone windows & job handlers', () => {
  describe('AES-256-GCM encryption & secret masking', () => {
    it('encrypts and decrypts secrets symmetrically with random IVs and detects tampering', () => {
      const secret = 'EAAGm0PX4ZCpsBA-whatsapp-permanent-token-123';
      const cipher1 = encryptSecret(secret);
      const cipher2 = encryptSecret(secret);

      expect(cipher1).not.toBe(secret);
      expect(cipher1).not.toBe(cipher2); // distinct 12-byte random IVs
      expect(decryptSecret(cipher1)).toBe(secret);
      expect(decryptSecret(cipher2)).toBe(secret);

      const parts = cipher1.split(':');
      expect(parts).toHaveLength(3);
      const tampered = `${parts[0]}:${parts[1]}:${Buffer.from('tampered').toString('base64')}`;
      expect(() => decryptSecret(tampered)).toThrow();
      expect(() => decryptSecret('malformed-payload')).toThrow('Invalid encrypted secret payload');

      expect(maskSecretTail('abcd')).toBe('••••');
      expect(maskSecretTail('  token-9876  ')).toBe('9876');
    });
  });

  describe('CSV injection protection & RFC4180 serialization', () => {
    it('prefixes dangerous spreadsheet formula starters (=, +, -, @, tab, CR) and quotes commas/newlines', () => {
      expect(escapeCsvCell(null)).toBe('');
      expect(escapeCsvCell(undefined)).toBe('');
      expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
      expect(escapeCsvCell('+123456')).toBe("'+123456");
      expect(escapeCsvCell('-100')).toBe("'-100");
      expect(escapeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
      expect(escapeCsvCell('Aarav, "Pro"\nPune')).toBe('"Aarav, ""Pro""\nPune"');

      const csv = buildCsv(['Name', 'Notes'], [['Riya', '=1+1']]);
      expect(csv).toBe("Name,Notes\r\nRiya,'=1+1");
    });
  });

  describe('Timezone calendar & reporting windows (Asia/Kolkata)', () => {
    it('converts IST day boundaries accurately to UTC (+05:30 offset)', () => {
      const istStart = zonedStartOfDayUtc('2026-04-01', 'Asia/Kolkata');
      // 2026-04-01 00:00 IST == 2026-03-31 18:30 UTC
      expect(istStart.toISOString()).toBe('2026-03-31T18:30:00.000Z');
      expect(utcToZonedCalendarDate(istStart, 'Asia/Kolkata')).toBe('2026-04-01');

      const range = zonedRangeToUtc('2026-04-01', '2026-04-01', 'Asia/Kolkata');
      expect(range.endExclusiveUtc.getTime() - range.startUtc.getTime()).toBe(86_400_000);
    });

    it('resolves dashboard presets & report windows and swaps inverted custom bounds', () => {
      const todayIst = getTodayInTimezone('Asia/Kolkata');
      expect(resolveDatePresetRange('today', 'Asia/Kolkata')).toEqual({
        fromIso: todayIst,
        toIso: todayIst,
      });
      expect(resolveDatePresetRange('last_7_days', 'Asia/Kolkata')).toEqual({
        fromIso: addDaysToCalendar(todayIst, -6),
        toIso: todayIst,
      });
      expect(
        resolveDatePresetRange('custom', 'Asia/Kolkata', '2026-04-20', '2026-04-05'),
      ).toEqual({
        fromIso: '2026-04-05',
        toIso: '2026-04-20',
      });

      const monthly = resolveReportWindow('monthly', 'Asia/Kolkata', '2024-02-12');
      expect(monthly.fromIso).toBe('2024-02-01');
      expect(monthly.toIso).toBe('2024-02-29'); // leap year bound
    });
  });

  describe('Payment status & immutable transactional ledger (PostgreSQL fitledger_test)', () => {
    let gymId = '';
    let userId = '';
    let memberId = '';
    let planId = '';
    let membershipId = '';

    beforeAll(async () => {
      const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const pwHash = await hashPassword('LedgerPass123');
      const setup = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            fullName: 'Ledger Tester',
            email: `ledger_${suffix}@gympulse.test`,
            passwordHash: pwHash,
          },
        });
        const gym = await tx.gym.create({
          data: {
            name: `Ledger Barbell ${suffix}`,
            slug: `ledger-barbell-${suffix}`,
            timezone: 'Asia/Kolkata',
            expiryThresholdDays: 7,
            gymUsers: { create: { userId: user.id, role: 'OWNER', isDefault: true } },
          },
        });
        const plan = await tx.membershipPlan.create({
          data: {
            gymId: gym.id,
            name: 'Quarterly Core',
            durationValue: 3,
            durationUnit: 'MONTHS',
            durationDaysApprox: 90,
            price: 3000,
          },
        });
        const member = await tx.member.create({
          data: {
            gymId: gym.id,
            memberCode: 'MEM-0001',
            fullName: 'Siddharth Rao',
            phone: `+9198${String(Date.now()).slice(-8)}`,
            joiningDate: new Date('2026-01-01T00:00:00.000Z'),
          },
        });
        const todayIso = getTodayInTimezone('Asia/Kolkata');
        const soonExpiry = addDaysToCalendar(todayIso, 3);
        const membership = await tx.membership.create({
          data: {
            gymId: gym.id,
            memberId: member.id,
            planId: plan.id,
            planNameSnapshot: plan.name,
            durationLabelSnapshot: '3 months',
            startDate: new Date(`${addDaysToCalendar(todayIso, -10)}T00:00:00.000Z`),
            expiryDate: new Date(`${soonExpiry}T00:00:00.000Z`),
            totalAmount: 3000,
            discountAmount: 500,
            finalAmount: 2500,
            paidAmount: 0,
            paymentStatus: 'UNPAID',
            status: 'ACTIVE', // intentionally stale so reconciliation checks updating to EXPIRING_SOON
            createdByUserId: user.id,
          },
        });
        return { user, gym, plan, member, membership };
      });
      userId = setup.user.id;
      gymId = setup.gym.id;
      planId = setup.plan.id;
      memberId = setup.member.id;
      membershipId = setup.membership.id;
    });

    afterAll(async () => {
      if (gymId) {
        await prisma.gym.delete({ where: { id: gymId } }).catch(() => undefined);
      }
      if (userId) {
        await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
      }
    });

    it('derives payment statuses across UNPAID, PARTIAL, PAID, and REFUNDED transitions', () => {
      expect(deriveMembershipPaymentStatus(2500, 0, 0)).toBe('UNPAID');
      expect(deriveMembershipPaymentStatus(2500, 0, 500)).toBe('REFUNDED');
      expect(deriveMembershipPaymentStatus(2500, 1000, 0)).toBe('PARTIAL');
      expect(deriveMembershipPaymentStatus(2500, 2500, 0)).toBe('PAID');
    });

    it('enforces idempotency, overpayment protection, over-refund protection, and sequential receipts', async () => {
      // Partial payment ₹1,000 with idempotency key
      const p1 = await prisma.$transaction((tx) =>
        appendPaymentLedgerTx(tx, {
          gymId,
          membershipId,
          type: 'PAYMENT',
          amount: 1000,
          paymentMethod: 'UPI',
          idempotencyKey: `idem-${membershipId}-1`,
          recordedByUserId: userId,
        }),
      );
      expect(p1.duplicate).toBe(false);
      expect(p1.payment.receiptNumber).toBe('RCP-0001');
      expect(p1.membershipSummary?.membership.paymentStatus).toBe('PARTIAL');
      expect(p1.membershipSummary?.outstandingBalance).toBe(1500);

      // Re-submitting same idempotencyKey returns existing entry without incrementing receipts
      const p1Dup = await prisma.$transaction((tx) =>
        appendPaymentLedgerTx(tx, {
          gymId,
          membershipId,
          type: 'PAYMENT',
          amount: 1000,
          paymentMethod: 'UPI',
          idempotencyKey: `idem-${membershipId}-1`,
          recordedByUserId: userId,
        }),
      );
      expect(p1Dup.duplicate).toBe(true);
      expect(p1Dup.payment.id).toBe(p1.payment.id);

      // Payment exceeding remaining balance ₹1,500 must fail
      await expect(
        prisma.$transaction((tx) =>
          appendPaymentLedgerTx(tx, {
            gymId,
            membershipId,
            type: 'PAYMENT',
            amount: 1600,
            paymentMethod: 'CASH',
            recordedByUserId: userId,
          }),
        ),
      ).rejects.toThrow(/exceeds outstanding balance/i);

      // Refund exceeding paid ₹1,000 must fail
      await expect(
        prisma.$transaction((tx) =>
          appendPaymentLedgerTx(tx, {
            gymId,
            membershipId,
            type: 'REFUND',
            amount: 1200,
            paymentMethod: 'CASH',
            recordedByUserId: userId,
          }),
        ),
      ).rejects.toThrow(/Refund cannot exceed net paid amount/i);

      // Settle remaining ₹1,500 -> transitions membership to PAID
      const p2 = await prisma.$transaction((tx) =>
        appendPaymentLedgerTx(tx, {
          gymId,
          membershipId,
          type: 'PAYMENT',
          amount: 1500,
          paymentMethod: 'CARD',
          recordedByUserId: userId,
        }),
      );
      expect(p2.payment.receiptNumber).toBe('RCP-0002');
      expect(p2.membershipSummary?.membership.paymentStatus).toBe('PAID');

      // Further completed payments when PAID must throw 409 Conflict
      await expect(
        prisma.$transaction((tx) =>
          appendPaymentLedgerTx(tx, {
            gymId,
            membershipId,
            type: 'PAYMENT',
            amount: 100,
            paymentMethod: 'CASH',
            recordedByUserId: userId,
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it('reconciles stale ACTIVE membership to EXPIRING_SOON, generates DB report summary, and logs global job run', async () => {
      const reconciled = await reconcileGymMembershipStatuses(gymId, 'Asia/Kolkata', 7);
      expect(reconciled.updatedCount).toBeGreaterThanOrEqual(1);

      const updatedMembership = await prisma.membership.findUniqueOrThrow({
        where: { id: membershipId },
      });
      expect(updatedMembership.status).toBe('EXPIRING_SOON');

      const report = await generateReportSummary(gymId, 'Asia/Kolkata', 7, { period: 'daily' });
      expect(report.summary.totalActiveMembers).toBe(1);
      expect(report.summary.expiringSoon).toBe(1);
      expect(report.summary.paymentsCollectedToday).toBe(2500);
      expect(report.summary.totalRevenue).toBe(2500);
      expect(report.expiringList).toHaveLength(1);
      expect(report.expiringList[0]?.memberName).toBe('Siddharth Rao');

      const jobRes = await runGlobalReconciliationJob();
      expect(jobRes.details.gymsChecked).toBeGreaterThanOrEqual(1);
      const latestLog = await prisma.jobExecutionLog.findFirst({
        where: { jobName: 'MEMBERSHIP_RECONCILIATION' },
        orderBy: { startedAt: 'desc' },
      });
      expect(latestLog?.status).toBe('SUCCESS');

      void planId;
      void memberId;
    });
  });
});
