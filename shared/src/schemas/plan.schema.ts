import { z } from 'zod';
import { DURATION_UNITS, PLAN_STATUSES } from '../constants/domain.js';
import { optionalTrimmedString } from './common.js';

export const createPlanSchema = z.object({
  name: z.string().trim().min(2, 'Plan name is required').max(100),
  durationValue: z
    .number({ invalid_type_error: 'Duration must be a number' })
    .int('Duration must be a whole number')
    .min(1, 'Duration must be at least 1')
    .max(3650),
  durationUnit: z.enum(DURATION_UNITS),
  price: z
    .number({ invalid_type_error: 'Price must be a number' })
    .min(0, 'Price cannot be negative')
    .max(10_000_000),
  description: optionalTrimmedString(500),
  status: z.enum(PLAN_STATUSES).optional(),
});

export const updatePlanSchema = createPlanSchema.partial();

export type CreatePlanInput = z.input<typeof createPlanSchema>;
export type UpdatePlanInput = z.input<typeof updatePlanSchema>;
