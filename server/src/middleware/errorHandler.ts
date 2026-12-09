import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import type { ApiErrorResponse } from '@fitledger/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(_req: Request, res: Response): Response {
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'API endpoint not found',
    },
  };
  return res.status(404).json(payload);
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): Response {
  if (err instanceof AppError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    };
    return res.status(err.statusCode).json(payload);
  }

  if (err instanceof ZodError) {
    const details = err.flatten().fieldErrors as Record<string, string[]>;
    const firstIssue = err.issues[0]?.message ?? 'Validation failed';
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: firstIssue,
        details,
      },
    };
    return res.status(400).json(payload);
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const payload: ApiErrorResponse = {
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'A record with this value already exists',
        },
      };
      return res.status(409).json(payload);
    }
    if (err.code === 'P2025') {
      const payload: ApiErrorResponse = {
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Requested record was not found',
        },
      };
      return res.status(404).json(payload);
    }
  }

  logger.error(
    {
      err,
      method: req.method,
      url: req.originalUrl,
      gymId: req.auth?.gymId,
      userId: req.auth?.userId,
    },
    'Unhandled server error',
  );

  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: env.isProd ? 'Something went wrong. Please try again.' : (err instanceof Error ? err.message : 'Internal server error'),
    },
  };
  return res.status(500).json(payload);
}
