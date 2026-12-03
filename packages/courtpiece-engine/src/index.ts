export {
  CARDS_PER_HAND,
  COURT_STAKE_MULTIPLIER,
  DEFAULT_TURN_TIME_MS,
  FIRST_TO_COURT_DEAL_CAP,
  HANDS_TO_WIN,
  HOKM_PREVIEW,
  MATCH_LENGTHS,
  RULES_VARIANTS,
  SEAT_COUNT,
  SIR_TRICKS_TO_WIN,
  dealsToWin,
  isSirVariant,
} from './types.js';
export type {
  ApplyResult,
  BotDifficulty,
  DealRecord,
  LastTrickView,
  MatchLength,
  SeatMatchStats,
  TrickRecord,
  CourtpieceConfig,
  CourtpieceEvent,
  CourtpieceState,
  CreateMatchOpts,
  LastHandResult,
  MatchPhase,
  RulesVariant,
  SeatState,
  SeatStatus,
  SitOpts,
  TeamId,
  TrickPlay,
} from './types.js';

export type { Card, Rank, Suit } from './cards.js';
export {
  SUITS,
  RANKS,
  cardEquals,
  cardToString,
  createDeck,
  defaultShuffle,
  parseCard,
} from './cards.js';

export {
  autoPlayLegal,
  advanceAfterHand,
  buildConfig,
  configure,
  createMatch,
  swapPartners,
  playCard,
  setReady,
  setTrump,
  sit,
  stand,
  startMatch,
} from './match.js';

export {
  cloneState,
  cutSeats,
  legalCards,
  scoreHand,
  sirDealDecided,
  teamTrickCounts,
  partnerOf,
  seatedSeats,
  teamOf,
  trickWinner,
} from './rules.js';

export { botDifficultyFor, chooseBotAction } from './bot.js';
export type { BotAction, BotOpts } from './bot.js';

export { summarizeMatch } from './summary.js';
export type { MatchSummary, MatchSummarySeat } from './summary.js';

export { toPrivateView, toPublicDeal, toPublicView, sortHand } from './view.js';
export type {
  PrivateCourtpieceView,
  PublicCourtpieceView,
  PublicDealView,
  PublicSeatView,
  PublicTrickPlayView,
} from './view.js';
