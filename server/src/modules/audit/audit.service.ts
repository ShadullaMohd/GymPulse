import type { AuditActorType, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

export interface RecordAuditParams {
  gymId?: string | null;
  actorUserId?: string | null;
  actorType?: AuditActorType;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
  tx?: Prisma.TransactionClient;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'newPassword',
  'currentPassword',
  'accessToken',
  'accessTokenEncrypted',
  'refreshToken',
  'token',
]);

function sanitizeMetadata(input?: Record<string, unknown>): Prisma.InputJsonValue | undefined {
  if (!input) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(key)) {
      clean[key] = '[REDACTED]';
    } else if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean as Prisma.InputJsonValue;
}

export async function recordAuditLog(params: RecordAuditParams): Promise<void> {
  const client = params.tx ?? prisma;
  await client.auditLog.create({
    data: {
      gymId: params.gymId ?? null,
      actorUserId: params.actorUserId ?? null,
      actorType: params.actorType ?? 'USER',
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      metadata: sanitizeMetadata(params.metadata),
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ?? null,
    },
  });
}
