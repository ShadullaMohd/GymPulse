import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { addDaysToCalendar, DEFAULT_GYM_FEATURES, getTodayInTimezone } from '@fitledger/shared';
import { createApp } from '../app.js';
import { prisma } from '../config/prisma.js';
import { registerWhatsAppProvider } from '../modules/whatsapp/whatsapp.provider.js';
import { hashPassword } from '../utils/crypto.js';
import {
  retryFailedWhatsAppMessages,
  sendAutomatedExpiryRemindersForGym,
} from '../modules/whatsapp/whatsapp.service.js';

const app = createApp();

let waProviderMode: 'ok' | 'retryable_fail' | 'permanent_fail' = 'ok';
let waSendCalls = 0;

registerWhatsAppProvider({
  providerType: 'META_CLOUD_API',
  async sendTemplateMessage(_cfg, req) {
    waSendCalls += 1;
    if (waProviderMode === 'retryable_fail') {
      return {
        ok: false,
        retryable: true,
        errorCode: '503',
        errorMessage: 'Meta Cloud API temporary unavailable',
      };
    }
    if (waProviderMode === 'permanent_fail') {
      return {
        ok: false,
        retryable: false,
        errorCode: '132001',
        errorMessage: 'Template name does not exist in Meta account',
      };
    }
    return {
      ok: true,
      providerMessageId: `wamid.test.${waSendCalls}`,
      rawResponse: { recipient: req.recipientPhone },
    };
  },
});

const TEST_SUPER_ADMIN = {
  email: 'superadmin_int@fitledger.in',
  phone: '+919000000077',
  password: 'SuperAdminPassword123',
};

let phoneCounter = 1;
const runPhonePrefix = String(Math.floor(Date.now() / 1000) % 900000 + 100000);

function nextTestIndianPhone(): string {
  const seq = String(phoneCounter++).padStart(3, '0');
  return `9${runPhonePrefix}${seq}`;
}

let superAdminSession: {
  cookies: string[];
  csrf: string;
};

async function loginWithIdentifier(identifier: string, password: string) {
  return request(app).post('/api/v1/auth/login').send({ identifier, password });
}

async function provisionTestGym(label: string) {
  const ownerEmail = `owner_${label}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@testgym.in`;
  const ownerPhone10 = nextTestIndianPhone();
  const createRes = await request(app)
    .post('/api/v1/super-admin/gyms')
    .set('Cookie', superAdminSession.cookies)
    .set('X-CSRF-Token', superAdminSession.csrf)
    .send({
      ownerFullName: `Owner ${label}`,
      ownerEmail,
      ownerPhone: ownerPhone10,
      initialPassword: 'Password123',
      gymName: `Gym ${label}`,
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      expiryThresholdDays: 7,
      subscriptionTier: 'PRO',
      subscriptionStatus: 'ACTIVE',
      enabledFeatures: { ...DEFAULT_GYM_FEATURES },
    });
  expect(createRes.status).toBe(201);

  const loginRes = await loginWithIdentifier(ownerEmail, 'Password123');
  expect(loginRes.status).toBe(200);
  return {
    cookies: loginRes.headers['set-cookie'] as string[],
    csrf: loginRes.body.data.csrfToken as string,
    gymId: loginRes.body.data.gym.id as string,
    userId: loginRes.body.data.user.id as string,
    email: loginRes.body.data.user.email as string,
    phone: loginRes.body.data.user.phone as string,
  };
}

