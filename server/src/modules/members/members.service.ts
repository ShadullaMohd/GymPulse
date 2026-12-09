import fs from 'node:fs/promises';
import path from 'node:path';
import type { Prisma } from '@prisma/client';
import {
  dateToIsoCalendar,
  formatDateIN,
  formatPhoneDisplay,
  normalizeIndianPhone,
  roundMoney,
  toNumberMoney,
  toUtcMidnightDate,
  type CreateMemberPayload,
  type MemberQueryInput,
  type UpdateMemberInput,
} from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import { nextGymCode } from '../../utils/counters.js';
import { buildCsv } from '../../utils/csv.js';
import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { buildPaginationMeta } from '../../utils/response.js';
import { recordAuditLog } from '../audit/audit.service.js';
import {
  formatMembershipView,
  reconcileGymMembershipStatuses,
} from '../memberships/memberships.domain.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildMemberWhere(gymId: string, query: MemberQueryInput): Prisma.MemberWhereInput {
  const archivedFilter: Prisma.MemberWhereInput =
    query.status === 'ARCHIVED'
      ? { isArchived: true }
      : query.includeArchived
        ? {}
        : { isArchived: false };

  let statusFilter: Prisma.MemberWhereInput = {};
  if (query.status === 'ACTIVE') {
    statusFilter = {
      memberships: { some: { status: 'ACTIVE', cancelledAt: null } },
    };
  } else if (query.status === 'EXPIRING_SOON') {
    statusFilter = {
      AND: [
        { memberships: { some: { status: 'EXPIRING_SOON', cancelledAt: null } } },
        { memberships: { none: { status: { in: ['ACTIVE', 'UPCOMING'] }, cancelledAt: null } } },
      ],
    };
  } else if (query.status === 'EXPIRED') {
    statusFilter = {
      AND: [
        { memberships: { some: { status: 'EXPIRED', cancelledAt: null } } },
        {
          memberships: {
            none: { status: { in: ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'] }, cancelledAt: null },
          },
        },
      ],
    };
  } else if (query.status === 'UPCOMING') {
    statusFilter = {
      memberships: { some: { status: 'UPCOMING', cancelledAt: null } },
    };
  } else if (query.status === 'NO_PLAN') {
    statusFilter = {
      memberships: { none: { cancelledAt: null } },
    };
  }

  const paymentFilter: Prisma.MemberWhereInput =
    query.paymentStatus !== 'ALL'
      ? {
          memberships: {
            some: {
              cancelledAt: null,
              paymentStatus: query.paymentStatus,
            },
          },
        }
      : {};

  const search = query.search?.trim();
  const searchFilter: Prisma.MemberWhereInput = search
    ? {
        OR: [
          { fullName: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
          { memberCode: { contains: search, mode: 'insensitive' } },
          ...(UUID_RE.test(search) ? [{ id: search }] : []),
        ],
      }
    : {};

  return {
    gymId,
    ...archivedFilter,
    ...statusFilter,
    ...paymentFilter,
    ...searchFilter,
  };
}

function pickCurrentMembership<
  T extends { cancelledAt: Date | null; startDate: Date; expiryDate: Date; createdAt: Date },
>(memberships: T[]): T | null {
  if (memberships.length === 0) return null;
  const nonCancelled = memberships.filter((m) => !m.cancelledAt);
  if (nonCancelled.length > 0) {
    return nonCancelled[0]!;
  }
  return memberships[0]!;
}

export async function listMembers(
  gymId: string,
  timezone: string,
  expiryThresholdDays: number,
  query: MemberQueryInput,
) {
  const { todayIso } = await reconcileGymMembershipStatuses(gymId, timezone, expiryThresholdDays);
  const where = buildMemberWhere(gymId, query);
  const skip = (query.page - 1) * query.pageSize;

  const [total, members] = await Promise.all([
    prisma.member.count({ where }),
    prisma.member.findMany({
      where,
      include: {
        memberships: {
          orderBy: [{ expiryDate: 'desc' }, { createdAt: 'desc' }],
          take: 5,
        },
      },
      orderBy: { [query.sortBy]: query.sortOrder },
      skip,
      take: query.pageSize,
    }),
  ]);

  const items = members.map((member) => {
    const currentRaw = pickCurrentMembership(member.memberships);
    const currentMembership = currentRaw
      ? formatMembershipView(currentRaw, todayIso, expiryThresholdDays)
      : null;

    const totalOutstanding = member.memberships
      .filter((m) => !m.cancelledAt)
      .reduce((acc, m) => {
        const due = Math.max(
          0,
          roundMoney(toNumberMoney(m.finalAmount) - toNumberMoney(m.paidAmount)),
        );
        return roundMoney(acc + due);
      }, 0);

    return {
      id: member.id,
      memberCode: member.memberCode,
      fullName: member.fullName,
      phone: member.phone,
      email: member.email,
      gender: member.gender,
      joiningDate: dateToIsoCalendar(member.joiningDate),
      profilePhotoUrl: member.profilePhotoUrl,
      whatsappOptIn: member.whatsappOptIn,
      whatsappOptedOut: member.whatsappOptedOut,
      isArchived: member.isArchived,
      createdAt: member.createdAt,
      currentMembership,
      outstandingBalance: totalOutstanding,
    };
  });

  return {
    items,
    meta: buildPaginationMeta(query.page, query.pageSize, total),
  };
}

export async function exportMembersCsv(
  gymId: string,
  timezone: string,
  expiryThresholdDays: number,
  query: MemberQueryInput,
): Promise<string> {
  const { todayIso } = await reconcileGymMembershipStatuses(gymId, timezone, expiryThresholdDays);
  const where = buildMemberWhere(gymId, query);

  const members = await prisma.member.findMany({
    where,
    include: {
      memberships: {
        orderBy: [{ expiryDate: 'desc' }, { createdAt: 'desc' }],
        take: 3,
      },
    },
    orderBy: { [query.sortBy]: query.sortOrder },
    take: 5000,
  });

  const headers = [
    'Member ID',
    'Full Name',
    'Phone',
    'Email',
    'Gender',
    'Joining Date',
    'Current Plan',
    'Membership Status',
    'Expiry Date',
    'Payment Status',
    'Outstanding Balance (INR)',
    'WhatsApp Opt-In',
    'Archived',
  ];

  const rows = members.map((m) => {
    const currentRaw = pickCurrentMembership(m.memberships);
    const current = currentRaw
      ? formatMembershipView(currentRaw, todayIso, expiryThresholdDays)
      : null;

    return [
      m.memberCode,
      m.fullName,
      formatPhoneDisplay(m.phone),
      m.email ?? '',
      m.gender ?? '',
      formatDateIN(m.joiningDate),
      current ? current.planNameSnapshot : 'No Plan',
      current ? current.status : 'NO_PLAN',
      current ? formatDateIN(current.expiryDate) : '',
      current ? current.paymentStatus : '',
      current ? current.outstandingBalance : 0,
      m.whatsappOptIn && !m.whatsappOptedOut ? 'Yes' : 'No',
      m.isArchived ? 'Yes' : 'No',
    ];
  });

  return buildCsv(headers, rows);
}

export async function createMember(
  gymId: string,
  actorUserId: string,
  input: CreateMemberPayload,
) {
  const normalizedPhone = normalizeIndianPhone(input.phone);

  const existingPhone = await prisma.member.findFirst({
    where: { gymId, phone: normalizedPhone, isArchived: false },
    select: { id: true, fullName: true, memberCode: true },
  });
  if (existingPhone) {
    throw new ConflictError(
      `An active member (${existingPhone.memberCode} - ${existingPhone.fullName}) already uses this phone number`,
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const memberCode = await nextGymCode(tx, gymId, 'MEMBER_CODE', 'MEM', 4);

    const member = await tx.member.create({
      data: {
        gymId,
        memberCode,
        fullName: input.fullName.trim(),
        phone: normalizedPhone,
        email: input.email ?? null,
        gender: input.gender ?? null,
        dateOfBirth: input.dateOfBirth ? toUtcMidnightDate(input.dateOfBirth) : null,
        address: input.address ?? null,
        emergencyContactName: input.emergencyContactName ?? null,
        emergencyContactPhone: input.emergencyContactPhone
          ? normalizeIndianPhone(input.emergencyContactPhone)
          : null,
        joiningDate: toUtcMidnightDate(input.joiningDate),
        profilePhotoUrl: input.profilePhotoUrl ?? null,
        notes: input.notes ?? null,
        whatsappOptIn: input.whatsappOptIn ?? true,
      },
    });

    await recordAuditLog({
      gymId,
      actorUserId,
      action: 'MEMBER_CREATED',
      entityType: 'Member',
      entityId: member.id,
      metadata: {
        memberCode: member.memberCode,
        fullName: member.fullName,
        phone: member.phone,
      },
      tx,
    });

    return member;
  });

  return {
    ...created,
    joiningDate: dateToIsoCalendar(created.joiningDate),
    dateOfBirth: created.dateOfBirth ? dateToIsoCalendar(created.dateOfBirth) : null,
    currentMembership: null,
    outstandingBalance: 0,
  };
}

export async function getMemberProfile(
  gymId: string,
  memberId: string,
  timezone: string,
  expiryThresholdDays: number,
) {
  const { todayIso } = await reconcileGymMembershipStatuses(gymId, timezone, expiryThresholdDays);

  const member = await prisma.member.findFirst({
    where: { id: memberId, gymId },
    include: {
      memberships: {
        include: { plan: { select: { id: true, name: true } } },
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      },
      payments: {
        include: {
          membership: { select: { id: true, planNameSnapshot: true } },
          recordedBy: { select: { id: true, fullName: true } },
        },
        orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
      },
      whatsappMessageLogs: {
        orderBy: { createdAt: 'desc' },
        take: 25,
      },
    },
  });

  if (!member) {
    throw new NotFoundError('Member not found');
  }

  const membershipHistory = member.memberships.map((m) =>
    formatMembershipView(m, todayIso, expiryThresholdDays),
  );

  const currentRaw = pickCurrentMembership(member.memberships);
  const currentMembership = currentRaw
    ? formatMembershipView(currentRaw, todayIso, expiryThresholdDays)
    : null;

  const renewalHistory = membershipHistory.filter(
    (m) => m.actionType === 'RENEWAL' || m.actionType === 'EXTENSION' || m.actionType === 'UPGRADE',
  );

  const outstandingBalance = membershipHistory
    .filter((m) => !m.cancelledAt)
    .reduce((acc, m) => roundMoney(acc + m.outstandingBalance), 0);

  const paymentHistory = member.payments.map((p) => ({
    id: p.id,
    receiptNumber: p.receiptNumber,
    membershipId: p.membershipId,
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
  }));

  const auditEvents = await prisma.auditLog.findMany({
    where: {
      gymId,
      OR: [
        { entityType: 'Member', entityId: member.id },
        {
          entityType: 'Membership',
          entityId: { in: member.memberships.map((m) => m.id) },
        },
      ],
    },
    include: { actorUser: { select: { fullName: true } } },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });

  const activityTimeline = [
    ...membershipHistory.map((m) => ({
      id: `ms-${m.id}`,
      kind: 'MEMBERSHIP' as const,
      title: `${m.actionType}: ${m.planNameSnapshot}`,
      description: `${formatDateIN(m.startDate)} → ${formatDateIN(m.expiryDate)} (${m.status.replaceAll('_', ' ')})`,
      timestamp: m.createdAt,
    })),
    ...paymentHistory.map((p) => ({
      id: `pay-${p.id}`,
      kind: 'PAYMENT' as const,
      title: `${p.type === 'REFUND' ? 'Refund' : 'Payment'} ${p.receiptNumber}`,
      description: `${p.paymentMethod} • ₹${p.amount.toLocaleString('en-IN')} (${p.status})`,
      timestamp: p.paymentDate,
    })),
    ...member.whatsappMessageLogs.map((w) => ({
      id: `wa-${w.id}`,
      kind: 'WHATSAPP' as const,
      title: `WhatsApp ${w.messageType.replaceAll('_', ' ')}`,
      description: `Status: ${w.status}`,
      timestamp: w.sentAt ?? w.createdAt,
    })),
    ...auditEvents
      .filter((a) => a.entityType === 'Member')
      .map((a) => ({
        id: `aud-${a.id}`,
        kind: 'AUDIT' as const,
        title: a.action.replaceAll('_', ' '),
        description: a.actorUser ? `By ${a.actorUser.fullName}` : 'System action',
        timestamp: a.createdAt,
      })),
  ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  return {
    member: {
      id: member.id,
      memberCode: member.memberCode,
      fullName: member.fullName,
      phone: member.phone,
      email: member.email,
      gender: member.gender,
      dateOfBirth: member.dateOfBirth ? dateToIsoCalendar(member.dateOfBirth) : null,
      address: member.address,
      emergencyContactName: member.emergencyContactName,
      emergencyContactPhone: member.emergencyContactPhone,
      joiningDate: dateToIsoCalendar(member.joiningDate),
      profilePhotoUrl: member.profilePhotoUrl,
      notes: member.notes,
      whatsappOptIn: member.whatsappOptIn,
      whatsappOptedOut: member.whatsappOptedOut,
      whatsappOptedOutAt: member.whatsappOptedOutAt,
      isArchived: member.isArchived,
      archivedAt: member.archivedAt,
      createdAt: member.createdAt,
    },
    currentMembership,
    outstandingBalance,
    membershipHistory,
    renewalHistory,
    paymentHistory,
    whatsappLogs: member.whatsappMessageLogs,
    activityTimeline,
  };
}

export async function updateMember(
  gymId: string,
  memberId: string,
  actorUserId: string,
  input: UpdateMemberInput,
) {
  const existing = await prisma.member.findFirst({
    where: { id: memberId, gymId },
  });
  if (!existing) {
    throw new NotFoundError('Member not found');
  }

  let normalizedPhone: string | undefined;
  if (input.phone !== undefined) {
    normalizedPhone = normalizeIndianPhone(input.phone);
    const conflict = await prisma.member.findFirst({
      where: {
        gymId,
        id: { not: memberId },
        phone: normalizedPhone,
        isArchived: false,
      },
      select: { id: true, memberCode: true },
    });
    if (conflict) {
      throw new ConflictError(
        `Another active member (${conflict.memberCode}) already uses this phone number`,
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const optOutFields: Prisma.MemberUpdateInput = {};
    if (input.whatsappOptedOut !== undefined) {
      optOutFields.whatsappOptedOut = input.whatsappOptedOut;
      optOutFields.whatsappOptedOutAt = input.whatsappOptedOut ? new Date() : null;
      if (input.whatsappOptedOut) {
        optOutFields.whatsappOptIn = false;
      }
    }
    if (input.whatsappOptIn !== undefined) {
      optOutFields.whatsappOptIn = input.whatsappOptIn;
      if (input.whatsappOptIn && input.whatsappOptedOut === undefined) {
        optOutFields.whatsappOptedOut = false;
        optOutFields.whatsappOptedOutAt = null;
      }
    }

    const row = await tx.member.update({
      where: { id: existing.id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
        ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.gender !== undefined ? { gender: input.gender || null } : {}),
        ...(input.dateOfBirth !== undefined
          ? { dateOfBirth: input.dateOfBirth ? toUtcMidnightDate(input.dateOfBirth) : null }
          : {}),
        ...(input.address !== undefined ? { address: input.address || null } : {}),
        ...(input.emergencyContactName !== undefined
          ? { emergencyContactName: input.emergencyContactName || null }
          : {}),
        ...(input.emergencyContactPhone !== undefined
          ? {
              emergencyContactPhone: input.emergencyContactPhone
                ? normalizeIndianPhone(input.emergencyContactPhone)
                : null,
            }
          : {}),
        ...(input.joiningDate !== undefined
          ? { joiningDate: toUtcMidnightDate(input.joiningDate) }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
        ...optOutFields,
      },
    });

    await recordAuditLog({
      gymId,
      actorUserId,
      action: 'MEMBER_UPDATED',
      entityType: 'Member',
      entityId: row.id,
      metadata: { fullName: row.fullName },
      tx,
    });

    return row;
  });

  return {
    ...updated,
    joiningDate: dateToIsoCalendar(updated.joiningDate),
    dateOfBirth: updated.dateOfBirth ? dateToIsoCalendar(updated.dateOfBirth) : null,
  };
}

export async function setMemberPhoto(
  gymId: string,
  memberId: string,
  actorUserId: string,
  photoUrl: string,
  uploadsRoot: string,
) {
  const existing = await prisma.member.findFirst({
    where: { id: memberId, gymId },
    select: { id: true, profilePhotoUrl: true },
  });
  if (!existing) {
    throw new NotFoundError('Member not found');
  }

  const updated = await prisma.member.update({
    where: { id: existing.id },
    data: { profilePhotoUrl: photoUrl },
  });

  if (existing.profilePhotoUrl?.startsWith('/uploads/members/')) {
    const oldFilename = path.basename(existing.profilePhotoUrl);
    await fs.unlink(path.join(uploadsRoot, 'members', oldFilename)).catch(() => undefined);
  }

  await recordAuditLog({
    gymId,
    actorUserId,
    action: 'MEMBER_PHOTO_UPDATED',
    entityType: 'Member',
    entityId: existing.id,
  });

  return updated;
}

export async function archiveMember(
  gymId: string,
  memberId: string,
  actorUserId: string,
  archive: boolean,
) {
  const existing = await prisma.member.findFirst({
    where: { id: memberId, gymId },
  });
  if (!existing) {
    throw new NotFoundError('Member not found');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.member.update({
      where: { id: existing.id },
      data: {
        isArchived: archive,
        archivedAt: archive ? new Date() : null,
      },
    });

    await recordAuditLog({
      gymId,
      actorUserId,
      action: archive ? 'MEMBER_ARCHIVED' : 'MEMBER_RESTORED',
      entityType: 'Member',
      entityId: row.id,
      metadata: { memberCode: row.memberCode, fullName: row.fullName },
      tx,
    });

    return row;
  });

  return updated;
}
