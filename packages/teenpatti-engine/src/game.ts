import { createDeck, shuffle, type Card } from './cards.js';
import { compareHands, rankHand } from './rank.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
export const PRACTICE_STACK = 5_000;

/** Obvious practice opponents. Never a live-looking handle. */
export const BOT_NAMES = ['Bot Rani', 'Bot Kavi', 'Bot Noor', 'Bot Ishan', 'Bot Tara'] as const;

export interface TableConfig {
  boot: number;
  /** Null means a player may stay blind all hand. */
  maxBlindRounds: number | null;
  /** Largest single bet. Seen chaal is 2× the blind stake, so the stake stops at half of this. */
  chaalLimit: number;
  /**
   * Shown on the table frames as 4× the chaal limit.
   * The screens never say the hand ends when the pot reaches it, so calls may continue.
   */
  potLimit: number;
  allowSideShow: boolean;
  turnMs: number;
}

export type SeatStatus = 'active' | 'packed' | 'sitting-out';

export interface Seat {
  id: string;
  name: string;
  bot: boolean;
  stack: number;
  cards: Card[];
  seen: boolean;
  status: SeatStatus;
  /** Completed blind chaals or raises. A forced look does not count. */
  blindActs: number;
  putIn: number;
  lastAction: string | null;
}

export interface LogLine {
  id: number;
  text: string;
}

export interface SideShowOffer {
  askerId: string;
  askerName: string;
  targetId: string;
  targetName: string;
  paid: number;
}

export interface SideShowResult {
  askerId: string;
  targetId: string;
  askerName: string;
  targetName: string;
  askerCards: Card[];
  targetCards: Card[];
  askerLabel: string;
  targetLabel: string;
  packedId: string;
  packedName: string;
  tie: boolean;
  headline: string;
  detail: string;
}

export interface RevealedHand {
  seatId: string;
  name: string;
  cards: Card[];
  label: string;
  winner: boolean;
}

export interface Showdown {
  kind: 'show' | 'unshown';
  winnerId: string;
  winnerName: string;
  potWon: number;
  askerId: string | null;
  paid: number;
  tie: boolean;
  hands: RevealedHand[];
  headline: string;
  detail: string;
}

export type Phase = 'betting' | 'side-show-offer' | 'side-show-result' | 'showdown';

export interface HandState {
  config: TableConfig;
  seats: Seat[];
  dealer: number;
  toAct: number;
  pot: number;
  /** Current blind stake. A seen chaal pays twice this. The stake only goes up. */
  stake: number;
  handNumber: number;
  phase: Phase;
  log: LogLine[];
  offer: SideShowOffer | null;
  sideResult: SideShowResult | null;
  showdown: Showdown | null;
  startingStack: number;
  seed: number;
  logSeq: number;
}

export type GameAction =
  | { type: 'see' }
  | { type: 'chaal' }
  | { type: 'raise' }
  | { type: 'pack' }
  | { type: 'side-show' }
  | { type: 'respond-side-show'; accept: boolean }
  | { type: 'show' }
  | { type: 'dismiss-side-show' }
  | { type: 'next' };

export type ApplyResult = { ok: true; state: HandState } | { ok: false; error: string };

export interface LegalActions {
  see: boolean;
  chaal: boolean;
  raise: boolean;
  pack: boolean;
  sideShow: boolean;
  show: boolean;
  chaalCost: number;
  raiseCost: number;
  sideShowCost: number;
  showCost: number;
  /** Previous seen player, skipping blinds and packed seats. */
  sideShowTarget: number | null;
}

export interface CreateTableOpts {
  boot: number;
  /** Bots seated with the human. Total players are bots + 1, from 3 to 6. */
  bots?: number;
  humanName?: string;
  botNames?: readonly string[];
  stack?: number;
  seed?: number;
  deck?: Card[];
  maxBlindRounds?: number | null;
  allowSideShow?: boolean;
  turnMs?: number;
}

export function chaalLimitFor(boot: number): number {
  return boot * 128;
}

export function potLimitFor(boot: number): number {
  return chaalLimitFor(boot) * 4;
}

