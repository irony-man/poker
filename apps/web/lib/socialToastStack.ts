/** Max social popups (friend requests / invites) shown at once; the rest collapse into "+N more". */
export const SOCIAL_TOAST_VISIBLE_CAP = 2;

/** Split a newest-first list into the visible stack and the overflow count. */
export function capSocialToasts<T>(
  items: readonly T[],
  cap: number = SOCIAL_TOAST_VISIBLE_CAP,
): { visible: T[]; extraCount: number } {
  const n = Math.max(0, Math.floor(cap));
  const visible = items.slice(0, n);
  return { visible, extraCount: Math.max(0, items.length - visible.length) };
}
