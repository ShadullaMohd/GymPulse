import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import {
  addDaysToCalendar,
  approxDaysFromDuration,
  calculatePlanExpiryDate,
  computeMembershipStatus,
  getTodayInTimezone,
  toUtcMidnightDate,
} from '@fitledger/shared';
import argon2 from 'argon2';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const prisma = new PrismaClient();

async function main() {
  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL || 'admin@fitledger.in';
  const superAdminPhone = process.env.SUPER_ADMIN_PHONE || '+919000000000';
  const superAdminPassword = process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@2026';

  const existingAdmin = await prisma.user.findFirst({
    where: { OR: [{ email: superAdminEmail }, { platformRole: 'SUPER_ADMIN' }] },
  });
  if (!existingAdmin) {
    const adminHash = await argon2.hash(superAdminPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    await prisma.user.create({
      data: {
        fullName: process.env.SUPER_ADMIN_NAME || 'GymPulse Super Admin',
        email: superAdminEmail.toLowerCase(),
        phone: superAdminPhone,
        passwordHash: adminHash,
        platformRole: 'SUPER_ADMIN',
      },
    });
    console.log(`Seeded Super Admin (${superAdminEmail} / ${superAdminPhone})`);
  }

  if (process.env.SEED_DEMO_DATA !== 'true') {
    console.log('Skipping demo gym seed data (set SEED_DEMO_DATA=true to include sample gym data).');
    return;
  }

  const demoEmail = 'arjun@ironcorefit.in';
  const existing = await prisma.user.findUnique({ where: { email: demoEmail } });
  if (existing) {
    console.log('Seed data already exists for', demoEmail);
    return;
  }

  const passwordHash = await argon2.hash('FitLedger@2026', {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const todayIso = getTodayInTimezone('Asia/Kolkata');

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        fullName: 'Arjun Mehta',
        email: demoEmail,
        phone: '+919845011223',
        passwordHash,
      },
    });

    const gym = await tx.gym.create({
      data: {
        name: 'IronCore Fitness Studio',
        slug: 'ironcore-fitness-indiranagar',
        tagline: 'Strength, Conditioning & Functional Training',
        phone: '+918041234567',
        email: 'desk@ironcorefit.in',
        addressLine1: '42, 100 Feet Road, HAL 2nd Stage',
        addressLine2: 'Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'IN',
        gstNumber: '29AABCI4512K1Z9',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        expiryThresholdDays: 7,
        subscriptionTier: 'PRO',
        subscriptionStatus: 'ACTIVE',
      },
    });

    await tx.gymUser.create({
      data: {
        gymId: gym.id,
        userId: user.id,
        role: 'OWNER',
        isDefault: true,
      },
    });

    await tx.notificationPreference.create({
      data: {
        gymId: gym.id,
        userId: user.id,
      },
    });

    await tx.whatsAppIntegration.create({
      data: {
        gymId: gym.id,
        isEnabled: false,
        reminderDaysBefore: [2],
        reminderSendHour: 9,
      },
    });

    const plans = await Promise.all([
      tx.membershipPlan.create({
        data: {
          gymId: gym.id,
          name: 'Monthly',
          durationValue: 1,
          durationUnit: 'MONTHS',
          durationDaysApprox: approxDaysFromDuration(1, 'MONTHS'),
          price: 2000,
          description: 'Full access to gym floor and group cardio sessions',
          status: 'ACTIVE',
        },
      }),
      tx.membershipPlan.create({
        data: {
          gymId: gym.id,
          name: 'Quarterly',
          durationValue: 3,
          durationUnit: 'MONTHS',
          durationDaysApprox: approxDaysFromDuration(3, 'MONTHS'),
          price: 5400,
          description: '3-month plan with complimentary body composition scan',
          status: 'ACTIVE',
        },
      }),
      tx.membershipPlan.create({
        data: {
          gymId: gym.id,
          name: 'Half-Yearly',
          durationValue: 6,
          durationUnit: 'MONTHS',
          durationDaysApprox: approxDaysFromDuration(6, 'MONTHS'),
          price: 9600,
          description: '6-month transformation membership',
          status: 'ACTIVE',
        },
      }),
      tx.membershipPlan.create({
        data: {
          gymId: gym.id,
          name: 'Annual',
          durationValue: 1,
          durationUnit: 'YEARS',
          durationDaysApprox: approxDaysFromDuration(1, 'YEARS'),
          price: 16800,
          description: 'Annual all-access plan + locker priority',
          status: 'ACTIVE',
        },
      }),
    ]);

    const [monthly, quarterly, halfYearly, annual] = plans;

    const sampleMembers = [
      {
        code: 'MEM-0001',
        fullName: 'Rohan Sharma',
        phone: '+919880123401',
        email: 'rohan.sharma@example.in',
        gender: 'MALE' as const,
        joiningOffset: -45,
        plan: quarterly,
        startOffset: -20,
        discount: 400,
        paid: 5000,
        method: 'UPI' as const,
        ref: 'UPI409812345611',
      },
      {
        code: 'MEM-0002',
        fullName: 'Priya Nair',
        phone: '+919880123402',
        email: 'priya.nair@example.in',
        gender: 'FEMALE' as const,
        joiningOffset: -28,
        plan: monthly,
        startOffset: -28,
        discount: 0,
        paid: 2000,
        method: 'UPI' as const,
        ref: 'UPI409812345882',
      },
      {
        code: 'MEM-0003',
        fullName: 'Vikramaditya Rao',
        phone: '+919880123403',
        email: 'vikram.rao@example.in',
        gender: 'MALE' as const,
        joiningOffset: -90,
        plan: halfYearly,
        startOffset: -15,
        discount: 600,
        paid: 5000,
        method: 'CARD' as const,
        ref: 'HDFC-POS-8821',
      },
      {
        code: 'MEM-0004',
        fullName: 'Ananya Deshmukh',
        phone: '+919880123404',
        email: 'ananya.d@example.in',
        gender: 'FEMALE' as const,
        joiningOffset: -40,
        plan: monthly,
        startOffset: -36,
        discount: 0,
        paid: 2000,
        method: 'CASH' as const,
        ref: null,
      },
      {
        code: 'MEM-0005',
        fullName: 'Karthik Subramanian',
        phone: '+919880123405',
        email: 'karthik.s@example.in',
        gender: 'MALE' as const,
        joiningOffset: -10,
        plan: annual,
        startOffset: -5,
        discount: 1800,
        paid: 10000,
        method: 'BANK_TRANSFER' as const,
        ref: 'NEFT-ICICI-7731',
      },
      {
        code: 'MEM-0006',
        fullName: 'Sneha Kulkarni',
        phone: '+919880123406',
        email: 'sneha.k@example.in',
        gender: 'FEMALE' as const,
        joiningOffset: -27,
        plan: monthly,
        startOffset: -26,
        discount: 0,
        paid: 2000,
        method: 'UPI' as const,
        ref: 'UPI409812349912',
      },
    ];

    let receiptCounter = 0;

    for (const item of sampleMembers) {
      const joiningIso = addDaysToCalendar(todayIso, item.joiningOffset);
      const startIso = addDaysToCalendar(todayIso, item.startOffset);
      const expiryIso = calculatePlanExpiryDate(
        startIso,
        item.plan.durationValue,
        item.plan.durationUnit,
      );
      const totalAmount = Number(item.plan.price);
      const finalAmount = totalAmount - item.discount;
      const paymentStatus =
        item.paid === 0 ? 'UNPAID' : item.paid < finalAmount ? 'PARTIAL' : 'PAID';

      const status = computeMembershipStatus({
        startDate: startIso,
        expiryDate: expiryIso,
        cancelledAt: null,
        todayIso,
        expiryThresholdDays: 7,
      });

      const member = await tx.member.create({
        data: {
          gymId: gym.id,
          memberCode: item.code,
          fullName: item.fullName,
          phone: item.phone,
          email: item.email,
          gender: item.gender,
          joiningDate: toUtcMidnightDate(joiningIso),
          whatsappOptIn: true,
        },
      });

      const membership = await tx.membership.create({
        data: {
          gymId: gym.id,
          memberId: member.id,
          planId: item.plan.id,
          planNameSnapshot: item.plan.name,
          durationLabelSnapshot: `${item.plan.durationValue} ${item.plan.durationUnit.toLowerCase()}`,
          startDate: toUtcMidnightDate(startIso),
          expiryDate: toUtcMidnightDate(expiryIso),
          totalAmount,
          discountAmount: item.discount,
          finalAmount,
          paidAmount: item.paid,
          paymentStatus,
          status,
          actionType: 'INITIAL',
          createdByUserId: user.id,
        },
      });

      if (item.paid > 0) {
        receiptCounter += 1;
        await tx.payment.create({
          data: {
            gymId: gym.id,
            memberId: member.id,
            membershipId: membership.id,
            receiptNumber: `RCP-${String(receiptCounter).padStart(4, '0')}`,
            type: 'PAYMENT',
            amount: item.paid,
            paymentDate: toUtcMidnightDate(startIso),
            paymentMethod: item.method,
            transactionReference: item.ref,
            status: 'COMPLETED',
            recordedByUserId: user.id,
          },
        });
      }
    }

    await tx.gymCounter.createMany({
      data: [
        {
          gymId: gym.id,
          counterType: 'MEMBER_CODE',
          prefix: 'MEM',
          currentValue: sampleMembers.length,
        },
        {
          gymId: gym.id,
          counterType: 'RECEIPT_NUMBER',
          prefix: 'RCP',
          currentValue: receiptCounter,
        },
      ],
    });

    await tx.auditLog.create({
      data: {
        gymId: gym.id,
        actorUserId: user.id,
        actorType: 'SYSTEM_JOB',
        action: 'WORKSPACE_SEEDED',
        entityType: 'Gym',
        entityId: gym.id,
        metadata: { membersSeeded: sampleMembers.length },
      },
    });
  });

  console.log('GymPulse seed completed for IronCore Fitness Studio (arjun@ironcorefit.in / FitLedger@2026)');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
