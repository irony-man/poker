export type SharePayload = {
  url: string;
  title?: string;
  text?: string;
};

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export function canNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/**
 * Prefer the device share sheet (mobile native share). Fall back to copying the URL.
 * AbortError (user dismissed the sheet) is returned as `cancelled` without copying.
 */
export async function shareOrCopy(payload: SharePayload): Promise<ShareResult> {
  if (canNativeShare()) {
    try {
      const data: ShareData = { url: payload.url };
      if (payload.title) data.title = payload.title;
      if (payload.text) data.text = payload.text;
      if (typeof navigator.canShare === 'function' && !navigator.canShare(data)) {
        const urlOnly: ShareData = { url: payload.url };
        if (navigator.canShare(urlOnly)) {
          await navigator.share(urlOnly);
          return 'shared';
        }
      } else {
        await navigator.share(data);
        return 'shared';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      /* fall through to clipboard */
    }
  }

  try {
    await navigator.clipboard.writeText(clipboardValue(payload));
    return 'copied';
  } catch {
    return 'failed';
  }
}

function clipboardValue(payload: SharePayload): string {
  if (!payload.text) return payload.url;
  if (payload.text.includes(payload.url)) return payload.text;
  return `${payload.text}\n${payload.url}`;
}
