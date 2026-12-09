import type { Response } from 'express';
import type { ApiSuccessResponse, PaginationMeta } from '@fitledger/shared';

export function sendSuccess<T>(
  res: Response,
  data: T,
  options?: {
    statusCode?: number;
    meta?: PaginationMeta;
    message?: string;
  },
): Response {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    ...(options?.meta ? { meta: options.meta } : {}),
    ...(options?.message ? { message: options.message } : {}),
  };
  return res.status(options?.statusCode ?? 200).json(payload);
}

export function buildPaginationMeta(page: number, pageSize: number, total: number): PaginationMeta {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
