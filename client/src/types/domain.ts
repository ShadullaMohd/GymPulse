import type {
  DurationUnit,
  Gender,
  MembershipActionType,
  MembershipPaymentStatus,
  MembershipStatus,
  PaymentMethod,
  PaymentRecordStatus,
  PaymentType,
  PlanStatus,
} from '@fitledger/shared';

export interface PlanDto {
  id: string;
  name: string;
  durationValue: number;
  durationUnit: DurationUnit;
  durationLabel: string;
  durationDaysApprox: number;
  price: number;
  description: string | null;
  status: PlanStatus;
  activeMembershipsCount?: number;
}

export interface MembershipDto {
  id: string;
  memberId: string;
  planId: string;
  planNameSnapshot: string;
  durationLabelSnapshot: string;
  startDate: string;
  expiryDate: string;
  status: MembershipStatus;
  daysRemaining: number;
  totalAmount: number;
  discountAmount: number;
  finalAmount: number;
  paidAmount: number;
  outstandingBalance: number;
  paymentStatus: MembershipPaymentStatus;
  actionType: MembershipActionType;
  previousMembershipId: string | null;
  notes: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  member?: {
    id: string;
    memberCode: string;
    fullName: string;
    phone: string;
    whatsappOptIn: boolean;
    whatsappOptedOut: boolean;
  };
  plan?: {
    id: string;
    name: string;
    durationValue: number;
    durationUnit: DurationUnit;
  };
}

export interface MemberListItemDto {
  id: string;
  memberCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  gender: Gender | null;
  joiningDate: string;
  profilePhotoUrl: string | null;
  whatsappOptIn: boolean;
  whatsappOptedOut: boolean;
  isArchived: boolean;
  createdAt: string;
  currentMembership: MembershipDto | null;
  outstandingBalance: number;
}

export interface PaymentDto {
  id: string;
  receiptNumber: string;
  membershipId: string;
  memberId?: string;
  planName?: string;
  type: PaymentType;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  transactionReference: string | null;
  status: PaymentRecordStatus;
  notes: string | null;
  recordedByName?: string;
  createdAt: string;
  member?: {
    id: string;
    memberCode: string;
    fullName: string;
    phone: string;
  };
  membership?: {
    id: string;
    planNameSnapshot: string;
    finalAmount: number;
    paidAmount: number;
    paymentStatus: MembershipPaymentStatus;
  };
}

export interface MemberProfileDto {
  member: MemberListItemDto & {
    dateOfBirth: string | null;
    address: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    notes: string | null;
    whatsappOptedOutAt: string | null;
    archivedAt: string | null;
  };
  currentMembership: MembershipDto | null;
  outstandingBalance: number;
  membershipHistory: MembershipDto[];
  renewalHistory: MembershipDto[];
  paymentHistory: PaymentDto[];
  whatsappLogs: Array<{
    id: string;
    messageType: string;
    status: string;
    errorMessage: string | null;
    sentAt: string | null;
    createdAt: string;
  }>;
  activityTimeline: Array<{
    id: string;
    kind: 'MEMBERSHIP' | 'PAYMENT' | 'WHATSAPP' | 'AUDIT';
    title: string;
    description: string;
    timestamp: string;
  }>;
}
