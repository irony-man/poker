/** Session token cookie so middleware can confirm an admin before opening a hidden page. */
export const ADMIN_PREVIEW_COOKIE = 'pokr-admin-preview';

const TOKEN_RE = /^[a-f0-9]{32,128}$/i;

export function readAdminPreviewToken(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return TOKEN_RE.test(value) ? value : null;
}

/** Remember or clear the admin session token. The cookie is not access by itself. */
export function syncAdminPreviewCookie(token: string | null, isAdmin: boolean): void {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  if (token && isAdmin && TOKEN_RE.test(token)) {
    document.cookie = `${ADMIN_PREVIEW_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=2592000; SameSite=Lax${secure}`;
    return;
  }
  document.cookie = `${ADMIN_PREVIEW_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}
