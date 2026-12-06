'use client';

import { fetchVapidPublicKey, subscribePush, unsubscribePush } from '@/lib/api/notifications';
import type { PushState } from '@/lib/notifications';

/** Decode a base64url VAPID public key for PushManager.subscribe. */
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushSupported()) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

export async function getPushState(): Promise<PushState> {
  if (!isPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!reg) return 'unsubscribed';
    const sub = await reg.pushManager.getSubscription();
    return sub ? 'subscribed' : 'unsubscribed';
  } catch {
    return 'unsubscribed';
  }
}

/**
 * Ask for browser notification permission once per tab session when visiting the site.
 * Browsers only show a real prompt while permission is "default".
 */
export async function requestNotificationPermissionOnLoad(): Promise<NotificationPermission | null> {
  if (!isPushSupported()) return null;
  if (Notification.permission !== 'default') return Notification.permission;
  if (typeof sessionStorage !== 'undefined') {
    const promptKey = 'push.permissionPromptedThisSession';
    if (sessionStorage.getItem(promptKey) === '1') return Notification.permission;
    sessionStorage.setItem(promptKey, '1');
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return null;
  }
}

function subscriptionJson(sub: PushSubscription): { endpoint: string; keys: { p256dh: string; auth: string } } | null {
  const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return null;
  return { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } };
}

/**
 * Enable push on this device. Must be called from a user gesture (toggle click)
 * so the browser permission prompt is allowed.
 */
export async function enablePush(sessionToken: string): Promise<PushState> {
  if (!isPushSupported()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission === 'denied') return 'denied';
  if (permission !== 'granted') return 'unsubscribed';
  const { publicKey, enabled } = await fetchVapidPublicKey({ sessionToken });
  if (!enabled || !publicKey) return 'unsubscribed';
  const reg = (await registerServiceWorker()) ?? (await navigator.serviceWorker.ready);
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    });
  }
  const payload = subscriptionJson(sub);
  if (!payload) return 'unsubscribed';
  await subscribePush(payload, { sessionToken });
  return 'subscribed';
}

export async function disablePush(sessionToken: string): Promise<PushState> {
  if (!isPushSupported()) return 'unsupported';
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await unsubscribePush(sub.endpoint, { sessionToken }).catch(() => undefined);
      await sub.unsubscribe().catch(() => undefined);
    }
  } catch {
    /* still report unsubscribed */
  }
  return 'unsubscribed';
}
