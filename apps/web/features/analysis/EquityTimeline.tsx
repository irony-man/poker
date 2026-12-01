'use client';

import type { AnalysisStreet, HandAnalysis, StreetSnapshot } from '@poker/engine';
import { STREET_LABEL } from './analysisHand';

export function formatPct(pct: number | null): string {
  if (pct === null) return '—';
  return `${pct >= 10 || pct === 0 ? Math.round(pct) : pct.toFixed(1)}%`;
}

function viewerOf(street: StreetSnapshot) {
  return street.players.find((p) => p.isViewer);
}

function bestOpponentPct(street: StreetSnapshot): number | null {
  let best: number | null = null;
  for (const p of street.players) {
    if (p.isViewer || p.winPct === null) continue;
    if (best === null || p.winPct > best) best = p.winPct;
  }
  return best;
}

export type EquitySwing = { street: AnalysisStreet; from: number; to: number };

/** Largest change in the viewer's win chance between consecutive streets. */
export function biggestSwing(analysis: HandAnalysis): EquitySwing | null {
  let best: EquitySwing | null = null;
  for (let i = 1; i < analysis.streets.length; i++) {
    const prev = viewerOf(analysis.streets[i - 1]!)?.winPct;
    const next = viewerOf(analysis.streets[i]!)?.winPct;
    if (prev == null || next == null) continue;
    if (!best || Math.abs(next - prev) > Math.abs(best.to - best.from)) {
      best = { street: analysis.streets[i]!.street, from: prev, to: next };
    }
  }
  return best && Math.abs(best.to - best.from) >= 5 ? best : null;
}

export function EquityTimeline({
  analysis,
  activeStreet,
  onStreet,
}: {
  analysis: HandAnalysis;
  activeStreet?: AnalysisStreet | 'showdown';
  onStreet?: (street: AnalysisStreet) => void;
}) {
  const streets = analysis.streets;
  const swing = biggestSwing(analysis);
  const w = 640;
  const h = 168;
  const padX = 36;
  const padTop = 22;
  const padBottom = 28;
  const plotH = h - padTop - padBottom;
  const step = streets.length > 1 ? (w - padX * 2) / (streets.length - 1) : 0;
  const x = (i: number) => (streets.length > 1 ? padX + i * step : w / 2);
  const y = (pct: number) => padTop + plotH * (1 - pct / 100);
  const activeIndex = streets.findIndex((s) => s.street === activeStreet);

  const series = (pick: (s: StreetSnapshot) => number | null | undefined) => {
    const pts: { i: number; pct: number }[] = [];
    streets.forEach((s, i) => {
      const pct = pick(s);
      if (pct != null) pts.push({ i, pct });
    });
    return pts;
  };
  const hero = series((s) => viewerOf(s)?.winPct);
  const villain = series(bestOpponentPct);
  const path = (pts: { i: number; pct: number }[]) =>
    pts.map((p, k) => `${k === 0 ? 'M' : 'L'} ${x(p.i)} ${y(p.pct)}`).join(' ');

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <p className="text-sm font-semibold text-primary">Win chance</p>
          {swing ? (
            <p className={`text-xs font-semibold ${swing.to >= swing.from ? 'text-positive' : 'text-danger'}`}>
              {STREET_LABEL[swing.street]} moved you from {formatPct(swing.from)} to {formatPct(swing.to)}
            </p>
          ) : (
            <p className="text-xs text-muted">Your share of the pot on each street.</p>
          )}
        </div>
        <p className="flex items-center gap-3 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-sidebar" />
            You
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t border-dashed border-muted" />
            Best opponent
          </span>
        </p>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto max-h-52 w-full" role="img" aria-label="Your win chance on each street">
        {activeIndex >= 0 ? (
          <rect
            x={streets.length > 1 ? x(activeIndex) - step / 2 : padX}
            y={padTop}
            width={streets.length > 1 ? step : w - padX * 2}
            height={plotH}
            fill="rgb(var(--sidebar) / 0.08)"
          />
        ) : null}
        {[0, 50, 100].map((g) => (
          <g key={g}>
            <line
              x1={padX}
              x2={w - padX}
              y1={y(g)}
              y2={y(g)}
              stroke="rgb(var(--text-muted) / 0.35)"
              strokeDasharray={g === 50 ? '3 4' : undefined}
            />
          </g>
        ))}
        {villain.length > 1 ? (
          <path d={path(villain)} fill="none" stroke="rgb(var(--text-muted))" strokeWidth="2" strokeDasharray="4 4" />
        ) : null}
        {hero.length > 1 ? <path d={path(hero)} fill="none" stroke="rgb(var(--sidebar))" strokeWidth="2.5" /> : null}
        {hero.map((p) => (
          <g key={p.i}>
            <circle cx={x(p.i)} cy={y(p.pct)} r="4" fill="rgb(var(--sidebar))" />
            <text x={x(p.i)} y={y(p.pct) - 8} fontSize="11" fontWeight="700" textAnchor="middle" fill="rgb(var(--text-primary))">
              {formatPct(p.pct)}
            </text>
          </g>
        ))}
        {streets.map((s, i) => (
          <text
            key={s.street}
            x={x(i)}
            y={h - 8}
            fontSize="11"
            textAnchor="middle"
            fill="rgb(var(--text-muted))"
          >
            {STREET_LABEL[s.street]}
          </text>
        ))}
        {onStreet
          ? streets.map((s, i) => (
              <rect
                key={`hit-${s.street}`}
                x={streets.length > 1 ? x(i) - step / 2 : 0}
                y={0}
                width={streets.length > 1 ? step : w}
                height={h}
                fill="transparent"
                className="cursor-pointer"
                onClick={() => onStreet(s.street)}
              >
                <title>{STREET_LABEL[s.street]}</title>
              </rect>
            ))
          : null}
      </svg>
      {onStreet ? <p className="text-xs text-muted">Tap a street to jump the replayer there.</p> : null}
    </div>
  );
}
