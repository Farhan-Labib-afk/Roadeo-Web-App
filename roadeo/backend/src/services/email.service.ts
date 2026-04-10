import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail({ to, subject, html }: SendEmailOptions): Promise<void> {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    console.warn(`[email] SMTP not configured — skipping email to ${to}`);
    console.info(`[email] Subject: ${subject}`);
    return;
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT),
    secure: Number(env.SMTP_PORT) === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  try {
    await transporter.sendMail({
      from: `"Roadeo" <${env.SMTP_FROM}>`,
      to,
      subject,
      html,
    });
    console.log(`[email] Sent to ${to}`);
  } catch (err) {
    console.error('[email] Failed to send:', err);
  }
}