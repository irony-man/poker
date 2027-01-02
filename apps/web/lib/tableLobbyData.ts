import { partitionBotGroupsByLabel, resolveBotGroupLabelId } from '@poker/engine';
import { STAKE_PRESETS, type BotDifficulty } from '@poker/protocol';
import type { BotGroupLabels, PublicBotGroup } from '@/lib/api';
import { DEFAULT_BOT_GROUP_LABELS } from '@/lib/api';
import { formatMoneyAmount } from '@/lib/currency';
import type { PublicPlayer, PublicTable } from '@/lib/store';

export type { BotDifficulty };

export const MIN_TABLE_SEATS = 2;
export const MAX_LOBBY_SEATS = 9;

export const BOT_DIFFICULTIES = ['easy', 'medium', 'hard'] as const satisfies readonly BotDifficulty[];

export const BOT_DIFFICULTY_COPY: Record<BotDifficulty, string> = {
  easy: 'Loose, makes obvious mistakes',
  medium: 'Solid but readable',
  hard: 'Tough, balanced decisions',
};

export const DEFAULT_BOT_DIFFICULTY: BotDifficulty = 'hard';

/** Host start_game waits this long before the first deal. */
export const START_COUNTDOWN_MS = 3_000;

/** JUST JOINED badge window after a player sits. */
export const JUST_JOINED_MS = 20_000;

export function isBotDifficulty(value: string | null | undefined): value is BotDifficulty {
  return value === 'easy' || value === 'medium' || value === 'hard';
}

