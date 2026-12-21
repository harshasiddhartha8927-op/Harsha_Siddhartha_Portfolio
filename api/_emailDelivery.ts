import nodemailer from 'nodemailer';
import type { EmailConfig } from './admin/_serverConfig.mjs';

interface ContactEmail {
  to: string;
  replyTo: string;
  subject: string;
  html: string;
  text: string;
}

export async function deliverContactEmail(config: EmailConfig, email: ContactEmail) {
  if (config.provider === 'gmail') {
    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true,
      auth: { user: config.user, pass: config.appPassword },
      tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
      disableFileAccess: true, disableUrlAccess: true,
    });
    try {
      const result = await transport.sendMail({
        from: config.from, to: [email.to], replyTo: email.replyTo,
        subject: email.subject, html: email.html, text: email.text,
        disableFileAccess: true, disableUrlAccess: true,
      });
      if (!Array.isArray(result.accepted) || result.accepted.length !== 1 || result.rejected?.length) {
        throw new Error('Email was not accepted.');
      }
    } finally { transport.close(); }
    return;
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      from: config.from, to: [email.to], reply_to: email.replyTo,
      subject: email.subject, html: email.html, text: email.text,
    }),
  });
  if (!response.ok) throw new Error('Email was not accepted.');
}
