export type SharePayload = {
  url: string;
  title?: string;
  text?: string;
};

export type ShareFilePayload = {
  file: File;
  title?: string;
  text?: string;
  url?: string;
};

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export type ShareFileResult = 'shared' | 'cancelled' | 'unsupported' | 'failed';

export function canNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/** True when the browser can open a share sheet that includes an image/file. */
export function canNativeShareFiles(files?: File[]): boolean {
  if (!canNativeShare() || typeof navigator.canShare !== 'function') return false;
  try {
    const probe =
      files && files.length > 0
        ? files
        : [new File(['x'], 'probe.png', { type: 'image/png' })];
    return navigator.canShare({ files: probe });
  } catch {
    return false;
  }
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

/**
 * Share an image/file via the device share sheet when supported.
 * Returns `unsupported` when files cannot be shared so callers can fall back to a link.
 */
export async function shareFile(payload: ShareFilePayload): Promise<ShareFileResult> {
  if (!canNativeShare()) return 'unsupported';
  const data: ShareData = { files: [payload.file] };
  if (payload.title) data.title = payload.title;
  if (payload.text) data.text = payload.text;
  if (payload.url) data.url = payload.url;

  try {
    if (typeof navigator.canShare === 'function' && !navigator.canShare(data)) {
      const filesOnly: ShareData = { files: [payload.file] };
      if (!navigator.canShare(filesOnly)) return 'unsupported';
      await navigator.share(filesOnly);
      return 'shared';
    }
    await navigator.share(data);
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    // NotAllowed / TypeError / DataError — treat as unsupported so callers can share the link.
    if (
      err instanceof DOMException &&
      (err.name === 'NotAllowedError' || err.name === 'DataError' || err.name === 'TypeError')
    ) {
      return 'unsupported';
    }
    if (err instanceof TypeError) return 'unsupported';
    return 'failed';
  }
}

/** Clipboard-only share — used on desktop where a native sheet is not wanted. */
export async function copyLink(payload: SharePayload): Promise<'copied' | 'failed'> {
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
