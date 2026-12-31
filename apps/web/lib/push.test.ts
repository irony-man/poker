import { describe, expect, it } from 'vitest';
import {
  isBraveBrowser,
  isIosDevice,
  pushStatusMessage,
  urlBase64ToUint8Array,
} from './push';

describe('urlBase64ToUint8Array', () => {
  it('decodes base64url without padding', () => {
    // "hello" in base64url
    expect([...urlBase64ToUint8Array('aGVsbG8')]).toEqual([104, 101, 108, 108, 111]);
  });

  it('handles - and _ alphabet chars', () => {
    const bytes = urlBase64ToUint8Array('-_8');
    expect(bytes[0]).toBe(251);
    expect(bytes[1]).toBe(255);
  });

  it('round-trips a typical VAPID key length (65 bytes)', () => {
    const raw = new Uint8Array(65).fill(7);
    const b64 = Buffer.from(raw).toString('base64url');
    expect(urlBase64ToUint8Array(b64)).toEqual(raw);
  });
});

describe('isIosDevice', () => {
  it('detects iPhone and iPad user agents', () => {
    expect(isIosDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iPhone', 5)).toBe(true);
    expect(isIosDevice('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 'iPad', 5)).toBe(true);
  });

  it('detects iPadOS desktop UA', () => {
    expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(true);
  });

  it('does not treat a MacBook as iOS', () => {
    expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false);
  });
});

describe('isBraveBrowser', () => {
  it('detects the Brave navigator marker', () => {
    expect(isBraveBrowser({ userAgent: 'Mozilla/5.0 Chrome/131.0.0.0', brave: {} } as unknown as Navigator)).toBe(
      true,
    );
  });

  it('detects Brave in the user agent', () => {
    expect(isBraveBrowser({ userAgent: 'Mozilla/5.0 Brave/1.0 Chrome/131.0.0.0' } as Navigator)).toBe(true);
  });

  it('does not treat Chrome as Brave', () => {
    expect(isBraveBrowser({ userAgent: 'Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36' } as Navigator)).toBe(false);
  });
});

describe('pushStatusMessage', () => {
  it('explains unsupported and denied states', () => {
    expect(pushStatusMessage('unsupported')).toBe('Push is not supported in this browser.');
    expect(pushStatusMessage('denied')).toBe('Push is blocked in browser settings.');
  });

  it('prefers an explicit failure message', () => {
    expect(pushStatusMessage('unsubscribed', 'custom')).toBe('custom');
  });
});