/** Highest blind stake. A seen player then pays exactly the chaal limit. */
export function maxBlindStake(config: TableConfig): number {
  return Math.floor(config.chaalLimit / 2);
}

export function createTable(opts: CreateTableOpts): HandState {
  const bots = opts.bots ?? 5;
  if (!Number.isInteger(bots) || bots < 2 || bots > 5) {
    throw new Error('Teen Patti seats 3–6 players');
  }
  if (!Number.isInteger(opts.boot) || opts.boot <= 0) {
    throw new Error('Boot must be a positive chip amount');
  }
  const stack = opts.stack ?? PRACTICE_STACK;
  const names = opts.botNames ?? BOT_NAMES;
  const seats: Seat[] = [
    emptySeat('human', opts.humanName?.trim() || 'You', false, stack),
  ];
  for (let i = 0; i < bots; i++) {
    seats.push(emptySeat(`bot-${i + 1}`, names[i] ?? `Bot ${i + 1}`, true, stack));
  }
  const chaalLimit = chaalLimitFor(opts.boot);
  const state: HandState = {
    config: {
      boot: opts.boot,
      maxBlindRounds: opts.maxBlindRounds === undefined ? 4 : opts.maxBlindRounds,
      chaalLimit,
      potLimit: chaalLimit * 4,
      allowSideShow: opts.allowSideShow !== false,
      turnMs: opts.turnMs ?? 20_000,
    },
    seats,
    dealer: seats.length - 1,
    toAct: 0,
    pot: 0,
    stake: opts.boot,
    handNumber: 1,
    phase: 'betting',
    log: [],
    offer: null,
    sideResult: null,
    showdown: null,
    startingStack: stack,
    seed: opts.seed ?? 1,
    logSeq: 1,
  };
  return startHand(state, opts.deck);
}

export function activeSeats(state: HandState): Seat[] {
  return state.seats.filter((s) => s.status === 'active');
}

export function seatIndex(state: HandState, id: string): number {
  return state.seats.findIndex((s) => s.id === id);
}

/**
 * Side-show asks the last seen player before the actor.
 * Blind and packed seats are skipped. It needs a third player still in,
 * because two players left use show instead.
 */
export function previousSeenIndex(state: HandState, from: number): number | null {
  const n = state.seats.length;
  for (let step = 1; step < n; step++) {
    const i = (from - step + n) % n;
    const seat = state.seats[i]!;
    if (seat.status !== 'active') continue;
    if (seat.seen) return i;
  }
  return null;
}

export function legal(state: HandState): LegalActions {
  const none: LegalActions = {
    see: false,
    chaal: false,
    raise: false,
    pack: false,
    sideShow: false,
    show: false,
    chaalCost: 0,
    raiseCost: 0,
    sideShowCost: 0,
    showCost: 0,
    sideShowTarget: null,
  };
  if (state.phase !== 'betting') return none;
  const seat = state.seats[state.toAct];
  if (!seat || seat.status !== 'active') return none;
  const stake = state.stake;
  const chaalCost = seat.seen ? stake * 2 : stake;
  const raiseCost = seat.seen ? stake * 4 : stake * 2;
  const showCost = seat.seen ? stake * 2 : stake;
  const sideShowCost = stake * 2;
  const canPay = (amount: number) => amount > 0 && amount <= state.config.chaalLimit && seat.stack >= amount;
  const raiseRaisesStake = stake * 2 <= maxBlindStake(state.config);
  const active = activeSeats(state).length;
  const target = seat.seen ? previousSeenIndex(state, state.toAct) : null;
  return {
    see: !seat.seen,
    chaal: canPay(chaalCost),
    raise: raiseRaisesStake && canPay(raiseCost),
    pack: true,
    sideShow:
      state.config.allowSideShow &&
      seat.seen &&
      active >= 3 &&
      target != null &&
      canPay(sideShowCost),
    show: active === 2 && canPay(showCost),
    chaalCost,
    raiseCost,
    sideShowCost: seat.seen ? sideShowCost : 0,
    showCost,
    sideShowTarget: target,
  };
}

