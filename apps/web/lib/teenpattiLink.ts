/** Full URL friends can open to join this Teen Patti table (requires sign-in). */
export function buildTeenpattiJoinLink(
  teenpattiId: string,
  inviteCode: string,
  origin?: string,
): string {
  const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const params = new URLSearchParams({ invite: inviteCode });
  return `${base}/teen-patti/${encodeURIComponent(teenpattiId)}?${params}`;
}

/** Plain-text blurb for clipboard / native share sheets. */
export function buildTeenpattiJoinShareText(
  teenpattiId: string,
  inviteCode: string,
  origin?: string,
): string {
  const link = buildTeenpattiJoinLink(teenpattiId, inviteCode, origin);
  return `Join my Teen Patti table\nCode: ${inviteCode}\n${link}`;
}
