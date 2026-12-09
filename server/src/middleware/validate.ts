import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { z } from 'zod';

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    req.body = schema.parse(req.body);
    next();
  };
}

export function validateQuery<T extends ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.parse(req.query);
    res.locals.query = parsed;
    next();
  };
}

const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid identifier format'),
});

export function validateUuidParam(paramName = 'id') {
  const schema =
    paramName === 'id'
      ? uuidParamSchema
      : z.object({ [paramName]: z.string().uuid('Invalid identifier format') });

  return (req: Request, _res: Response, next: NextFunction): void => {
    schema.parse(req.params);
    next();
  };
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