/** 3, 2, or 1 (or 0 if elapsed) from a countdown end timestamp. */
export function countdownSecond(endsAt: number | null | undefined, now: number): number {
  if (!endsAt) return 0;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function isJustJoined(joinedAt: number | null | undefined, now: number): boolean {
  return typeof joinedAt === 'number' && now - joinedAt >= 0 && now - joinedAt < JUST_JOINED_MS;
}

/** Format a remaining duration as M:SS (e.g. 0:42). */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function difficultyLabel(difficulty: BotDifficulty | null | undefined): string {
  if (difficulty === 'easy') return 'Easy';
  if (difficulty === 'medium') return 'Medium';
  if (difficulty === 'hard') return 'Hard';
  return '';
}


export function isBotPlayer(player: Pick<PublicPlayer, 'userId'>): boolean {
  return Boolean(player.userId?.startsWith('bot:'));
}

export function formatRoomCode(code: string | null | undefined): string {
  const raw = (code ?? '').trim();
  if (!raw) return '';
  const compact = raw.replace(/\s+/g, '');
  if (/^[A-Za-z0-9]{6}$/.test(compact)) {
    return `${compact.slice(0, 3)} ${compact.slice(3)}`;
  }
  return raw;
}

export function getStakeLabel(config: PublicTable['config']): string {
  const preset = STAKE_PRESETS.find(
    (s) =>
      s.smallBlind === config.smallBlind &&
      s.bigBlind === config.bigBlind &&
      s.buyIn === config.buyIn,
  );
  return preset?.label ?? 'Custom';
}

export interface SeatStepperState {
  minSeats: number;
  maxSeatsCap: number;
  canDecrement: boolean;
  canIncrement: boolean;
  shrinkBlocked: boolean;
}

export function getSeatStepperState(
  maxSeats: number,
  seatedCount: number,
): SeatStepperState {
  const minSeats = Math.max(MIN_TABLE_SEATS, seatedCount);
  return {
    minSeats,
    maxSeatsCap: MAX_LOBBY_SEATS,
    canDecrement: maxSeats > minSeats,
    canIncrement: maxSeats < MAX_LOBBY_SEATS,
    shrinkBlocked: maxSeats <= seatedCount && maxSeats > MIN_TABLE_SEATS,
  };
}

export interface LobbySeatLayoutItem {
  seat: number;
  player: PublicPlayer;
  leftPct: number;
  topPct: number;
  isHero: boolean;
}

/**
 * Compute oval seat coordinates in percentage space around the felt so hero
 * sits at bottom-center (6 o'clock) and remaining seats distribute cleanly.
 */
export function getLobbySeatCoords(
  players: PublicPlayer[],
  heroUserId: string | null,
): LobbySeatLayoutItem[] {
  const n = players.length;
  if (n === 0) return [];
  const heroIdx = heroUserId
    ? players.findIndex((p) => p.userId === heroUserId)
    : -1;
  const anchorIdx = heroIdx >= 0 ? heroIdx : 0;

  // Equal arc-length around the oval in stage pixels (not equal angles) so
  // 8–9 seat tables keep clear gaps on the short sides of the ellipse.
  const percents = ellipseSeatPercents(n);

  return players.map((player, i) => {
    const offset = (i - anchorIdx + n) % n;
    const { leftPct, topPct } = percents[offset];
    return {
      seat: player.seat,
      player,
      leftPct,
      topPct,
      isHero: heroIdx >= 0 && i === heroIdx,
    };
  });
}

/** Nominal desktop felt stage from .tl-felt-stage (typical width × height). */
const SEAT_STAGE_W = 980;
const SEAT_STAGE_H = 540;
const SEAT_CX = 50;
const SEAT_CY = 44;
const SEAT_RX = 41.5;
const SEAT_RY = 35.5;

function ellipseSeatPercents(seatCount: number): { leftPct: number; topPct: number }[] {
  const samples = 720;
  const start = Math.PI / 2;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = start + (2 * Math.PI * i) / samples;
    pts.push({
      x: ((SEAT_CX + SEAT_RX * Math.cos(t)) / 100) * SEAT_STAGE_W,
      y: ((SEAT_CY + SEAT_RY * Math.sin(t)) / 100) * SEAT_STAGE_H,
    });
  }
  const dist: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    dist.push(dist[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  }
  const total = dist[dist.length - 1] || 1;
  const out: { leftPct: number; topPct: number }[] = [];
  let j = 0;
  for (let k = 0; k < seatCount; k++) {
    const target = (k * total) / seatCount;
    while (j < dist.length - 1 && dist[j] < target) j += 1;
    const p = pts[j];
    out.push({
      leftPct: Math.round((p.x / SEAT_STAGE_W) * 10000) / 100,
      topPct: Math.round((p.y / SEAT_STAGE_H) * 10000) / 100,
    });
  }
  return out;
}

export interface LobbyBannerCopy {
  title: string;
  subtitle: string;
  canStart: boolean;
}

export function getLobbyBannerCopy({
  isHost,
  seatedCount,
  maxSeats,
  table,
  hostName,
  mySeat,
}: {
  isHost: boolean;
  seatedCount: number;
  maxSeats: number;
  table: PublicTable;
  hostName: string;
  mySeat: number | null;
}): LobbyBannerCopy {
  const canStart = seatedCount >= MIN_TABLE_SEATS;
  const blinds = `${formatMoneyAmount(table.config.smallBlind)}/${formatMoneyAmount(table.config.bigBlind)}`;
  const buyIn = `${formatMoneyAmount(table.config.buyIn)} chips`;

  if (!isHost) {
    const seatBit = mySeat !== null ? `you're in seat ${mySeat + 1}` : 'spectating';
    return {
      title: `Waiting for ${hostName} to start`,
      subtitle: `${seatedCount} of ${maxSeats} seated · ${seatBit} · ${buyIn} at ${blinds}`,
      canStart,
    };
  }

  if (!canStart) {
    return {
      title: `${seatedCount} of ${maxSeats} seated`,
      subtitle: 'You need at least 2 players to start. Add bots or invite friends.',
      canStart: false,
    };
  }

  return {
    title: `${seatedCount} of ${maxSeats} seated · ready`,
    subtitle: `Sitting takes ${buyIn} from your wallet at ${blinds}. Invited friends can still join before you start.`,
    canStart: true,
  };
}

export function groupBotGroups(
  groups: PublicBotGroup[],
  labels?: BotGroupLabels | null,
) {
  const labelRows =
    labels && labels.length > 0 ? labels : [...DEFAULT_BOT_GROUP_LABELS];
  const withLabel = groups.map((g) => ({
    ...g,
    labelId: resolveBotGroupLabelId(g.id, g.name, g.labelId, g.kind),
  }));
  const rows = partitionBotGroupsByLabel(withLabel, labelRows).filter(
    (r) => r.groups.length > 0,
  );
  if (rows.length > 0) return rows;
  return groups.length > 0
    ? [{ label: labelRows[0] ?? { id: 'groups', name: 'Groups' }, groups }]
    : [];
}
