import { useEffect, useState, useCallback } from 'react';
import { apiGet, apiPost } from '../api/client';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function usePushSubscription() {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [vapidConfigured, setVapidConfigured] = useState<boolean | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSupported('serviceWorker' in navigator && 'PushManager' in window);
    setPermission('Notification' in window ? Notification.permission : null);

    apiGet<{ configured: boolean; publicKey: string | null }>('/settings/vapid-public-key')
      .then((r) => {
        setVapidConfigured(r.configured);
        setPublicKey(r.publicKey);
      })
      .catch(() => setVapidConfigured(false));

    // Check existing subscription
    navigator.serviceWorker?.ready.then(async (reg) => {
      const sub = await reg.pushManager.getSubscription();
      setSubscribed(!!sub);
    }).catch(() => {});
  }, []);

  const subscribe = useCallback(async () => {
    setError(null);
    try {
      if (!publicKey) throw new Error('Push notifications are not configured on the server.');
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') throw new Error('Notification permission denied');

      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
      });

      const subJson = sub.toJSON();
      await apiPost('/settings/push-subscription', {
        subscription: {
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        },
      });
      setSubscribed(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to subscribe');
    }
  }, [publicKey]);

  const unsubscribe = useCallback(async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      await sub?.unsubscribe();
      await apiPost('/settings/push-subscription');
      // Use DELETE via fetch since apiDelete is separate
      await fetch('/api/settings/push-subscription', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('camd_token')}` },
      });
      setSubscribed(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to unsubscribe');
    }
  }, []);

  return { supported, permission, subscribed, vapidConfigured, subscribe, unsubscribe, error };
}