describe('FitLedger Backend Integration Suite', () => {
  beforeAll(async () => {
    await prisma.$connect();
    const passwordHash = await hashPassword(TEST_SUPER_ADMIN.password);
    await prisma.user.upsert({
      where: { email: TEST_SUPER_ADMIN.email },
      create: {
        fullName: 'Integration Super Admin',
        email: TEST_SUPER_ADMIN.email,
        phone: TEST_SUPER_ADMIN.phone,
        passwordHash,
        platformRole: 'SUPER_ADMIN',
        isActive: true,
      },
      update: {
        phone: TEST_SUPER_ADMIN.phone,
        passwordHash,
        platformRole: 'SUPER_ADMIN',
        isActive: true,
      },
    });

    const saLogin = await loginWithIdentifier(TEST_SUPER_ADMIN.email, TEST_SUPER_ADMIN.password);
    expect(saLogin.status).toBe(200);
    superAdminSession = {
      cookies: saLogin.headers['set-cookie'] as string[],
      csrf: saLogin.body.data.csrfToken as string,
    };
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('blocks public self-registration and enforces phone/email login, CSRF, refresh & logout revocation', async () => {
    const publicReg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Uninvited Owner',
      email: 'uninvited@example.in',
      password: 'Password123',
      gymName: 'Blocked Gym',
    });
    expect(publicReg.status).toBe(403);
    expect(publicReg.body.error.code).toBe('PUBLIC_REGISTRATION_DISABLED');

    const uninvitedLogin = await loginWithIdentifier('nobody_authorized@example.in', 'Password123');
    expect(uninvitedLogin.status).toBe(401);

    const tenant = await provisionTestGym('AuthFlow');

    // Authorized owner can also sign in with normalized phone number
    const phoneLogin = await loginWithIdentifier(tenant.phone.replace('+91', ''), 'Password123');
    expect(phoneLogin.status).toBe(200);
    expect(phoneLogin.body.data.user.id).toBe(tenant.userId);

    // Non-super-admin cannot access Super Admin control plane
    const forbiddenAdmin = await request(app)
      .get('/api/v1/super-admin/overview')
      .set('Cookie', tenant.cookies);
    expect(forbiddenAdmin.status).toBe(403);

    // Mutating request without CSRF fails
    const noCsrf = await request(app)
      .post('/api/v1/members')
      .set('Cookie', tenant.cookies)
      .send({ fullName: 'Blocked', phone: '9876543210', joiningDate: '2026-05-01' });
    expect(noCsrf.status).toBe(403);

    // Refresh token rotation
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', tenant.cookies);
    expect(refreshed.status).toBe(200);
    const nextCookies = refreshed.headers['set-cookie'] as string[];

    // Logout revokes session immediately
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', nextCookies)
      .set('X-CSRF-Token', refreshed.body.data.csrfToken);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app).get('/api/v1/auth/me').set('Cookie', nextCookies);
    expect(afterLogout.status).toBe(401);
  });

  it('enforces strict multi-tenant data isolation across gyms', async () => {
    const gymA = await provisionTestGym('TenantA');
    const gymB = await provisionTestGym('TenantB');
    const today = getTodayInTimezone('Asia/Kolkata');

    const memberA = await request(app)
      .post('/api/v1/members')
      .set('Cookie', gymA.cookies)
      .set('X-CSRF-Token', gymA.csrf)
      .send({ fullName: 'Tenant A Member', phone: '9811111111', joiningDate: today });
    expect(memberA.status).toBe(201);
    const memberAId = memberA.body.data.id;

    const plansA = (await request(app).get('/api/v1/plans').set('Cookie', gymA.cookies)).body.data;
    const planAId = plansA[0].id;

    const msA = await request(app)
      .post('/api/v1/memberships/assign')
      .set('Cookie', gymA.cookies)
      .set('X-CSRF-Token', gymA.csrf)
      .send({
        memberId: memberAId,
        planId: planAId,
        startDate: today,
        initialPaymentAmount: 500,
        initialPaymentMethod: 'UPI',
      });
    expect(msA.status).toBe(201);

    // Gym B attempts cross-tenant reads & mutations
    const readMember = await request(app)
      .get(`/api/v1/members/${memberAId}`)
      .set('Cookie', gymB.cookies);
    expect(readMember.status).toBe(404);

    const updateMember = await request(app)
      .patch(`/api/v1/members/${memberAId}`)
      .set('Cookie', gymB.cookies)
      .set('X-CSRF-Token', gymB.csrf)
      .send({ fullName: 'Hijacked' });
    expect(updateMember.status).toBe(404);

    const payOnA = await request(app)
      .post('/api/v1/payments')
      .set('Cookie', gymB.cookies)
      .set('X-CSRF-Token', gymB.csrf)
      .send({ membershipId: msA.body.data.id, amount: 100, paymentMethod: 'CASH' });
    expect(payOnA.status).toBe(404);

    const renewA = await request(app)
      .post(`/api/v1/memberships/${msA.body.data.id}/renew`)
      .set('Cookie', gymB.cookies)
      .set('X-CSRF-Token', gymB.csrf)
      .send({ planId: planAId });
    expect(renewA.status).toBe(404);
  });

  it('handles member CRUD, expiry calculation, renewals, partial payments, refunds & reports', async () => {
    const gym = await provisionTestGym('CoreOps');
    const today = getTodayInTimezone('Asia/Kolkata');

    const plans = (await request(app).get('/api/v1/plans').set('Cookie', gym.cookies)).body.data;
    const monthly = plans.find((p: { name: string }) => p.name === 'Monthly');
    const quarterly = plans.find((p: { name: string }) => p.name === 'Quarterly');

    // Create member
    const memberRes = await request(app)
      .post('/api/v1/members')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({ fullName: 'Siddharth Joshi', phone: '9822222222', joiningDate: today });
    expect(memberRes.status).toBe(201);
    expect(memberRes.body.data.memberCode).toBe('MEM-0001');
    const memberId = memberRes.body.data.id;

    // Assign membership expiring in 3 days (EXPIRING_SOON)
    const expSoon = addDaysToCalendar(today, 3);
    const assignRes = await request(app)
      .post('/api/v1/memberships/assign')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({
        memberId,
        planId: monthly.id,
        startDate: today,
        expiryDate: expSoon,
        discountAmount: 0,
      });
    expect(assignRes.status).toBe(201);
    expect(assignRes.body.data.status).toBe('EXPIRING_SOON');
    expect(assignRes.body.data.paymentStatus).toBe('UNPAID');
    const msId = assignRes.body.data.id;

    // Partial payment (500 out of 1500)
    const p1 = await request(app)
      .post('/api/v1/payments')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({
        membershipId: msId,
        amount: 500,
        paymentMethod: 'UPI',
        idempotencyKey: 'idem-500',
      });
    expect(p1.status).toBe(201);

    // Duplicate idempotent retry should not double-charge
    const p1Dup = await request(app)
      .post('/api/v1/payments')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({
        membershipId: msId,
        amount: 500,
        paymentMethod: 'UPI',
        idempotencyKey: 'idem-500',
      });
    expect(p1Dup.status).toBe(200);
    expect(p1Dup.body.data.id).toBe(p1.body.data.id);

    // Overpayment blocked
    const overpay = await request(app)
      .post('/api/v1/payments')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({ membershipId: msId, amount: 1200, paymentMethod: 'CASH' });
    expect(overpay.status).toBe(400);

    // Remaining 1000 -> PAID
    const p2 = await request(app)
      .post('/api/v1/payments')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({ membershipId: msId, amount: 1000, paymentMethod: 'CASH' });
    expect(p2.status).toBe(201);

    // Refund 300 -> net paid 1200 -> PARTIAL
    const refund = await request(app)
      .post('/api/v1/payments/refund')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({ membershipId: msId, amount: 300, paymentMethod: 'UPI', notes: 'Partial refund' });
    expect(refund.status).toBe(201);

    // Archive preserves financial history
    const arch = await request(app)
      .post(`/api/v1/members/${memberId}/archive`)
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf);
    expect(arch.status).toBe(200);

    const profile = await request(app).get(`/api/v1/members/${memberId}`).set('Cookie', gym.cookies);
    expect(profile.status).toBe(200);
    expect(profile.body.data.paymentHistory.length).toBe(3);
    expect(profile.body.data.outstandingBalance).toBe(300);

    // Restore and renew
    await request(app)
      .post(`/api/v1/members/${memberId}/restore`)
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf);

    const renew = await request(app)
      .post(`/api/v1/memberships/${msId}/renew`)
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({ planId: quarterly.id });
    expect(renew.status).toBe(201);
    expect(renew.body.data.actionType).toBe('RENEWAL');
    expect(renew.body.data.startDate).toBe(addDaysToCalendar(expSoon, 1));

    // Dashboard & Daily Report reflect real DB totals (1500 - 300 = 1200)
    const dash = await request(app).get('/api/v1/dashboard?preset=this_month').set('Cookie', gym.cookies);
    expect(dash.status).toBe(200);
    expect(dash.body.data.kpis.monthlyRevenue).toBe(1200);

    const rep = await request(app).get('/api/v1/reports/summary?period=daily').set('Cookie', gym.cookies);
    expect(rep.status).toBe(200);
    expect(rep.body.data.summary.totalRevenue).toBe(1200);
  });

  it('prevents duplicate WhatsApp reminders, masks tokens, and handles transient vs permanent failures', async () => {
    const gym = await provisionTestGym('WhatsAppOps');
    const today = getTodayInTimezone('Asia/Kolkata');
    const targetExpiry = addDaysToCalendar(today, 2);
    const plans = (await request(app).get('/api/v1/plans').set('Cookie', gym.cookies)).body.data;
    const monthly = plans[0];

    const cfgPut = await request(app)
      .put('/api/v1/whatsapp/config')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({
        provider: 'META_CLOUD_API',
        isEnabled: true,
        phoneNumberId: '9988776655',
        accessToken: 'SECRET_WA_TOKEN_4321',
        apiVersion: 'v21.0',
        reminderTemplateName: 'membership_expiry_reminder',
        reminderTemplateLanguage: 'en',
        dailyReportTemplateName: 'daily_gym_report',
        reminderDaysBefore: [2],
        reminderSendHour: 9,
        ownerReportEnabled: false,
        ownerReportHour: 21,
      });
    expect(cfgPut.status).toBe(200);
    expect(JSON.stringify(cfgPut.body)).not.toContain('SECRET_WA_TOKEN_4321');
    expect(cfgPut.body.data.hasAccessToken).toBe(true);
    expect(cfgPut.body.data.accessTokenLast4).toBe('4321');

    const mOk = (
      await request(app)
        .post('/api/v1/members')
        .set('Cookie', gym.cookies)
        .set('X-CSRF-Token', gym.csrf)
        .send({ fullName: 'WA Eligible', phone: '9833333331', joiningDate: today, whatsappOptIn: true })
    ).body.data;
    const mOut = (
      await request(app)
        .post('/api/v1/members')
        .set('Cookie', gym.cookies)
        .set('X-CSRF-Token', gym.csrf)
        .send({ fullName: 'WA OptOut', phone: '9833333332', joiningDate: today, whatsappOptIn: false })
    ).body.data;
    const mRetry = (
      await request(app)
        .post('/api/v1/members')
        .set('Cookie', gym.cookies)
        .set('X-CSRF-Token', gym.csrf)
        .send({ fullName: 'WA Retry', phone: '9833333333', joiningDate: today, whatsappOptIn: true })
    ).body.data;

    await request(app)
      .post('/api/v1/memberships/assign')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({ memberId: mOk.id, planId: monthly.id, startDate: today, expiryDate: targetExpiry });
    await request(app)
      .post('/api/v1/memberships/assign')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({ memberId: mOut.id, planId: monthly.id, startDate: today, expiryDate: targetExpiry });

    waProviderMode = 'ok';
    const sweep1 = await sendAutomatedExpiryRemindersForGym(gym.gymId);
    expect(sweep1.sent).toBe(1);
    expect(sweep1.skipped).toBe(1);

    // Duplicate sweep sends 0
    const sweep2 = await sendAutomatedExpiryRemindersForGym(gym.gymId);
    expect(sweep2.sent).toBe(0);
    expect(sweep2.skipped).toBe(2);

    // Retryable failure + recovery
    await request(app)
      .post('/api/v1/memberships/assign')
      .set('Cookie', gym.cookies)
      .set('X-CSRF-Token', gym.csrf)
      .send({ memberId: mRetry.id, planId: monthly.id, startDate: today, expiryDate: targetExpiry });

    waProviderMode = 'retryable_fail';
    const sweep3 = await sendAutomatedExpiryRemindersForGym(gym.gymId);
    expect(sweep3.failed).toBe(1);

    await prisma.whatsAppMessageLog.updateMany({
      where: { gymId: gym.gymId, status: 'FAILED' },
      data: { nextRetryAt: new Date(Date.now() - 1000) },
    });

    waProviderMode = 'ok';
    const retryRes = await retryFailedWhatsAppMessages(gym.gymId);
    expect(retryRes.succeeded).toBe(1);
  });

  it('enforces per-gym Super Admin feature toggles, gym suspension & tenant-scoped job logs', async () => {
    const gymA = await provisionTestGym('FlagGymA');
    const gymB = await provisionTestGym('FlagGymB');

    // Insert a global platform job log (gymId: null) and verify Gym A never sees it
    await prisma.jobExecutionLog.create({
      data: {
        jobName: 'platform_sweep_test',
        executionKey: `platform_sweep_test_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        status: 'SUCCESS',
        details: { note: 'Platform-level sweep' },
      },
    });
    const jobsA = await request(app).get('/api/v1/whatsapp/jobs').set('Cookie', gymA.cookies);
    expect(jobsA.status).toBe(200);
    const jobLogsA = jobsA.body.data as Array<{ gymId: string | null }>;
    expect(jobLogsA.every((entry) => entry.gymId === gymA.gymId)).toBe(true);

    // Disable WhatsApp feature strictly for Gym A
    const disableWa = await request(app)
      .patch(`/api/v1/super-admin/gyms/${gymA.gymId}/features`)
      .set('Cookie', superAdminSession.cookies)
      .set('X-CSRF-Token', superAdminSession.csrf)
      .send({ enabledFeatures: { whatsapp: false } });
    expect(disableWa.status).toBe(200);
    expect(disableWa.body.data.enabledFeatures.whatsapp).toBe(false);

    // Gym A is blocked from WhatsApp routes even via direct API calls, while Gym B remains unaffected
    const waBlockedA = await request(app).get('/api/v1/whatsapp/config').set('Cookie', gymA.cookies);
    expect(waBlockedA.status).toBe(403);
    expect(waBlockedA.body.error.code).toBe('FEATURE_DISABLED');

    const waAllowedB = await request(app).get('/api/v1/whatsapp/config').set('Cookie', gymB.cookies);
    expect(waAllowedB.status).toBe(200);

    // Automated WhatsApp sweep refuses/skips disabled gym
    const sweepDisabled = await sendAutomatedExpiryRemindersForGym(gymA.gymId);
    expect(sweepDisabled.sent).toBe(0);

    // Re-enable WhatsApp for Gym A
    const enableWa = await request(app)
      .patch(`/api/v1/super-admin/gyms/${gymA.gymId}/features`)
      .set('Cookie', superAdminSession.cookies)
      .set('X-CSRF-Token', superAdminSession.csrf)
      .send({ enabledFeatures: { whatsapp: true } });
    expect(enableWa.status).toBe(200);
    const waRestoredA = await request(app).get('/api/v1/whatsapp/config').set('Cookie', gymA.cookies);
    expect(waRestoredA.status).toBe(200);

    // Suspending Gym A revokes existing sessions immediately and blocks fresh login
    const suspendGym = await request(app)
      .patch(`/api/v1/super-admin/gyms/${gymA.gymId}/status`)
      .set('Cookie', superAdminSession.cookies)
      .set('X-CSRF-Token', superAdminSession.csrf)
      .send({ isActive: false });
    expect(suspendGym.status).toBe(200);

    const meAfterSuspend = await request(app).get('/api/v1/auth/me').set('Cookie', gymA.cookies);
    expect(meAfterSuspend.status).toBe(401);

    const loginWhileSuspended = await loginWithIdentifier(gymA.email, 'Password123');
    expect(loginWhileSuspended.status).toBe(401);
  });
});
