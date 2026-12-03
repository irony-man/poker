import { STAKE_PRESETS, type ContestView, type WalletTrailEntry } from '@poker/protocol';
import type { PublicTableSummary } from '@/lib/api';

/** Seats a new player lands into when matchmaking has no open table yet (QuickMatchPanel default). */
export const DEFAULT_PUBLIC_MAX_SEATS = 6;

export type LiveStakeRow = {
  stakeId: string;
  label: string;
  smallBlind: number;
  bigBlind: number;
  /** Fixed buy-in of the stake preset. */
  buyIn: number;
  /** Seats taken at the fullest open table of this stake (what Sit down joins); null if unknown. */
  seated: number | null;
  maxSeats: number;
  openTables: number | null;
};

/** One Live-now row per public stake; seat counts only when the table list has loaded. */
export function liveStakeRows(tables: readonly PublicTableSummary[] | null): LiveStakeRow[] {
  return STAKE_PRESETS.map((stake) => {
    if (!tables) {
      return {
        stakeId: stake.id,
        label: stake.label,
        smallBlind: stake.smallBlind,
        bigBlind: stake.bigBlind,
        buyIn: stake.buyIn,
        seated: null,
        maxSeats: DEFAULT_PUBLIC_MAX_SEATS,
        openTables: null,
      };
    }
    let best: { seated: number; max: number } | null = null;
    let open = 0;
    for (const t of tables) {
      if (t.stakeId !== stake.id || t.seatedCount >= t.maxSeats) continue;
      open += 1;
      if (!best || t.seatedCount > best.seated) best = { seated: t.seatedCount, max: t.maxSeats };
    }
    return {
      stakeId: stake.id,
      label: stake.label,
      smallBlind: stake.smallBlind,
      bigBlind: stake.bigBlind,
      buyIn: stake.buyIn,
      seated: best?.seated ?? 0,
      maxSeats: best?.max ?? DEFAULT_PUBLIC_MAX_SEATS,
      openTables: open,
    };
  });
}

export type HomeStats = {
  /** Players seated across public cash tables (not a site-wide online count). */
  seatedAtPublic: number | null;
  openTables: number | null;
  openSeats: number | null;
  contestsLive: number | null;
  contestsOpen: number | null;
};

/** Hero / quick-start numbers. Each is null when its source has not loaded (hide it, never guess). */
export function homeStats(
  tables: readonly PublicTableSummary[] | null,
  contests: readonly ContestView[] | null,
): HomeStats {
  return {
    seatedAtPublic: tables ? tables.reduce((n, t) => n + Math.max(0, t.seatedCount), 0) : null,
    openTables: tables ? tables.filter((t) => t.seatedCount < t.maxSeats).length : null,
    openSeats: tables
      ? tables.reduce((n, t) => n + Math.max(0, t.maxSeats - t.seatedCount), 0)
      : null,
    contestsLive: contests ? contests.filter((c) => c.status === 'running').length : null,
    contestsOpen: contests
      ? contests.filter((c) => c.status === 'running' || c.status === 'registering').length
      : null,
  };
}

export type BankrollWindow = { delta: number; points: { t: number; v: number }[] };

/**
 * Chip balance change and sparkline points over `windowMs`, from the wallet trail.
 * Returns null whenever the start balance can't be known exactly (older pages not loaded,
 * or legacy entries without `balanceAfter`) — the card then hides the delta and chart.
 */
export function bankrollWindow(
  entries: readonly WalletTrailEntry[],
  opts: { now: number; windowMs: number; currentBalance: number | null; complete: boolean },
): BankrollWindow | null {
  const start = opts.now - opts.windowMs;
  const chips = entries
    .filter((e) => e.currency === 'chips')
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt);
  const before = chips.filter((e) => e.createdAt < start);
  const inWindow = chips.filter((e) => e.createdAt >= start && e.createdAt <= opts.now);
  if (inWindow.some((e) => e.balanceAfter == null)) return null;

  let startBalance: number | null = null;
  if (before.length > 0) {
    startBalance = before[before.length - 1].balanceAfter;
  } else if (opts.complete) {
    startBalance =
      inWindow.length > 0
        ? (inWindow[0].balanceAfter as number) - inWindow[0].delta
        : opts.currentBalance;
  }
  if (startBalance == null) return null;

  const end =
    opts.currentBalance ??
    (inWindow.length > 0 ? (inWindow[inWindow.length - 1].balanceAfter as number) : startBalance);
  const points = [
    { t: start, v: startBalance },
    ...inWindow.map((e) => ({ t: e.createdAt, v: e.balanceAfter as number })),
    { t: opts.now, v: end },
  ];
  return { delta: end - startBalance, points };
}

/** SVG path for a sparkline in a w×h box (area + line), or null when there is nothing to draw. */
export function sparklinePaths(
  points: readonly { t: number; v: number }[],
  w: number,
  h: number,
): { line: string; area: string } | null {
  if (points.length < 2) return null;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const vs = points.map((p) => p.v);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  if (t1 <= t0) return null;
  const span = hi - lo || 1;
  const pad = 2;
  const xy = points.map((p) => {
    const x = ((p.t - t0) / (t1 - t0)) * w;
    const y = hi === lo ? h / 2 : pad + (1 - (p.v - lo) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = `M${xy.join(' L')}`;
  return { line, area: `${line} L${w},${h} L0,${h} Z` };
}

/** Pick the singular or plural label for a count (English: exactly 1 is singular). */
export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}
