import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { emailService } from '../services/email.service.js';
import { generateNumericOtp, hashPassword, timingSafeEqualHex } from '../utils/crypto.js';

const app = createApp();

describe('Email OTP Forgot Password & Reset Flow', () => {
  let userId = '';
  let gymId = '';
  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const userEmail = `otp_owner_${suffix}@gympulse.test`;
  const initialPassword = 'OldPassword123';
  const nextPassword = 'NewStrongPassword99';

  beforeAll(async () => {
    const passwordHash = await hashPassword(initialPassword);
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: 'OTP Test Owner',
          email: userEmail,
          phone: `+9199${String(Date.now()).slice(-8)}`,
          passwordHash,
          platformRole: 'USER',
        },
      });
      const gym = await tx.gym.create({
        data: {
          name: `OTP Barbell ${suffix}`,
          slug: `otp-barbell-${suffix}`,
          gymUsers: {
            create: {
              userId: user.id,
              role: 'OWNER',
              isDefault: true,
            },
          },
        },
      });
      return { user, gym };
    });
    userId = created.user.id;
    gymId = created.gym.id;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    if (gymId) {
      await prisma.gym.delete({ where: { id: gymId } }).catch(() => undefined);
    }
    if (userId) {
      await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    }
  });

  it('generates 6-digit numeric OTPs and timing-safe hex comparison', () => {
    for (let i = 0; i < 15; i += 1) {
      const otp = generateNumericOtp(6);
      expect(otp).toMatch(/^\d{6}$/);
    }
    expect(timingSafeEqualHex('abcdef', 'abcdef')).toBe(true);
    expect(timingSafeEqualHex('abcdef', 'abcdee')).toBe(false);
    expect(timingSafeEqualHex('abc', 'abcdef')).toBe(false);
  });

  it('supports Brevo & Resend HTTPS email providers and enforces non-test email config error', async () => {
    const origBrevo = env.BREVO_API_KEY;
    const origResend = env.RESEND_API_KEY;
    const origIsTest = env.isTest;

    try {
      env.BREVO_API_KEY = 'brevo-test-key';
      env.RESEND_API_KEY = undefined;
      expect(emailService.isConfigured()).toBe(true);

      const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ messageId: '1' }), { status: 201 }));
      vi.stubGlobal('fetch', fetchMock);

      const brevoRes = await emailService.send({
        to: 'user@example.com',
        subject: 'OTP Code',
        text: 'Your code is 123456',
        html: '<p>123456</p>',
      });
      expect(brevoRes).toEqual({ delivered: true, mode: 'brevo' });
      expect(fetchMock).toHaveBeenCalledWith(
        'https://api.brevo.com/v3/smtp/email',
        expect.objectContaining({ method: 'POST' }),
      );

      env.BREVO_API_KEY = undefined;
      env.RESEND_API_KEY = 're-test-key';
      const resendRes = await emailService.send({
        to: 'user@example.com',
        subject: 'OTP Code',
        text: 'Your code is 123456',
      });
      expect(resendRes).toEqual({ delivered: true, mode: 'resend' });

      env.RESEND_API_KEY = undefined;
      env.isTest = false;
      expect(emailService.isConfigured()).toBe(false);
      await expect(
        emailService.send({
          to: 'user@example.com',
          subject: 'OTP Code',
          text: 'Your code is 123456',
        }),
      ).rejects.toMatchObject({ statusCode: 503, code: 'EMAIL_NOT_CONFIGURED' });
    } finally {
      env.BREVO_API_KEY = origBrevo;
      env.RESEND_API_KEY = origResend;
      env.isTest = origIsTest;
    }
  });

  it('sends OTP email, blocks brute-force & supersedes old OTPs, verifies valid OTP, resets password, revokes sessions, and blocks replay', async () => {
    const sentEmails: Array<{ to: string; subject: string; text: string; html?: string }> = [];
    vi.spyOn(emailService, 'send').mockImplementation(async (input) => {
      sentEmails.push(input);
      return { delivered: true, mode: 'brevo' };
    });

    // 1. Unknown email still returns 200 enumeration-safe without sending email
    const unknownRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'does-not-exist@gympulse.test' });
    expect(unknownRes.status).toBe(200);
    expect(sentEmails).toHaveLength(0);

    // 2. Sign in first so we verify active sessions are revoked upon password reset
    const loginBefore = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: userEmail, password: initialPassword });
    expect(loginBefore.status).toBe(200);
    const activeCookies = loginBefore.headers['set-cookie'] as unknown as string[];

    // 3. Request first OTP
    const req1 = await request(app).post('/api/v1/auth/forgot-password').send({ email: userEmail });
    expect(req1.status).toBe(200);
    expect(sentEmails).toHaveLength(1);
    const firstOtp = sentEmails[0]!.text.match(/\b(\d{6})\b/)?.[1];
    expect(firstOtp).toMatch(/^\d{6}$/);

    // 4. Request second OTP -> supersedes the first OTP
    const req2 = await request(app).post('/api/v1/auth/forgot-password').send({ email: userEmail });
    expect(req2.status).toBe(200);
    expect(sentEmails).toHaveLength(2);
    const secondOtp = sentEmails[1]!.text.match(/\b(\d{6})\b/)?.[1];
    expect(secondOtp).toMatch(/^\d{6}$/);

    // Verify first OTP is rejected even if different from second
    if (firstOtp !== secondOtp) {
      const staleVerify = await request(app)
        .post('/api/v1/auth/verify-reset-otp')
        .send({ email: userEmail, otp: firstOtp });
      expect(staleVerify.status).toBe(400);
    }

    // 5. Issue fresh third OTP so brute-force counter starts at 0 and locks out on 5th failed attempt
    const req3 = await request(app).post('/api/v1/auth/forgot-password').send({ email: userEmail });
    expect(req3.status).toBe(200);
    const thirdOtp = sentEmails[2]?.text.match(/\b(\d{6})\b/)?.[1] ?? '';
    expect(thirdOtp).toMatch(/^\d{6}$/);

    const wrongOtp = thirdOtp === '000000' ? '999999' : '000000';
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const badVerify = await request(app)
        .post('/api/v1/auth/verify-reset-otp')
        .send({ email: userEmail, otp: wrongOtp });
      expect(badVerify.status).toBe(400);
      if (attempt === 5) {
        expect(badVerify.body.error.message).toMatch(/Too many invalid OTP attempts/i);
      }
    }

    // Even the real thirdOtp must now be invalid after 5-attempt lockout
    const lockedVerify = await request(app)
      .post('/api/v1/auth/verify-reset-otp')
      .send({ email: userEmail, otp: thirdOtp });
    expect(lockedVerify.status).toBe(400);

    // 6. Request fourth OTP and complete verification + password change
    const req4 = await request(app).post('/api/v1/auth/forgot-password').send({ email: userEmail });
    expect(req4.status).toBe(200);
    const fourthOtp = sentEmails[3]?.text.match(/\b(\d{6})\b/)?.[1] ?? '';
    expect(fourthOtp).toMatch(/^\d{6}$/);

    const verifyOk = await request(app)
      .post('/api/v1/auth/verify-reset-otp')
      .send({ email: userEmail, otp: fourthOtp });
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.body.data.verified).toBe(true);
    const verificationToken = verifyOk.body.data.verificationToken as string;
    expect(verificationToken.length).toBeGreaterThan(20);

    const resetOk = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ verificationToken, newPassword: nextPassword });
    expect(resetOk.status).toBe(200);

    // Replay with the same verificationToken must fail
    const replayReset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ verificationToken, newPassword: 'AnotherPassword99' });
    expect(replayReset.status).toBe(400);

    // Prior session must be revoked
    const meRevoked = await request(app).get('/api/v1/auth/me').set('Cookie', activeCookies);
    expect(meRevoked.status).toBe(401);

    // Old password rejected, new password succeeds
    const oldLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: userEmail, password: initialPassword });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: userEmail, password: nextPassword });
    expect(newLogin.status).toBe(200);

    // Audit log captured PASSWORD_RESET
    const audit = await prisma.auditLog.findFirst({
      where: { actorUserId: userId, action: 'PASSWORD_RESET' },
    });
    expect(audit).toBeTruthy();
  });

  it('invalidates the pending OTP token if email delivery throws an error', async () => {
    vi.spyOn(emailService, 'send').mockRejectedValueOnce(new Error('Brevo 500 timeout'));

    const res = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: userEmail });
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('EMAIL_DELIVERY_FAILED');

    const unusedTokens = await prisma.passwordResetToken.count({
      where: { userId, usedAt: null },
    });
    expect(unusedTokens).toBe(0);
  });
});
