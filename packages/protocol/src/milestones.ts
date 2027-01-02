export type MilestoneBadgeIcon =
  | 'bronze'
  | 'chip'
  | 'moon'
  | 'crown'
  | 'owl'
  | 'aurora'
  | 'diamond'
  | 'legend';

export interface MilestoneBadge {
  id: string;
  /** Hands played needed to unlock. Strictly increasing across the ladder. */
  hands: number;
  label: string;
  icon: MilestoneBadgeIcon;
}

export const MILESTONE_BADGES: readonly MilestoneBadge[] = [
  { id: 'bronze_felt', hands: 100, label: 'Bronze felt', icon: 'bronze' },
  { id: 'chip_trick_emote', hands: 250, label: 'Chip trick emote', icon: 'chip' },
  { id: 'midnight_card_back', hands: 500, label: 'Midnight card back', icon: 'moon' },
  { id: 'gold_rail', hands: 1000, label: 'Gold rail', icon: 'crown' },
  { id: 'night_owl', hands: 1198, label: 'Night Owl badge', icon: 'owl' },
  { id: 'aurora_felt', hands: 1500, label: 'Aurora felt', icon: 'aurora' },
  { id: 'diamond_card_back', hands: 2000, label: 'Diamond card back', icon: 'diamond' },
  { id: 'legend_frame', hands: 3000, label: 'Legend frame', icon: 'legend' },
] as const;

export function findMilestoneBadge(badgeId: string | null | undefined): MilestoneBadge | null {
  if (!badgeId) return null;
  return MILESTONE_BADGES.find((b) => b.id === badgeId) ?? null;
}

export function unlockedMilestoneBadges(handsPlayed: number): MilestoneBadge[] {
  const n = Math.max(0, Math.floor(handsPlayed));
  return MILESTONE_BADGES.filter((b) => n >= b.hands);
}

export function isMilestoneBadgeUnlocked(badgeId: string, handsPlayed: number): boolean {
  const badge = findMilestoneBadge(badgeId);
  if (!badge) return false;
  return Math.max(0, Math.floor(handsPlayed)) >= badge.hands;
}

export interface MilestoneProgressSummary {
  handsPlayed: number;
  next: MilestoneBadge | null;
  afterNext: MilestoneBadge | null;
  /** Hands left until `next` unlocks. */
  remaining: number;
  /** 0–100 progress from the previous milestone toward `next`. */
  fillPercent: number;
  /** Index of `next` in MILESTONE_BADGES, or MILESTONE_BADGES.length when all are unlocked. */
  nextIndex: number;
}

export function milestoneProgress(handsPlayed: number): MilestoneProgressSummary {
  const n = Math.max(0, Math.floor(handsPlayed));
  const nextIndex = MILESTONE_BADGES.findIndex((b) => n < b.hands);
  if (nextIndex === -1) {
    return {
      handsPlayed: n,
      next: null,
      afterNext: null,
      remaining: 0,
      fillPercent: 100,
      nextIndex: MILESTONE_BADGES.length,
    };
  }
  const next = MILESTONE_BADGES[nextIndex]!;
  const afterNext = MILESTONE_BADGES[nextIndex + 1] ?? null;
  const prevHands = nextIndex > 0 ? MILESTONE_BADGES[nextIndex - 1]!.hands : 0;
  const span = next.hands - prevHands;
  const fillPercent = Math.min(100, Math.max(0, ((n - prevHands) / span) * 100));
  return {
    handsPlayed: n,
    next,
    afterNext,
    remaining: next.hands - n,
    fillPercent,
    nextIndex,
  };
}
