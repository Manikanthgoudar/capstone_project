import { config } from '../config';
import twilio from 'twilio';

export async function sendSms(to: string, body: string): Promise<void> {
  if (!config.twilio.configured) {
    throw new Error('Twilio not configured');
  }

  const client = twilio(config.twilio.accountSid, config.twilio.authToken);
  await client.messages.create({
    body,
    from: config.twilio.fromNumber,
    to,
  });
}
