import nodemailer from 'nodemailer';
import { config } from '../config';

function createTransport() {
  if (!config.smtp.configured) throw new Error('SMTP not configured');
  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass,
    },
  });
}

export interface EmailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
  messageId?: string;
  recipientId?: string;
}

export async function sendEmail(opts: EmailOptions): Promise<void> {
  if (!config.smtp.configured) {
    throw new Error('SMTP not configured');
  }
  const transport = createTransport();
  // Add a tracking pixel if messageId and recipientId are given
  const trackingPixel =
    opts.messageId && opts.recipientId
      ? `<img src="${config.clientOrigin}/api/track/open/${opts.messageId}/${opts.recipientId}" width="1" height="1" />`
      : '';

  await transport.sendMail({
    from: config.smtp.from,
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    html: opts.html
      ? `${opts.html}${trackingPixel}`
      : `<p>${opts.text}</p>${trackingPixel}`,
  });
}
