import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { optionalCalendarDateSchema, paginationQuerySchema } from '@fitledger/shared';
import { prisma } from '../../config/prisma.js';
import { buildPaginationMeta, sendSuccess } from '../../utils/response.js';
import { zonedRangeToUtc } from '../../utils/timezoneRange.js';

export const auditQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  entityType: z.string().trim().optional(),
  action: z.string().trim().optional(),
  fromDate: optionalCalendarDateSchema,
  toDate: optionalCalendarDateSchema,
});

export async function listAuditLogs(req: Request, res: Response) {
  const query = res.locals.query as z.infer<typeof auditQuerySchema>;
  const gymId = req.auth!.gymId;

  const dateFilter: Prisma.AuditLogWhereInput =
    query.fromDate || query.toDate
      ? (() => {
          const { startUtc, endExclusiveUtc } = zonedRangeToUtc(
            query.fromDate || '2000-01-01',
            query.toDate || '2099-12-31',
            req.auth!.timezone,
          );
          return { createdAt: { gte: startUtc, lt: endExclusiveUtc } };
        })()
      : {};

  const where: Prisma.AuditLogWhereInput = {
    gymId,
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.action ? { action: query.action } : {}),
    ...dateFilter,
    ...(query.search
      ? {
          OR: [
            { action: { contains: query.search, mode: 'insensitive' } },
            { entityType: { contains: query.search, mode: 'insensitive' } },
            { actorUser: { fullName: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, items] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: {
        actorUser: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
  ]);

  return sendSuccess(res, items, {
    meta: buildPaginationMeta(query.page, query.pageSize, total),
  });
}
