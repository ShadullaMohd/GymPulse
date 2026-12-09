import type { Prisma } from '@prisma/client';
import {
  roundMoney,
  toNumberMoney,
  type PaymentQueryInput,
  type RecordPaymentInput,
  type RefundPaymentInput,
  type SettlePendingPaymentInput,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import { generatePaymentReceiptPdf } from '../../services/pdf.service.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { buildPaginationMeta } from '../../utils/response.js';
import { zonedRangeToUtc } from '../../utils/timezoneRange.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { appendPaymentLedgerTx, recalculateMembershipPaymentsTx } from './paymentLedger.js';

export async function listPayments(
  gymId: string,
  timezone: string,
  query: PaymentQueryInput,
) {
  const dateFilter: Prisma.PaymentWhereInput =
    query.fromDate || query.toDate
      ? (() => {
          const fromIso = query.fromDate || '2000-01-01';
          const toIso = query.toDate || '2099-12-31';
          const { startUtc, endExclusiveUtc } = zonedRangeToUtc(fromIso, toIso, timezone);
          return { paymentDate: { gte: startUtc, lt: endExclusiveUtc } };
        })()
      : {};

  const where: Prisma.PaymentWhereInput = {
    gymId,
    ...(query.memberId ? { memberId: query.memberId } : {}),
    ...(query.membershipId ? { membershipId: query.membershipId } : {}),
    ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...dateFilter,
    ...(query.search
      ? {
          OR: [
            { receiptNumber: { contains: query.search, mode: 'insensitive' } },
            { transactionReference: { contains: query.search, mode: 'insensitive' } },
            { member: { fullName: { contains: query.search, mode: 'insensitive' } } },
            { member: { phone: { contains: query.search, mode: 'insensitive' } } },
            { member: { memberCode: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;
  const { type: _ignoredType, status: _ignoredStatus, ...baseSummaryWhere } = where;

  const [total, rows, summaryGroups] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      include: {
        member: {
          select: { id: true, memberCode: true, fullName: true, phone: true },
        },
        membership: {
          select: {
            id: true,
            planNameSnapshot: true,
            finalAmount: true,
            paidAmount: true,
            paymentStatus: true,
          },
        },
        recordedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { [query.sortBy]: query.sortOrder },
      skip,
      take: query.pageSize,
    }),
    prisma.payment.groupBy({
      by: ['type', 'status'],
      where: baseSummaryWhere,
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);

  let totalCollected = 0;
  let totalRefunded = 0;
  let pendingAmount = 0;
  let pendingCount = 0;

  for (const group of summaryGroups) {
    const amt = toNumberMoney(group._sum.amount);
    if (group.status === 'PENDING') {
      pendingAmount = roundMoney(pendingAmount + amt);
      pendingCount += group._count._all;
    } else if (group.status === 'COMPLETED') {
      if (group.type === 'PAYMENT') {
        totalCollected = roundMoney(totalCollected + amt);
      } else if (group.type === 'REFUND') {
        totalRefunded = roundMoney(totalRefunded + amt);
      }
    }
  }

  return {
    items: rows.map((p) => ({
      id: p.id,
      receiptNumber: p.receiptNumber,
      membershipId: p.membershipId,
      memberId: p.memberId,
      planName: p.membership.planNameSnapshot,
      type: p.type,
      amount: toNumberMoney(p.amount),
      paymentDate: p.paymentDate,
      paymentMethod: p.paymentMethod,
      transactionReference: p.transactionReference,
      status: p.status,
      notes: p.notes,
      recordedByName: p.recordedBy.fullName,
      createdAt: p.createdAt,
      member: p.member,
      membership: {
        id: p.membership.id,
        planNameSnapshot: p.membership.planNameSnapshot,
        finalAmount: toNumberMoney(p.membership.finalAmount),
        paidAmount: toNumberMoney(p.membership.paidAmount),
        paymentStatus: p.membership.paymentStatus,
      },
    })),
    summary: {
      totalCollected,
      totalRefunded,
      netRevenue: roundMoney(totalCollected - totalRefunded),
      pendingAmount,
      pendingCount,
    },
    meta: buildPaginationMeta(query.page, query.pageSize, total),
  };
}

export async function listOutstandingMemberships(gymId: string) {
  const memberships = await prisma.membership.findMany({
    where: {
      gymId,
      cancelledAt: null,
      paymentStatus: { in: ['UNPAID', 'PARTIAL'] },
    },
    include: {
      member: {
        select: { id: true, memberCode: true, fullName: true, phone: true, isArchived: true },
      },
    },
    orderBy: [{ createdAt: 'desc' }],
    take: 200,
  });

  return memberships
    .map((m) => {
      const finalAmount = toNumberMoney(m.finalAmount);
      const paidAmount = toNumberMoney(m.paidAmount);
      const outstandingBalance = Math.max(0, roundMoney(finalAmount - paidAmount));
      return {
        id: m.id,
        planNameSnapshot: m.planNameSnapshot,
        finalAmount,
        paidAmount,
        outstandingBalance,
        paymentStatus: m.paymentStatus,
        status: m.status,
        member: m.member,
      };
    })
    .filter((m) => m.outstandingBalance > 0);
}

export async function recordPayment(
  gymId: string,
  userId: string,
  input: RecordPaymentInput,
  headerIdempotencyKey?: string,
) {
  const key = input.idempotencyKey || headerIdempotencyKey || undefined;

  const result = await prisma.$transaction(async (tx) => {
    const res = await appendPaymentLedgerTx(tx, {
      gymId,
      membershipId: input.membershipId,
      type: 'PAYMENT',
      amount: input.amount,
      paymentDate: input.paymentDate ? new Date(input.paymentDate) : new Date(),
      paymentMethod: input.paymentMethod,
      transactionReference: input.transactionReference ?? null,
      status: input.status ?? 'COMPLETED',
      notes: input.notes ?? null,
      idempotencyKey: key ?? null,
      recordedByUserId: userId,
    });

    if (!res.duplicate) {
      await recordAuditLog({
        gymId,
        actorUserId: userId,
        action: 'PAYMENT_RECORDED',
        entityType: 'Payment',
        entityId: res.payment.id,
        metadata: {
          receiptNumber: res.payment.receiptNumber,
          membershipId: input.membershipId,
          amount: toNumberMoney(res.payment.amount),
          method: res.payment.paymentMethod,
          status: res.payment.status,
        },
        tx,
      });
    }

    return res;
  });

  return {
    payment: {
      ...result.payment,
      amount: toNumberMoney(result.payment.amount),
    },
    duplicate: result.duplicate,
  };
}

export async function recordRefund(
  gymId: string,
  userId: string,
  input: RefundPaymentInput,
  headerIdempotencyKey?: string,
) {
  const key = input.idempotencyKey || headerIdempotencyKey || undefined;

  const result = await prisma.$transaction(async (tx) => {
    const res = await appendPaymentLedgerTx(tx, {
      gymId,
      membershipId: input.membershipId,
      type: 'REFUND',
      amount: input.amount,
      paymentMethod: input.paymentMethod,
      transactionReference: input.transactionReference ?? null,
      status: 'COMPLETED',
      notes: input.notes ?? null,
      idempotencyKey: key ?? null,
      recordedByUserId: userId,
    });

    if (!res.duplicate) {
      await recordAuditLog({
        gymId,
        actorUserId: userId,
        action: 'PAYMENT_REFUNDED',
        entityType: 'Payment',
        entityId: res.payment.id,
        metadata: {
          receiptNumber: res.payment.receiptNumber,
          membershipId: input.membershipId,
          amount: toNumberMoney(res.payment.amount),
          method: res.payment.paymentMethod,
        },
        tx,
      });
    }

    return res;
  });

  return {
    payment: {
      ...result.payment,
      amount: toNumberMoney(result.payment.amount),
    },
    duplicate: result.duplicate,
  };
}

export async function settlePendingPayment(
  gymId: string,
  paymentId: string,
  userId: string,
  input: SettlePendingPaymentInput,
) {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, gymId },
    include: { membership: true },
  });

  if (!payment) {
    throw new NotFoundError('Payment record not found');
  }
  if (payment.status !== 'PENDING') {
    throw new BadRequestError('Only pending payments can be settled');
  }
  if (payment.type !== 'PAYMENT') {
    throw new BadRequestError('Invalid payment type for settlement');
  }

  const settled = await prisma.$transaction(async (tx) => {
    const finalAmount = toNumberMoney(payment.membership.finalAmount);
    const currentPaid = toNumberMoney(payment.membership.paidAmount);
    const amount = toNumberMoney(payment.amount);
    if (currentPaid + amount > finalAmount + 0.001) {
      throw new ConflictError('Settling this payment would exceed membership total amount');
    }

    const updated = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: 'COMPLETED',
        settledAt: new Date(),
        ...(input.transactionReference ? { transactionReference: input.transactionReference } : {}),
        ...(input.notes ? { notes: `${payment.notes ?? ''}\n${input.notes}`.trim() } : {}),
      },
    });

    await recalculateMembershipPaymentsTx(tx, gymId, payment.membershipId);

    await recordAuditLog({
      gymId,
      actorUserId: userId,
      action: 'PAYMENT_SETTLED',
      entityType: 'Payment',
      entityId: payment.id,
      metadata: { receiptNumber: payment.receiptNumber, amount },
      tx,
    });

    return updated;
  });

  return { ...settled, amount: toNumberMoney(settled.amount) };
}

export async function getPaymentReceiptData(gymId: string, paymentId: string) {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, gymId },
    include: {
      gym: true,
      member: true,
      membership: true,
      recordedBy: { select: { fullName: true } },
    },
  });

  if (!payment) {
    throw new NotFoundError('Payment receipt not found');
  }

  const finalAmount = toNumberMoney(payment.membership.finalAmount);
  const paidAmount = toNumberMoney(payment.membership.paidAmount);

  return {
    gym: {
      name: payment.gym.name,
      phone: payment.gym.phone,
      email: payment.gym.email,
      addressLine1: payment.gym.addressLine1,
      city: payment.gym.city,
      state: payment.gym.state,
      postalCode: payment.gym.postalCode,
      gstNumber: payment.gym.gstNumber,
      currency: payment.gym.currency,
      timezone: payment.gym.timezone,
    },
    payment: {
      id: payment.id,
      receiptNumber: payment.receiptNumber,
      type: payment.type,
      amount: toNumberMoney(payment.amount),
      paymentDate: payment.paymentDate,
      paymentMethod: payment.paymentMethod,
      transactionReference: payment.transactionReference,
      status: payment.status,
      notes: payment.notes,
      recordedByName: payment.recordedBy.fullName,
    },
    member: {
      id: payment.member.id,
      memberCode: payment.member.memberCode,
      fullName: payment.member.fullName,
      phone: payment.member.phone,
      email: payment.member.email,
    },
    membership: {
      id: payment.membership.id,
      planName: payment.membership.planNameSnapshot,
      startDate: payment.membership.startDate.toISOString().slice(0, 10),
      expiryDate: payment.membership.expiryDate.toISOString().slice(0, 10),
      finalAmount,
      paidAmount,
      outstandingBalance: Math.max(0, roundMoney(finalAmount - paidAmount)),
      paymentStatus: payment.membership.paymentStatus,
    },
  };
}

export async function getPaymentReceiptPdf(gymId: string, paymentId: string) {
  const receipt = await getPaymentReceiptData(gymId, paymentId);
  const buffer = await generatePaymentReceiptPdf(receipt);
  return {
    receiptNumber: receipt.payment.receiptNumber,
    buffer,
  };
}
