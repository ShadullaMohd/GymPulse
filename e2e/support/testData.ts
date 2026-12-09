import { e2eEnv } from './env';

let seq = 0;

function nextId(): string {
  seq += 1;
  return `${Date.now().toString(36)}_${seq}`;
}

export function uniqueIndianPhone(): string {
  seq += 1;
  const suffix = String((Date.now() + seq * 17) % 10_000_000).padStart(7, '0');
  const prefix = ['98', '97', '99'][seq % 3];
  return `${prefix}1${suffix}`;
}

export interface ProvisionGymData {
  ownerFullName: string;
  ownerEmail: string;
  ownerPhone: string;
  initialPassword: string;
  gymName: string;
  city: string;
  disableWhatsapp?: boolean;
}

export function buildProvisionGymData(label = 'Studio'): ProvisionGymData {
  const token = nextId();
  return {
    ownerFullName: `Owner ${label} ${seq}`,
    ownerEmail: `owner_${token}@gympulse.test`,
    ownerPhone: uniqueIndianPhone(),
    initialPassword: e2eEnv.defaultOwnerPassword,
    gymName: `${label} Barbell ${token}`,
    city: 'Pune',
  };
}

export interface MemberFormData {
  fullName: string;
  phone: string;
  email?: string;
  gender?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  notes?: string;
}

export function buildMemberData(label = 'Member'): MemberFormData {
  const token = nextId();
  return {
    fullName: `${label} Verma ${seq}`,
    phone: uniqueIndianPhone(),
    email: `member_${token}@example.in`,
    address: '42 MG Road, Camp, Pune',
    emergencyContactName: 'Sunita Verma',
    emergencyContactPhone: uniqueIndianPhone(),
    notes: 'Morning strength & hypertrophy focus.',
  };
}

export interface PlanFormData {
  name: string;
  durationValue: string;
  durationUnit: 'DAYS' | 'MONTHS' | 'YEARS';
  price: string;
  description: string;
}

export function buildPlanData(label = 'Custom Plan'): PlanFormData {
  const token = nextId();
  return {
    name: `${label} ${token}`,
    durationValue: '45',
    durationUnit: 'DAYS',
    price: '2400',
    description: 'Includes guided strength coaching & nutrition audit',
  };
}

// Valid minimal 1x1 PNG binary buffer for photo/logo upload tests (no external asset files needed)
export const SAMPLE_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export const INVALID_BOUNDARY_INPUTS = {
  shortName: 'A',
  invalidPhone: '12345',
  invalidEmail: 'not-an-email',
  weakPassword: 'weak',
  negativePrice: '-100',
  zeroDuration: '0',
  specialCharsName: `Aarav O'Connor & Sons "Pro" — #1`,
} as const;
