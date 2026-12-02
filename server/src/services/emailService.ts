import nodemailer, { Transporter } from 'nodemailer';
import { config } from '../config';

export interface EmailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
  messageId?: string;
  recipientId?: string;
}

/** Lazily created transport — reused across sends within the same process lifetime. */
let _transport: Transporter | null = null;

function getTransport(): Transporter {
  if (!config.smtp.configured) {
    throw new Error(
      'Email delivery is unavailable. Please configure SMTP credentials in Settings ' +
      '(open server/.env, fill in SMTP_USER and SMTP_PASS with a Gmail App Password, then restart the server).'
    );
  }
  if (!_transport) {
    _transport = nodemailer.createTransport({
      host: config.smtp.host || 'smtp.gmail.com',
      port: config.smtp.port || 587,
      secure: config.smtp.secure,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
      connectionTimeout: 15_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }
  return _transport;
}

export function resetTransport(): void {
  _transport = null;
}

function classifySmtpError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/ECONNREFUSED|ENOTFOUND|ECONNRESET|ETIMEDOUT/i.test(msg))
    return `Cannot connect to SMTP server (${config.smtp.host}). Check SMTP_HOST and ensure the server is reachable.`;
  if (/535|invalid credentials|auth|authentication/i.test(msg))
    return 'Gmail authentication failed. Make sure SMTP_USER is your Gmail address and SMTP_PASS is a valid Gmail App Password (not your login password). Enable 2-Step Verification first.';
  if (/invalid address|cannot parse|bad address/i.test(msg))
    return 'Recipient email address is invalid.';
  if (/too many|rate limit|quota/i.test(msg))
    return 'Gmail sending limit reached. Wait a moment and try again.';
  return msg;
}

/** Validate a basic email format before attempting delivery. */
function validateEmail(addr: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr.trim());
}

export async function sendEmail(opts: EmailOptions): Promise<void> {
  if (!config.smtp.configured) {
    throw new Error(
      'Email delivery is unavailable. Please configure SMTP credentials in Settings.'
    );
  }

  if (!validateEmail(opts.to)) {
    throw new Error(`Invalid recipient email address: ${opts.to}`);
  }

  const transport = getTransport();

  // Add a tracking pixel if messageId and recipientId are given
  const trackingPixel =
    opts.messageId && opts.recipientId
      ? `<img src="${config.clientOrigin}/api/track/open/${opts.messageId}/${opts.recipientId}" width="1" height="1" />`
      : '';

  try {
    await transport.sendMail({
      from: config.smtp.from,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html
        ? `${opts.html}${trackingPixel}`
        : `<p style="white-space:pre-wrap">${opts.text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>${trackingPixel}`,
    });
  } catch (err) {
    // Reset cached transport so next attempt creates a fresh connection
    _transport = null;
    throw new Error(classifySmtpError(err));
  }
}

/** Verify the SMTP connection (used by Settings test endpoint). */
export async function verifySMTPConnection(): Promise<{ ok: boolean; error?: string }> {
  if (!config.smtp.configured) {
    return {
      ok: false,
      error:
        'SMTP is not configured. Set SMTP_USER and SMTP_PASS (a Gmail App Password) in server/.env, then restart the server.',
    };
  }
  _transport = null; // always create a fresh transport for the test
  const transport = getTransport();
  try {
    await transport.verify();
    return { ok: true };
  } catch (err) {
    _transport = null;
    return { ok: false, error: classifySmtpError(err) };
  }
}
