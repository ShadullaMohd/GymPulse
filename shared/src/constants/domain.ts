export const USER_ROLES = ['OWNER', 'MANAGER', 'STAFF'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PLATFORM_ROLES = ['SUPER_ADMIN', 'USER'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const GYM_FEATURE_KEYS = [
  'members',
  'expiries',
  'plans',
  'payments',
  'reports',
  'whatsapp',
  'auditLogs',
  'dataExport',
] as const;
export type GymFeatureKey = (typeof GYM_FEATURE_KEYS)[number];

export type GymFeatureFlags = Record<GymFeatureKey, boolean>;

export const DEFAULT_GYM_FEATURES: GymFeatureFlags = {
  members: true,
  expiries: true,
  plans: true,
  payments: true,
  reports: true,
  whatsapp: true,
  auditLogs: true,
  dataExport: true,
};

export const GYM_FEATURE_LABELS: Record<GymFeatureKey, { label: string; description: string }> = {
  members: {
    label: 'Member Management',
    description: 'Member directory, profiles, photo uploads, and archiving',
  },
  expiries: {
    label: 'Expiry Tracking',
    description: 'Membership assignment, renewals, extensions, and expiry tabs',
  },
  plans: {
    label: 'Membership Plans',
    description: 'Create and manage gym subscription plans and pricing',
  },
  payments: {
    label: 'Payments & Receipts',
    description: 'Payment ledger, partial dues, refunds, and PDF receipts',
  },
  reports: {
    label: 'Daily & Period Reports',
    description: 'Daily/Weekly/Monthly analytics with CSV & PDF exports',
  },
  whatsapp: {
    label: 'WhatsApp Automation',
    description: 'Meta Cloud API reminders, scheduled alerts, and delivery logs',
  },
  auditLogs: {
    label: 'Audit Logs',
    description: 'Immutable operational and security audit log viewer',
  },
  dataExport: {
    label: 'Data Export',
    description: 'CSV member exports and full JSON gym backup downloads',
  },
};

export function normalizeGymFeatures(raw: unknown): GymFeatureFlags {
  const result: GymFeatureFlags = { ...DEFAULT_GYM_FEATURES };
  if (raw && typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    for (const key of GYM_FEATURE_KEYS) {
      if (typeof record[key] === 'boolean') {
        result[key] = record[key];
      }
    }
  }
  return result;
}

export const GENDER_OPTIONS = ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY'] as const;
export type Gender = (typeof GENDER_OPTIONS)[number];

export const PLAN_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const DURATION_UNITS = ['DAYS', 'MONTHS', 'YEARS'] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

export const MEMBERSHIP_STATUSES = [
  'UPCOMING',
  'ACTIVE',
  'EXPIRING_SOON',
  'EXPIRED',
  'CANCELLED',
] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const MEMBERSHIP_ACTION_TYPES = [
  'INITIAL',
  'RENEWAL',
  'EXTENSION',
  'UPGRADE',
] as const;
export type MembershipActionType = (typeof MEMBERSHIP_ACTION_TYPES)[number];

export const MEMBERSHIP_PAYMENT_STATUSES = [
  'UNPAID',
  'PARTIAL',
  'PAID',
  'REFUNDED',
] as const;
export type MembershipPaymentStatus = (typeof MEMBERSHIP_PAYMENT_STATUSES)[number];

export const PAYMENT_TYPES = ['PAYMENT', 'REFUND'] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const PAYMENT_METHODS = [
  'CASH',
  'UPI',
  'BANK_TRANSFER',
  'CARD',
  'OTHER',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_RECORD_STATUSES = ['COMPLETED', 'PENDING', 'FAILED'] as const;
export type PaymentRecordStatus = (typeof PAYMENT_RECORD_STATUSES)[number];

export const WHATSAPP_PROVIDERS = ['META_CLOUD_API'] as const;
export type WhatsAppProviderType = (typeof WHATSAPP_PROVIDERS)[number];

export const WHATSAPP_MESSAGE_TYPES = [
  'EXPIRY_REMINDER',
  'MANUAL_REMINDER',
  'DAILY_OWNER_REPORT',
] as const;
export type WhatsAppMessageType = (typeof WHATSAPP_MESSAGE_TYPES)[number];

export const WHATSAPP_DELIVERY_STATUSES = [
  'QUEUED',
  'SENT',
  'DELIVERED',
  'READ',
  'FAILED',
  'SKIPPED',
] as const;
export type WhatsAppDeliveryStatus = (typeof WHATSAPP_DELIVERY_STATUSES)[number];

export const SUBSCRIPTION_TIERS = ['TRIAL', 'STARTER', 'PRO', 'ENTERPRISE'] as const;
export type SubscriptionTier = (typeof SUBSCRIPTION_TIERS)[number];

export const SUBSCRIPTION_STATUSES = ['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_CURRENCY = 'INR';
export const DEFAULT_EXPIRY_THRESHOLD_DAYS = 7;
export const DEFAULT_REMINDER_DAYS_BEFORE = 2;

export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'UTC',
] as const;

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;
