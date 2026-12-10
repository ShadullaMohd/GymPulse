import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export type EmailDeliveryMode = 'brevo' | 'resend' | 'smtp' | 'log';

function parseSender(raw: string): { name: string; email: string } {
  const match = raw.match(/^(.*?)\s*<([^>]+)>$/);
  if (match && match[2]) {
    return {
      name: (match[1] ?? '').trim().replace(/^["']|["']$/g, '') || env.APP_NAME,
      email: match[2].trim(),
    };
  }
  return { name: env.APP_NAME, email: raw.trim() };
}

class EmailService {
  private transporter: nodemailer.Transporter | null = null;

  private resolveFromAddress(): string {
    if (env.MAIL_FROM?.trim()) return env.MAIL_FROM.trim();
    if (env.SMTP_FROM?.trim()) return env.SMTP_FROM.trim();
    if (env.SMTP_USER?.includes('@')) return `${env.APP_NAME} <${env.SMTP_USER.trim()}>`;
    return `${env.APP_NAME} <noreply@gympulse.in>`;
  }

  private getSmtpTransporter(): nodemailer.Transporter | null {
    if (this.transporter) return this.transporter;
    if (!env.SMTP_HOST || !env.SMTP_PORT) {
      return null;
    }
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      auth:
        env.SMTP_USER && env.SMTP_PASS
          ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
          : undefined,
    });
    return this.transporter;
  }

  isConfigured(): boolean {
    return Boolean(
      env.BREVO_API_KEY?.trim() ||
        env.RESEND_API_KEY?.trim() ||
        (env.SMTP_HOST?.trim() && env.SMTP_PORT),
    );
  }

  private async sendViaBrevo(input: SendEmailInput, fromRaw: string): Promise<void> {
    const sender = parseSender(fromRaw);
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY!.trim(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender,
        to: [{ email: input.to }],
        subject: input.subject,
        textContent: input.text,
        ...(input.html ? { htmlContent: input.html } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`Brevo API error (${response.status}): ${errBody.slice(0, 300)}`);
    }
  }

  private async sendViaResend(input: SendEmailInput, fromRaw: string): Promise<void> {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromRaw,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`Resend API error (${response.status}): ${errBody.slice(0, 300)}`);
    }
  }

  async send(input: SendEmailInput): Promise<{ delivered: boolean; mode: EmailDeliveryMode }> {
    const fromRaw = this.resolveFromAddress();

    if (env.BREVO_API_KEY?.trim()) {
      await this.sendViaBrevo(input, fromRaw);
      return { delivered: true, mode: 'brevo' };
    }

    if (env.RESEND_API_KEY?.trim()) {
      await this.sendViaResend(input, fromRaw);
      return { delivered: true, mode: 'resend' };
    }

    const transporter = this.getSmtpTransporter();
    if (transporter) {
      await transporter.sendMail({
        from: fromRaw,
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
      return { delivered: true, mode: 'smtp' };
    }

    if (env.isTest) {
      logger.info(
        {
          to: input.to,
          subject: input.subject,
          preview: input.text,
        },
        'Test mode — email logged instead of external delivery',
      );
      return { delivered: false, mode: 'log' };
    }

    throw new AppError(
      503,
      'EMAIL_NOT_CONFIGURED',
      'Email delivery service is not configured yet. Configure BREVO_API_KEY, RESEND_API_KEY, or SMTP credentials in server environment variables.',
    );
  }
}

export const emailService = new EmailService();
