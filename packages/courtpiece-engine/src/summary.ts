import { teamOf } from './rules.js';
import type {
  BotDifficulty,
  CourtpieceState,
  DealRecord,
  MatchLength,
  RulesVariant,
  SeatMatchStats,
  TeamId,
} from './types.js';

export interface MatchSummarySeat {
  seat: number;
  userId: string | null;
  name: string | null;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  team: TeamId;
  stats: SeatMatchStats;
}

/** Everything needed to store a finished match for stats, history and trick replay. */
export interface MatchSummary {
  matchId: string;
  variant: RulesVariant;
  matchLength: MatchLength | null;
  stakePerDeal: number;
  stakesLive: boolean;
  winnerTeam: TeamId;
  teamHands: [number, number];
  courts: [number, number];
  seats: MatchSummarySeat[];
  deals: DealRecord[];
  /** Most tricks; ties broken by pickups, then trump calls won. */
  mvpSeat: number;
}

export function summarizeMatch(state: CourtpieceState): MatchSummary | null {
  if (state.phase !== 'finished' || state.winnerTeam == null) return null;
  const seats: MatchSummarySeat[] = state.seats.map((s) => ({
    seat: s.seat,
    userId: s.userId,
    name: s.name,
    isBot: s.isBot,
    ...(s.botDifficulty ? { botDifficulty: s.botDifficulty } : {}),
    team: teamOf(s.seat),
    stats: { ...state.stats[s.seat]! },
  }));
  const mvp = [...seats].sort(
    (a, b) =>
      b.stats.tricks - a.stats.tricks ||
      b.stats.pickups - a.stats.pickups ||
      b.stats.trumpCallsWon - a.stats.trumpCallsWon ||
      a.seat - b.seat,
  )[0]!;
  return {
    matchId: state.matchId,
    variant: state.config.rulesVariant,
    matchLength: state.config.matchLength,
    stakePerDeal: state.config.stakePerDeal,
    stakesLive: state.stakesLive,
    winnerTeam: state.winnerTeam,
    teamHands: [state.teamHands[0], state.teamHands[1]],
    courts: [state.courts[0], state.courts[1]],
    seats,
    deals: state.deals.map((d) => ({ ...d, tricks: [d.tricks[0], d.tricks[1]] })),
    mvpSeat: mvp.seat,
  };
}
