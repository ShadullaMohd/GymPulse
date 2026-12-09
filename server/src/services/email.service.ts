import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

class EmailService {
  private transporter: nodemailer.Transporter | null = null;

  private getTransporter(): nodemailer.Transporter | null {
    if (this.transporter) return this.transporter;
    if (!env.SMTP_HOST || !env.SMTP_PORT) {
      return null;
    }
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth:
        env.SMTP_USER && env.SMTP_PASS
          ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
          : undefined,
    });
    return this.transporter;
  }

  async send(input: SendEmailInput): Promise<{ delivered: boolean; mode: 'smtp' | 'log' }> {
    const transporter = this.getTransporter();
    if (!transporter) {
      logger.info(
        {
          to: input.to,
          subject: input.subject,
          preview: env.isProd ? '[SMTP not configured]' : input.text,
        },
        'SMTP not configured — email logged instead of external delivery',
      );
      return { delivered: false, mode: 'log' };
    }

    await transporter.sendMail({
      from: env.SMTP_FROM || 'GymPulse <noreply@gympulse.in>',
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });

    return { delivered: true, mode: 'smtp' };
  }
}

export const emailService = new EmailService();