export function applyAction(prev: HandState, action: GameAction): ApplyResult {
  const state = clone(prev);
  if (action.type === 'next') return nextHand(state);
  if (action.type === 'dismiss-side-show') return dismissSideShow(state);
  if (action.type === 'respond-side-show') return respondSideShow(state, action.accept);
  if (state.phase !== 'betting') return { ok: false, error: 'The table is not taking bets' };
  const actor = state.seats[state.toAct];
  if (!actor || actor.status !== 'active') return { ok: false, error: 'Nobody is due to act' };
  const options = legal(state);
  if (action.type === 'see') {
    if (!options.see) return { ok: false, error: 'Cards are already seen' };
    actor.seen = true;
    actor.lastAction = 'Saw cards';
    pushLog(state, `${actor.name} saw the cards`);
    return { ok: true, state };
  }
  if (action.type === 'pack') {
    if (!options.pack) return { ok: false, error: 'You cannot pack' };
    packSeat(state, actor, `${actor.name} packed`);
    actor.lastAction = 'Packed';
    finishOrAdvance(state, state.toAct);
    return { ok: true, state };
  }
  if (action.type === 'chaal') {
    if (!options.chaal) return { ok: false, error: 'Chaal is not available' };
    pay(actor, state, options.chaalCost);
    if (!actor.seen) actor.blindActs += 1;
    actor.lastAction = actor.seen ? `Chaal ${options.chaalCost}` : `Blind ${options.chaalCost}`;
    pushLog(state, `${actor.name} · ${actor.lastAction}`);
    finishOrAdvance(state, state.toAct);
    return { ok: true, state };
  }
  if (action.type === 'raise') {
    if (!options.raise) return { ok: false, error: 'A raise is not available' };
    pay(actor, state, options.raiseCost);
    state.stake *= 2;
    if (!actor.seen) actor.blindActs += 1;
    actor.lastAction = `Raise ${options.raiseCost}`;
    pushLog(state, `${actor.name} · Raise ${options.raiseCost}`);
    finishOrAdvance(state, state.toAct);
    return { ok: true, state };
  }
  if (action.type === 'side-show') {
    if (!options.sideShow || options.sideShowTarget == null) {
      return { ok: false, error: 'Side-show needs a previous seen player, and more than two still in' };
    }
    const target = state.seats[options.sideShowTarget]!;
    pay(actor, state, options.sideShowCost);
    actor.lastAction = `Side-show ${options.sideShowCost}`;
    state.offer = {
      askerId: actor.id,
      askerName: actor.name,
      targetId: target.id,
      targetName: target.name,
      paid: options.sideShowCost,
    };
    state.phase = 'side-show-offer';
    state.toAct = options.sideShowTarget;
    pushLog(state, `${actor.name} asked ${target.name} for a side-show`);
    return { ok: true, state };
  }
  if (action.type === 'show') {
    if (!options.show) return { ok: false, error: 'Show is only when two players are left' };
    const opponent = activeSeats(state).find((s) => s.id !== actor.id);
    if (!opponent) return { ok: false, error: 'Nobody left to show' };
    pay(actor, state, options.showCost);
    actor.lastAction = `Show ${options.showCost}`;
    const cmp = compareHands(actor.cards, opponent.cards);
    const tie = cmp === 0;
    const askerWins = cmp > 0;
    const winner = tie || !askerWins ? opponent : actor;
    const loser = winner.id === actor.id ? opponent : actor;
    pushLog(state, `${actor.name} · Show ${options.showCost}`);
    const potWon = state.pot;
    winner.stack += potWon;
    state.pot = 0;
    const winnerRank = rankHand(winner.cards);
    const loserRank = rankHand(loser.cards);
    state.showdown = {
      kind: 'show',
      winnerId: winner.id,
      winnerName: winner.name,
      potWon,
      askerId: actor.id,
      paid: options.showCost,
      tie,
      hands: [actor, opponent].map((s) => ({
        seatId: s.id,
        name: s.name,
        cards: s.cards.map((c) => ({ ...c })),
        label: rankHand(s.cards).label,
        winner: s.id === winner.id,
      })),
      headline: tie ? 'The hands tie' : `${displayName(winner)} win${winner.name === 'You' ? '' : 's'}`,
      detail: tie
        ? `${rankHand(actor.cards).label} ties ${rankHand(opponent.cards).label}. The player who did not ask wins the pot.`
        : `${winnerRank.label} beats ${loser.name}'s ${loserRank.label}. Show cost ${options.showCost}.`,
    };
    state.phase = 'showdown';
    pushLog(state, `${winner.name} wins ${potWon}`);
    return { ok: true, state };
  }
  return { ok: false, error: 'Unknown action' };
}

