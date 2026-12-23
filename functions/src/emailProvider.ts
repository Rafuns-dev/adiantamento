import nodemailer from 'nodemailer';
import { defineSecret } from 'firebase-functions/params';

export const smtpHost = defineSecret('SMTP_HOST');
export const smtpPort = defineSecret('SMTP_PORT');
export const SMTP_USER = defineSecret('SMTP_USER');
export const SMTP_PASS = defineSecret('SMTP_PASS');
export const SMTP_FROM = defineSecret('SMTP_FROM');

export interface EmailOptions {
  to: string[];
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmailViaSMTP(options: EmailOptions): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const host = SMTP_HOST.value();
    const portStr = SMTP_PORT.value();
    const user = SMTP_USER.value();
    const pass = SMTP_PASS.value();
    
    // UHServer cPanel policy requires envelope sender & from to match auth user exactly
    const from = user;

    const port = parseInt(portStr || '465', 10);
    const secure = port === 465;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user,
        pass,
      },
      tls: {
        rejectUnauthorized: false,
      },
      connectionTimeout: 15000,
      socketTimeout: 15000,
    });

    const info = await transporter.sendMail({
      from,
      sender: user,
      to: options.to.join(', '),
      subject: options.subject,
      html: options.html,
      text: options.text || options.subject,
      envelope: {
        from: user,
        to: options.to,
      },
    });

    return { success: true, messageId: info.messageId };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return { success: false, error: errorMessage };
  }
}

export async function verifySMTPConnection(): Promise<{ success: boolean; error?: string }> {
  try {
    const host = SMTP_HOST.value();
    const portStr = SMTP_PORT.value();
    const user = SMTP_USER.value();
    const pass = SMTP_PASS.value();
    const port = parseInt(portStr || '465', 10);
    const secure = port === 465;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      tls: { rejectUnauthorized: false },
      connectionTimeout: 10000,
    });

    await transporter.verify();
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
