'use client';

import { formatTurnSeconds, useTurnRemainingMs } from '@/lib/tableLayout';

/** Compact progress strip for the top of the action panel. */
export function MoveTimerStrip({
  endsAt,
  totalMs,
  compact = false,
  tone = 'default',
}: {
  endsAt: number | null | undefined;
  totalMs: number;
  /** Tighter padding for landscape action strip. */
  compact?: boolean;
  /** Felt: thin cream bar for the stacked HUD. */
  tone?: 'default' | 'felt';
}) {
  const remaining = useTurnRemainingMs(endsAt);
  if (!endsAt || remaining <= 0 || totalMs <= 0) return null;

  const pct = Math.min(100, Math.max(0, (remaining / totalMs) * 100));
  const urgent = remaining <= 5000;
  const secs = formatTurnSeconds(remaining);
  const felt = tone === 'felt';

  return (
    <div
      className={
        felt
          ? 'w-full shrink-0 px-4'
          : compact
            ? 'w-full shrink-0 px-1.5 pt-0.5'
            : 'w-full shrink-0 px-2 pt-1'
      }
      aria-label={`Time left ${secs} seconds`}
    >
      <div
        className={`w-full overflow-hidden rounded-full ${
          felt ? 'h-0.5 bg-white/20' : compact ? 'h-1' : 'h-1.5'
        }`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
            urgent ? 'bg-danger' : felt ? 'bg-white' : 'bg-gradient-to-r from-sidebar to-[#5a2a7a]'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function useMoveTimerLabel(endsAt: number | null | undefined): {
  label: string | null;
  urgent: boolean;
} {
  const remaining = useTurnRemainingMs(endsAt);
  if (!endsAt || remaining <= 0) return { label: null, urgent: false };
  return {
    label: `${formatTurnSeconds(remaining)}s`,
    urgent: remaining <= 5000,
  };
}

/** Opponent / non-action turn clock (not shown on your move). */
export function TurnTimerBar({
  endsAt,
  totalMs,
}: {
  endsAt: number | null | undefined;
  totalMs: number;
  /** @deprecated ignored — bar is only for others' turns */
  isMyTurn?: boolean;
}) {
  const remaining = useTurnRemainingMs(endsAt);
  if (!endsAt || remaining <= 0 || totalMs <= 0) return null;

  const pct = Math.min(100, Math.max(0, (remaining / totalMs) * 100));
  const urgent = remaining <= 5000;

  return (
    <div className="hud-panel mx-auto w-full max-w-xl px-4 py-2.5 opacity-70">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <span
          className={`text-[10px] font-display uppercase tracking-[0.2em] ${
            urgent ? 'text-red-300' : 'text-on-chrome/50'
          }`}
        >
          Turn clock
        </span>
        <span
          className={`font-mono text-sm font-bold tabular-nums ${
            urgent ? 'text-red-300' : 'text-on-chrome/80'
          }`}
        >
          {formatTurnSeconds(remaining)}s
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-cream/10">
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
            urgent ? 'bg-red-400' : 'bg-gradient-to-r from-positive to-mushroom'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/** Countdown ring drawn around a seat avatar. `size` is the avatar diameter in px. */
export function SeatTurnRing({
  endsAt,
  totalMs,
  active,
  size = 56,
  showSeconds = true,
}: {
  endsAt: number | null | undefined;
  totalMs: number;
  active: boolean;
  size?: number;
  showSeconds?: boolean;
}) {
  const remaining = useTurnRemainingMs(active ? endsAt : null);
  if (!active || !endsAt || remaining <= 0 || totalMs <= 0) return null;
  const pct = Math.min(1, Math.max(0, remaining / totalMs));
  const urgent = remaining <= Math.min(5000, totalMs * 0.25);
  const stroke = size >= 56 ? 4 : 3;
  const gap = 2;
  const box = size + (stroke + gap) * 2;
  const mid = box / 2;
  const r = size / 2 + gap + stroke / 2;
  const c = 2 * Math.PI * r;
  const dash = c * pct;
  const color = urgent ? '#f87171' : 'rgb(var(--brass, 232 193 90))';

  return (
    <div
      className="pointer-events-none absolute left-1/2 top-1/2 z-[2] -translate-x-1/2 -translate-y-1/2"
      style={{ width: box, height: box }}
      data-seat-timer=""
      aria-hidden
    >
      <svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} className="block overflow-visible">
        <circle cx={mid} cy={mid} r={r} fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth={stroke + 2} />
        <circle cx={mid} cy={mid} r={r} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={stroke} />
        <circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          transform={`rotate(-90 ${mid} ${mid})`}
          className="transition-[stroke-dasharray] duration-100 ease-linear"
        />
      </svg>
      {showSeconds ? (
        <span
          className="absolute -bottom-0.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-black/85 px-1 text-[10px] font-bold leading-none tabular-nums"
          style={{ color, boxShadow: `0 0 0 1.5px ${color}` }}
        >
          {formatTurnSeconds(remaining)}
        </span>
      ) : null}
    </div>
  );
}
