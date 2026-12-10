/**
 * Accounts that can turn on streaming mode. Private tables and offline play
 * then deal more action. Every other account always gets a fair shuffle.
 */
export const STREAMING_MODE_USERNAMES = ['shivam'] as const;

export function canUseStreamingMode(username: string | null | undefined): boolean {
  if (!username) return false;
  return (STREAMING_MODE_USERNAMES as readonly string[]).includes(username.trim().toLowerCase());
}