function startHand(prev: HandState, fixedDeck?: Card[]): HandState {
  const state = clone(prev);
  state.pot = 0;
  state.stake = state.config.boot;
  state.phase = 'betting';
  state.offer = null;
  state.sideResult = null;
  state.showdown = null;
  for (const seat of state.seats) {
    seat.cards = [];
    seat.seen = false;
    seat.blindActs = 0;
    seat.putIn = 0;
    seat.lastAction = null;
    seat.status = 'active';
  }
  if (state.seats.filter((s) => s.stack >= state.config.boot).length < MIN_PLAYERS) {
    for (const seat of state.seats) seat.stack = state.startingStack;
    pushLog(state, 'Practice stacks refilled');
  }
  for (const seat of state.seats) {
    if (seat.stack < state.config.boot) {
      seat.status = 'sitting-out';
      continue;
    }
    pay(seat, state, state.config.boot);
    seat.status = 'active';
  }
  const playing = state.seats.filter((s) => s.status === 'active');
  if (playing.length < MIN_PLAYERS) {
    throw new Error('Need at least 3 players who can pay the boot');
  }
  let deck: Card[];
  if (fixedDeck) {
    deck = fixedDeck.map((c) => ({ ...c }));
  } else {
    const shuffled = shuffle(createDeck(), state.seed || 1);
    deck = shuffled.items;
    state.seed = shuffled.seed;
  }
  const order = playOrder(state);
  let cursor = 0;
  for (let round = 0; round < 3; round++) {
    for (const index of order) {
      const card = deck[cursor];
      if (!card) throw new Error('Deck ran out');
      state.seats[index]!.cards.push(card);
      cursor += 1;
    }
  }
  state.toAct = order[0]!;
  pushLog(state, `Boot ${state.config.boot} from each player · hand ${state.handNumber}`);
  forceSeeIfNeeded(state);
  return state;
}

function nextHand(state: HandState): ApplyResult {
  if (state.phase !== 'showdown') return { ok: false, error: 'The hand is still going' };
  state.handNumber += 1;
  state.dealer = (state.dealer + 1) % state.seats.length;
  state.log = [];
  state.logSeq = 1;
  return { ok: true, state: startHand(state) };
}

function dismissSideShow(state: HandState): ApplyResult {
  if (state.phase !== 'side-show-result' || !state.sideResult) {
    return { ok: false, error: 'No side-show to close' };
  }
  const askerIndex = seatIndex(state, state.sideResult.askerId);
  state.sideResult = null;
  state.offer = null;
  finishOrAdvance(state, askerIndex < 0 ? state.dealer : askerIndex);
  return { ok: true, state };
}

