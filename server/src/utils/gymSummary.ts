import { normalizeGymFeatures } from '@fitledger/shared';

export interface GymSummarySource {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  logoUrl: string | null;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string;
  gstNumber: string | null;
  timezone: string;
  currency: string;
  expiryThresholdDays: number;
  subscriptionTier: string;
  subscriptionStatus: string;
  subscriptionExpiresAt: Date | null;
  enabledFeatures: unknown;
  isActive: boolean;
}

export function formatGymSummary(gym: GymSummarySource) {
  return {
    id: gym.id,
    name: gym.name,
    slug: gym.slug,
    tagline: gym.tagline,
    logoUrl: gym.logoUrl,
    phone: gym.phone,
    email: gym.email,
    addressLine1: gym.addressLine1,
    addressLine2: gym.addressLine2,
    city: gym.city,
    state: gym.state,
    postalCode: gym.postalCode,
    country: gym.country,
    gstNumber: gym.gstNumber,
    timezone: gym.timezone,
    currency: gym.currency,
    expiryThresholdDays: gym.expiryThresholdDays,
    subscriptionTier: gym.subscriptionTier,
    subscriptionStatus: gym.subscriptionStatus,
    subscriptionExpiresAt: gym.subscriptionExpiresAt,
    enabledFeatures: normalizeGymFeatures(gym.enabledFeatures),
    isActive: gym.isActive,
  };
}
