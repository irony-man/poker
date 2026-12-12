'use client';

import { useEffect, useState } from 'react';
import { MILESTONE_BADGES, milestoneProgress } from '@poker/protocol';
import { fetchMyHandStats, type MyHandStats } from '@/lib/api';
import { cn } from '@/lib/cn';

const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 196;
const PAD_X = 68;
const LOW_Y = 104;
const HIGH_Y = 38;
const NODE_PX = 48;

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
      <path d="M4.5 10.5 8.2 14.2 15.5 6.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FlagIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden>
      <path d="M5 17V3.5m0 0h9.5l-2 3.5 2 3.5H5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <rect x="4.5" y="9" width="11" height="8" rx="2" />
      <path d="M7 9V6.5a3 3 0 0 1 6 0V9" strokeLinecap="round" />
    </svg>
  );
}

function formatShortDate(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function HandsMap({
  handsPlayed,
  sessionToken,
  equippedBadgeId = null,
  savingBadge = false,
  onEquipBadge,
}: {
  handsPlayed: number;
  sessionToken: string;
  equippedBadgeId?: string | null;
  savingBadge?: boolean;
  onEquipBadge?: (badgeId: string | null) => void;
}) {
  const [stats, setStats] = useState<MyHandStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoadingStats(true);
    void fetchMyHandStats(sessionToken)
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch(() => {
        if (!cancelled) setStats(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingStats(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  const progress = milestoneProgress(handsPlayed);
  const stepX = (VIEW_WIDTH - PAD_X * 2) / Math.max(1, MILESTONE_BADGES.length - 1);

  const nodes = MILESTONE_BADGES.map((badge, idx) => ({
    badge,
    x: PAD_X + idx * stepX,
    y: idx % 2 === 0 ? LOW_Y : HIGH_Y,
    unlocked: handsPlayed >= badge.hands,
    isNext: idx === progress.nextIndex,
  }));

  const winPct =
    stats && stats.handsPlayed > 0 ? Math.round((stats.handsWon / stats.handsPlayed) * 100) : null;
  const showdownPct =
    stats && stats.showdownsPlayed > 0
      ? Math.round((stats.showdownsWon / stats.showdownsPlayed) * 100)
      : null;

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-line bg-panel p-5 shadow-elev-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold text-primary">Hands map</h3>
            <p className="mt-0.5 text-sm text-muted">
              Every hand you play moves you along the path. Milestones unlock felts, card backs and
              badges.
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs font-medium text-muted">Hands played</p>
            <p className="mt-0.5 font-display text-2xl font-extrabold tabular-nums text-primary sm:text-3xl">
              {handsPlayed.toLocaleString()}
              {progress.next ? (
                <span className="text-sm font-semibold text-muted">
                  {' '}
                  / {progress.next.hands.toLocaleString()}
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-raised">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sidebar via-mushroom to-brass transition-[width] duration-500"
              style={{ width: `${progress.fillPercent}%` }}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            {progress.next ? (
              <p className="text-muted">
                <span className="font-bold text-primary">
                  {progress.remaining.toLocaleString()}{' '}
                  {progress.remaining === 1 ? 'hand' : 'hands'}
                </span>{' '}
                to unlock <span className="font-bold text-primary">{progress.next.label}</span>
              </p>
            ) : (
              <p className="font-semibold text-primary">All milestones unlocked</p>
            )}
            {progress.afterNext ? (
              <p className="text-muted">
                Next after that: {progress.afterNext.label} at{' '}
                {progress.afterNext.hands.toLocaleString()}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-6 overflow-x-auto pb-2">
          <div
            className="relative mx-auto min-w-[780px] max-w-[960px]"
            style={{ height: VIEW_HEIGHT }}
          >
            <svg
              viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden
            >
              {nodes.slice(0, -1).map((pt, i) => {
                const nextPt = nodes[i + 1]!;
                return (
                  <line
                    key={pt.badge.id}
                    x1={pt.x}
                    y1={pt.y}
                    x2={nextPt.x}
                    y2={nextPt.y}
                    strokeWidth="6"
                    strokeLinecap="round"
                    style={{
                      stroke: pt.unlocked ? 'rgb(var(--sidebar))' : 'rgb(var(--line))',
                      opacity: pt.unlocked ? 1 : 0.7,
                    }}
                  />
                );
              })}
            </svg>

            {nodes.map(({ badge, x, y, unlocked, isNext }) => {
              const isEquipped = equippedBadgeId === badge.id;
              return (
                <div
                  key={badge.id}
                  className="absolute flex -translate-x-1/2 flex-col items-center text-center"
                  style={{ left: `${(x / VIEW_WIDTH) * 100}%`, top: y - NODE_PX / 2, width: 124 }}
                >
                  {unlocked && onEquipBadge ? (
                    <button
                      type="button"
                      disabled={savingBadge}
                      onClick={() => onEquipBadge(isEquipped ? null : badge.id)}
                      aria-pressed={isEquipped}
                      aria-label={`${badge.label} at ${badge.hands.toLocaleString()} hands. ${
                        isEquipped ? 'Equipped. Select to remove.' : 'Select to equip.'
                      }`}
                      title={isEquipped ? 'Remove this badge from your profile' : 'Equip this badge on your profile'}
                      className={cn(
                        'flex h-12 w-12 items-center justify-center rounded-full bg-sidebar text-white shadow-sm transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-panel disabled:opacity-60',
                        isEquipped && 'ring-[3px] ring-brass ring-offset-2 ring-offset-panel',
                      )}
                    >
                      <CheckIcon />
                    </button>
                  ) : unlocked ? (
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sidebar text-white shadow-sm">
                      <CheckIcon />
                    </div>
                  ) : isNext ? (
                    <div
                      className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-sidebar bg-brass text-sidebar ring-4 ring-brass/35"
                      aria-label={`Next milestone: ${badge.label} at ${badge.hands.toLocaleString()} hands`}
                    >
                      <FlagIcon />
                    </div>
                  ) : (
                    <div
                      className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-line bg-panel text-muted"
                      aria-label={`Locked milestone: ${badge.label} at ${badge.hands.toLocaleString()} hands`}
                    >
                      <LockIcon />
                    </div>
                  )}

                  <p className="mt-2 font-display text-xs font-bold tabular-nums text-primary">
                    {badge.hands.toLocaleString()} hands
                  </p>
                  <p className="mt-0.5 text-[11px] leading-tight text-muted">{badge.label}</p>
                  {isEquipped ? (
                    <span className="mt-1 rounded-full bg-brass/25 px-2 py-0.5 text-[10px] font-bold text-primary">
                      Equipped
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {onEquipBadge ? (
          <p className="mt-3 text-center text-xs text-muted">
            Select an unlocked milestone to show its badge on your profile.
          </p>
        ) : null}
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Hands won"
          loading={loadingStats}
          value={stats ? stats.handsWon.toLocaleString() : '—'}
          detail={winPct != null ? `${winPct}% of hands` : 'No hands yet'}
        />
        <StatCard
          label="Showdowns won"
          loading={loadingStats}
          value={showdownPct != null ? `${showdownPct}%` : '—'}
          detail={
            stats && stats.showdownsPlayed > 0
              ? `of ${stats.showdownsPlayed.toLocaleString()} showdowns`
              : 'No showdowns yet'
          }
        />
        <StatCard
          label="Best hand"
          loading={loadingStats}
          value={stats?.bestHand?.handName ?? '—'}
          detail={
            stats?.bestHand
              ? formatShortDate(stats.bestHand.at) || 'Best made hand'
              : 'No made hands yet'
          }
        />
        <StatCard
          label="Favourite table"
          loading={loadingStats}
          value={stats?.favouriteTable?.name ?? '—'}
          detail={
            stats?.favouriteTable
              ? `${stats.favouriteTable.hands.toLocaleString()} ${
                  stats.favouriteTable.hands === 1 ? 'hand' : 'hands'
                }`
              : 'No tables played yet'
          }
        />
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  detail,
  loading,
}: {
  label: string;
  value: string;
  detail: string;
  loading: boolean;
}) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-5 shadow-elev-sm">
      <p className="text-xs font-medium text-muted">{label}</p>
      {loading ? (
        <div className="mt-2 animate-pulse space-y-2" aria-hidden>
          <div className="h-7 w-24 rounded bg-raised" />
          <div className="h-4 w-32 rounded bg-raised" />
        </div>
      ) : (
        <>
          <p className="mt-1 truncate font-display text-2xl font-extrabold tabular-nums text-primary">
            {value}
          </p>
          <p className="mt-1 truncate text-xs text-muted">{detail}</p>
        </>
      )}
    </div>
  );
}
