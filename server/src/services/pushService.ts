import webpush from 'web-push';
import { config } from '../config';

let initialized = false;

function ensureInit() {
  if (!initialized && config.vapid.configured) {
    webpush.setVapidDetails(
      config.vapid.email,
      config.vapid.publicKey,
      config.vapid.privateKey
    );
    initialized = true;
  }
}

export interface PushPayload {
  title: string;
  body: string;
  messageId?: string;
  recipientId?: string;
}

export async function sendPushNotification(
  subscriptionJson: string,
  payload: PushPayload
): Promise<void> {
  if (!config.vapid.configured) {
    throw new Error('VAPID not configured');
  }
  ensureInit();

  const subscription = JSON.parse(subscriptionJson) as webpush.PushSubscription;
  await webpush.sendNotification(subscription, JSON.stringify(payload));
}
