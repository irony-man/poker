/** Glicko-2 skill rating, separate from Whuffies. */
export interface PlayerRating {
  value: number;
  deviation: number;
  provisional: boolean;
  ratedHands: number;
  ratedContests: number;
}

export type RatingSource = 'hand' | 'contest';

/** One contest, or a run of consecutive hands at the same table. */
export interface RatingHistoryEntry {
  id: string;
  source: RatingSource;
  /** Contest id or table id. */
  refId: string;
  label: string;
  ratingBefore: number;
  ratingAfter: number;
  /** Hands folded into this entry (1 for a contest). */
  count: number;
  at: number;
}

export interface RatingOverview {
  rating: PlayerRating;
  history: RatingHistoryEntry[];
}
