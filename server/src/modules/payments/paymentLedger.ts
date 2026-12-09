import type {
  MembershipPaymentStatus,
  PaymentMethod,
  PaymentRecordStatus,
  PaymentType,
  Prisma,
} from '@prisma/client';
import { roundMoney, toNumberMoney } from '@fitledger/shared';
import { nextGymCode } from '../../utils/counters.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';

export interface AppendLedgerEntryInput {
  gymId: string;
  membershipId: string;
  type: PaymentType;
  amount: number;
  paymentDate?: Date;
  paymentMethod: PaymentMethod;
  transactionReference?: string | null;
  status?: PaymentRecordStatus;
  notes?: string | null;
  idempotencyKey?: string | null;
  recordedByUserId: string;
}

export function deriveMembershipPaymentStatus(
  finalAmount: number,
  netPaid: number,
  totalRefunded: number,
): MembershipPaymentStatus {
  const cleanFinal = roundMoney(finalAmount);
  const cleanPaid = roundMoney(netPaid);
  if (cleanPaid <= 0) {
    return totalRefunded > 0 ? 'REFUNDED' : 'UNPAID';
  }
  if (cleanPaid < cleanFinal) {
    return 'PARTIAL';
  }
  return 'PAID';
}

export async function recalculateMembershipPaymentsTx(
  tx: Prisma.TransactionClient,
  gymId: string,
  membershipId: string,
) {
  const membership = await tx.membership.findFirst({
    where: { id: membershipId, gymId },
    select: { id: true, finalAmount: true, memberId: true },
  });
  if (!membership) {
    throw new NotFoundError('Membership not found');
  }

  const aggregates = await tx.payment.groupBy({
    by: ['type'],
    where: {
      gymId,
      membershipId,
      status: 'COMPLETED',
    },
    _sum: { amount: true },
  });

  let completedPayments = 0;
  let completedRefunds = 0;
  for (const row of aggregates) {
    if (row.type === 'PAYMENT') {
      completedPayments = toNumberMoney(row._sum.amount);
    } else if (row.type === 'REFUND') {
      completedRefunds = toNumberMoney(row._sum.amount);
    }
  }

  const netPaid = Math.max(0, roundMoney(completedPayments - completedRefunds));
  const finalAmount = toNumberMoney(membership.finalAmount);
  const paymentStatus = deriveMembershipPaymentStatus(finalAmount, netPaid, completedRefunds);

  const updated = await tx.membership.update({
    where: { id: membership.id },
    data: {
      paidAmount: netPaid,
      paymentStatus,
    },
  });

  return {
    membership: updated,
    netPaid,
    outstandingBalance: Math.max(0, roundMoney(finalAmount - netPaid)),
  };
}

export async function appendPaymentLedgerTx(
  tx: Prisma.TransactionClient,
  input: AppendLedgerEntryInput,
) {
  if (input.idempotencyKey) {
    const existing = await tx.payment.findUnique({
      where: {
        gymId_idempotencyKey: {
          gymId: input.gymId,
          idempotencyKey: input.idempotencyKey,
        },
      },
    });
    if (existing) {
      return { payment: existing, duplicate: true };
    }
  }

  const membership = await tx.membership.findFirst({
    where: { id: input.membershipId, gymId: input.gymId },
    select: {
      id: true,
      memberId: true,
      finalAmount: true,
      paidAmount: true,
      status: true,
    },
  });

  if (!membership) {
    throw new NotFoundError('Membership not found for this gym');
  }

  const amount = roundMoney(input.amount);
  if (amount <= 0) {
    throw new BadRequestError('Payment amount must be greater than zero');
  }

  const finalAmount = toNumberMoney(membership.finalAmount);
  const currentPaid = toNumberMoney(membership.paidAmount);
  const entryStatus: PaymentRecordStatus = input.status ?? 'COMPLETED';

  if (input.type === 'PAYMENT' && entryStatus === 'COMPLETED') {
    const outstanding = roundMoney(finalAmount - currentPaid);
    if (outstanding <= 0) {
      throw new ConflictError('This membership is already fully paid');
    }
    if (amount > outstanding + 0.001) {
      throw new BadRequestError(
        `Payment exceeds outstanding balance of ${outstanding.toFixed(2)}`,
      );
    }
  }

  if (input.type === 'REFUND') {
    if (amount > currentPaid + 0.001) {
      throw new BadRequestError(
        `Refund cannot exceed net paid amount of ${currentPaid.toFixed(2)}`,
      );
    }
  }

  const receiptNumber = await nextGymCode(tx, input.gymId, 'RECEIPT_NUMBER', 'RCP', 4);

  const payment = await tx.payment.create({
    data: {
      gymId: input.gymId,
      memberId: membership.memberId,
      membershipId: membership.id,
      receiptNumber,
      type: input.type,
      amount,
      paymentDate: input.paymentDate ?? new Date(),
      paymentMethod: input.paymentMethod,
      transactionReference: input.transactionReference ?? null,
      status: entryStatus,
      idempotencyKey: input.idempotencyKey ?? null,
      notes: input.notes ?? null,
      recordedByUserId: input.recordedByUserId,
      settledAt: entryStatus === 'COMPLETED' ? new Date() : null,
    },
  });

  const summary = await recalculateMembershipPaymentsTx(tx, input.gymId, membership.id);

  return {
    payment,
    duplicate: false,
    membershipSummary: summary,
  };
}
