'use client';

import { fetchVapidPublicKey, subscribePush, unsubscribePush } from '@/lib/api/notifications';
import type { PushState } from '@/lib/notifications';

export interface PushStatus {
  state: PushState;
  message: string | null;
}

const SUBSCRIBE_TIMEOUT_MS = 20_000;
const PUSH_OPT_IN_KEY = 'pokr.push.optIn';

export const IOS_HOME_SCREEN_HINT =
  'On iPhone and iPad, add Pokr to the Home Screen, open that icon, then turn on Push on this device.';

export const BRAVE_PUSH_HINT =
  'In Brave, open brave://settings/privacy, turn on Use Google services for push messaging, relaunch Brave, then try again.';

export const PUSH_SUBSCRIBE_FAILED_HINT =
  'Could not enable push on this device. Check browser and system notification settings, then try again.';

/** Decode a base64url VAPID public key for PushManager.subscribe. */
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export function isIosDevice(
  ua = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  platform = typeof navigator !== 'undefined' ? navigator.platform : '',
  maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0,
): boolean {
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS 13+ reports a desktop Mac UA.
  return platform === 'MacIntel' && maxTouchPoints > 1;
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches
  );
}

/** iPhone/iPad Safari tabs cannot use Web Push until the site is a Home Screen app. */
export function needsIosHomeScreenInstall(): boolean {
  return typeof window !== 'undefined' && isIosDevice() && !isStandaloneDisplay();
}

export function isBraveBrowser(
  nav: Navigator | undefined = typeof navigator !== 'undefined' ? navigator : undefined,
): boolean {
  if (!nav) return false;
  if ('brave' in nav) return true;
  return /Brave/i.test(nav.userAgent);
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function pushStatusMessage(state: PushState, fallback: string | null = null): string | null {
  if (fallback) return fallback;
  if (needsIosHomeScreenInstall()) return IOS_HOME_SCREEN_HINT;
  if (state === 'unsupported') return 'Push is not supported in this browser.';
  if (state === 'denied') return 'Push is blocked in browser settings.';
  return null;
}

function readPushOptIn(): boolean {
  try {
    return localStorage.getItem(PUSH_OPT_IN_KEY) === '1';
  } catch {
    return false;
  }
}

function writePushOptIn(on: boolean): void {
  try {
    if (on) localStorage.setItem(PUSH_OPT_IN_KEY, '1');
    else localStorage.removeItem(PUSH_OPT_IN_KEY);
  } catch {
    /* private mode */
  }
}

function status(state: PushState, message: string | null = pushStatusMessage(state)): PushStatus {
  return { state, message };
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

async function pushRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushSupported()) return null;
  const registered = await registerServiceWorker();
  if (registered) return registered;
  try {
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function getPushState(): Promise<PushState> {
  return (await readPushStatus()).state;
}

export async function readPushStatus(): Promise<PushStatus> {
  if (needsIosHomeScreenInstall() || !isPushSupported()) return status('unsupported');
  if (Notification.permission === 'denied') return status('denied');
  try {
    const reg = await pushRegistration();
    if (!reg) return status('unsubscribed');
    const sub = await reg.pushManager.getSubscription();
    return status(sub ? 'subscribed' : 'unsubscribed');
  } catch {
    return status('unsubscribed');
  }
}

function subscriptionJson(sub: PushSubscription): { endpoint: string; keys: { p256dh: string; auth: string } } | null {
  const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return null;
  return { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function subscribeFailureMessage(): string {
  if (needsIosHomeScreenInstall()) return IOS_HOME_SCREEN_HINT;
  if (isBraveBrowser()) return BRAVE_PUSH_HINT;
  return PUSH_SUBSCRIBE_FAILED_HINT;
}

async function persistSubscription(sessionToken: string, sub: PushSubscription): Promise<boolean> {
  const payload = subscriptionJson(sub);
  if (!payload) return false;
  await subscribePush(payload, { sessionToken });
  return true;
}

async function subscribeThisDevice(sessionToken: string): Promise<PushStatus> {
  const { publicKey, enabled } = await fetchVapidPublicKey({ sessionToken });
  if (!enabled || !publicKey) {
    return status('unsubscribed', 'Push is not configured on this server.');
  }
  const reg = await pushRegistration();
  if (!reg) return status('unsubscribed', PUSH_SUBSCRIBE_FAILED_HINT);
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await withTimeout(
      reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      }),
      SUBSCRIBE_TIMEOUT_MS,
      'Push subscribe timed out',
    );
  }
  const saved = await persistSubscription(sessionToken, sub);
  if (!saved) return status('unsubscribed', PUSH_SUBSCRIBE_FAILED_HINT);
  writePushOptIn(true);
  return status('subscribed', null);
}

/**
 * Enable push on this device. Must be called from a user gesture (toggle click)
 * so the browser permission prompt is allowed.
 */
export async function enablePush(sessionToken: string): Promise<PushStatus> {
  if (needsIosHomeScreenInstall() || !isPushSupported()) return status('unsupported');
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'denied') return status('denied');
    if (permission !== 'granted') return status('unsubscribed');
    return await subscribeThisDevice(sessionToken);
  } catch {
    return status('unsubscribed', subscribeFailureMessage());
  }
}

/**
 * Re-post an existing subscription, or recreate one after Apple/Brave dropped it.
 * Does not prompt: permission must already be granted.
 */
export async function syncPushSubscription(sessionToken: string): Promise<PushStatus> {
  const current = await readPushStatus();
  if (current.state === 'unsupported' || current.state === 'denied') return current;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return current;
  // Recreate only if this device already opted in, or a live subscription is still present
  // from before the opt-in flag existed. Do not undo an explicit Push off.
  if (current.state !== 'subscribed' && !readPushOptIn()) return current;
  try {
    return await subscribeThisDevice(sessionToken);
  } catch {
    return status('unsubscribed', subscribeFailureMessage());
  }
}

export async function disablePush(sessionToken: string): Promise<PushStatus> {
  writePushOptIn(false);
  if (!isPushSupported()) return status('unsupported');
  try {
    const reg = (await navigator.serviceWorker.getRegistration()) ?? (await pushRegistration());
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await unsubscribePush(sub.endpoint, { sessionToken }).catch(() => undefined);
      await sub.unsubscribe().catch(() => undefined);
    }
  } catch {
    /* still report unsubscribed */
  }
  return status('unsubscribed', null);
}
