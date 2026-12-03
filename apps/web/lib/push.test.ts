import { describe, expect, it } from 'vitest';
import { urlBase64ToUint8Array } from './push';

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
