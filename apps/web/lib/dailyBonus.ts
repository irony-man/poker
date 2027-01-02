import { claimDailyBonus, fetchDailyBonus } from '@/lib/api';

const claimedFor = new Set<string>();

/**
 * Claim today's daily bonus if it is still waiting.
 * Returns the new chip balance when a claim succeeds.
 */
export async function autoClaimDailyBonus(sessionToken: string): Promise<number | null> {
  if (!sessionToken || claimedFor.has(sessionToken)) return null;
  claimedFor.add(sessionToken);
  try {
    const status = await fetchDailyBonus(sessionToken);
    if (!status.ready) return null;
    const result = await claimDailyBonus(sessionToken, { silent: true });
    return result.balance;
  } catch {
    claimedFor.delete(sessionToken);
    return null;
  }
}
