import { z } from 'zod';
import { optionalPhoneSchema, timezoneSchema } from './common.js';

export const passwordPolicySchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must include at least one letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(255),
  phone: optionalPhoneSchema,
  password: passwordPolicySchema,
  gymName: z.string().trim().min(2, 'Gym name is required').max(150),
  gymPhone: optionalPhoneSchema,
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  timezone: timezoneSchema.optional(),
});

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Enter your authorized email or phone number')
    .max(255),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
});

export const verifyResetOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit OTP sent to your email'),
});

export const resetPasswordSchema = z.object({
  verificationToken: z
    .string()
    .trim()
    .min(20, 'Verified OTP session expired. Please verify OTP again.'),
  newPassword: passwordPolicySchema,
});

export const resetPasswordFormSchema = z
  .object({
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordPolicySchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type VerifyResetOtpInput = z.infer<typeof verifyResetOtpSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ResetPasswordFormInput = z.infer<typeof resetPasswordFormSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