function respondSideShow(state: HandState, accept: boolean): ApplyResult {
  if (state.phase !== 'side-show-offer' || !state.offer) {
    return { ok: false, error: 'Nobody has asked for a side-show' };
  }
  const offer = state.offer;
  const target = state.seats[state.toAct];
  if (!target || target.id !== offer.targetId) return { ok: false, error: 'Only the asked player can answer' };
  const askerIndex = seatIndex(state, offer.askerId);
  const asker = state.seats[askerIndex];
  if (!asker) return { ok: false, error: 'The asker has left' };
  if (!accept) {
    target.lastAction = 'Declined side-show';
    pushLog(state, `${target.name} declined the side-show`);
    state.offer = null;
    state.phase = 'betting';
    finishOrAdvance(state, askerIndex);
    return { ok: true, state };
  }
  const cmp = compareHands(asker.cards, target.cards);
  const tie = cmp === 0;
  const packed = tie || cmp < 0 ? asker : target;
  packSeat(state, packed, `${packed.name} packed after a side-show`);
  packed.lastAction = 'Packed';
  const askerRank = rankHand(asker.cards);
  const targetRank = rankHand(target.cards);
  state.sideResult = {
    askerId: asker.id,
    targetId: target.id,
    askerName: asker.name,
    targetName: target.name,
    askerCards: asker.cards.map((c) => ({ ...c })),
    targetCards: target.cards.map((c) => ({ ...c })),
    askerLabel: askerRank.label,
    targetLabel: targetRank.label,
    packedId: packed.id,
    packedName: packed.name,
    tie,
    headline: tie
      ? 'The hands tie'
      : `${packed.id === asker.id ? target.name : asker.name} wins the side-show`,
    detail: tie
      ? `${asker.name} asked, so ${asker.name} packs. The other players only see a pack.`
      : `${packed.name} packs. The other players only see a pack.`,
  };
  state.offer = null;
  state.phase = 'side-show-result';
  return { ok: true, state };
}

function finishOrAdvance(state: HandState, from: number) {
  const active = activeSeats(state);
  if (active.length <= 1) {
    const winner = active[0];
    if (winner) awardUnshown(state, winner);
    return;
  }
  state.phase = 'betting';
  state.toAct = nextActive(state, from);
  forceSeeIfNeeded(state);
}

function awardUnshown(state: HandState, winner: Seat) {
  const potWon = state.pot;
  winner.stack += potWon;
  state.pot = 0;
  state.showdown = {
    kind: 'unshown',
    winnerId: winner.id,
    winnerName: winner.name,
    potWon,
    askerId: null,
    paid: 0,
    tie: false,
    hands: [],
    headline: `${displayName(winner)} win${winner.name === 'You' ? '' : 's'}`,
    detail: 'Everyone else packed. The last player takes the pot without showing.',
  };
  state.phase = 'showdown';
  pushLog(state, `${winner.name} wins ${potWon} without a show`);
}

function forceSeeIfNeeded(state: HandState) {
  if (state.phase !== 'betting') return;
  const seat = state.seats[state.toAct];
  if (!seat || seat.status !== 'active' || seat.seen) return;
  const cap = state.config.maxBlindRounds;
  if (cap == null || seat.blindActs < cap) return;
  seat.seen = true;
  seat.lastAction = 'Saw cards';
  pushLog(state, `${seat.name} looked — blind rounds are over`);
}

function packSeat(state: HandState, seat: Seat, text: string) {
  seat.status = 'packed';
  pushLog(state, text);
}

function pay(seat: Seat, state: HandState, amount: number) {
  if (amount < 0 || seat.stack < amount) throw new Error('Not enough practice chips');
  seat.stack -= amount;
  seat.putIn += amount;
  state.pot += amount;
}

function playOrder(state: HandState): number[] {
  const order: number[] = [];
  const n = state.seats.length;
  for (let step = 1; step <= n; step++) {
    const i = (state.dealer + step) % n;
    if (state.seats[i]!.status === 'active') order.push(i);
  }
  return order;
}

function nextActive(state: HandState, from: number): number {
  const n = state.seats.length;
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n;
    if (state.seats[i]!.status === 'active') return i;
  }
  return from;
}

function pushLog(state: HandState, text: string) {
  state.log.push({ id: state.logSeq++, text });
  if (state.log.length > 24) state.log.splice(0, state.log.length - 24);
}

function displayName(seat: Seat): string {
  return seat.name === 'You' ? 'You' : seat.name;
}

function emptySeat(id: string, name: string, bot: boolean, stack: number): Seat {
  return {
    id,
    name,
    bot,
    stack,
    cards: [],
    seen: false,
    status: 'active',
    blindActs: 0,
    putIn: 0,
    lastAction: null,
  };
}

function clone<T>(value: T): T {
  return structuredClone(value);
}
