'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_STAKE_ID, stakeById } from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { listPublicTables, type PublicTableSummary } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatMoneyLabel } from '@/lib/currency';

export type StatusPageKind = 'not-found' | 'server-error';

type StatusCopy = {
  watermark: string;
  eyebrow: string;
  title: string;
  body: string;
  primary: { label: string; href?: string };
  secondary: { label: string; href: string };
  showLiveTable: boolean;
};

const COPY: Record<StatusPageKind, StatusCopy> = {
  'not-found': {
    watermark: '404',
    eyebrow: 'Page not found',
    title: 'This seat’s empty.',
    body: 'The table or page you’re looking for has closed, moved, or never dealt in.',
    primary: { label: 'Back to lobby', href: '/' },
    secondary: { label: 'Find a table', href: '/public' },
    showLiveTable: true,
  },
  'server-error': {
    watermark: '500',
    eyebrow: 'Something went wrong',
    title: 'The deck is being shuffled.',
    body: "We're having trouble reaching the table. Give us a moment to fix the deal.",
    primary: { label: 'Try again' },
    secondary: { label: 'Back to lobby', href: '/' },
    showLiveTable: false,
  },
};

function LiveTableHint() {
  // undefined while loading; null when no live table has an open seat.
  const [table, setTable] = useState<PublicTableSummary | null | undefined>(undefined);

  useEffect(() => {
    void listPublicTables({ silent: true })
      .then((res) => {
        const open = [...(res.tables ?? [])]
          .filter((row) => row.seatedCount < row.maxSeats)
          .sort((a, b) => b.seatedCount - a.seatedCount)[0];
        setTable(open ?? null);
      })
      .catch(() => setTable(null));
  }, []);

  if (table === undefined) return null;

  const host = table?.players?.find((p) => !p.userId.startsWith('bot:')) ?? table?.players?.[0];
  const preset = stakeById(DEFAULT_STAKE_ID);
  if (!table && !preset) return null;

  return (
    <div className="status-live-card">
      {host ? (
        <PlayerAvatar
          avatarId={host.avatarId}
          avatarUrl={host.avatarUrl}
          userId={host.userId || undefined}
          size="md"
          title={host.name}
        />
      ) : (
        <span className="status-live-icon" aria-hidden>
          <ShellIcon name="cards" size={20} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-primary">
          {table ? (
            host ? (
              <>
                <span className="font-bold">{host.name}</span> is at {table.name}
              </>
            ) : (
              <span className="font-bold">{table.name}</span>
            )
          ) : (
            <span className="font-bold">{preset!.label} stakes</span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-muted">
          {table
            ? `${table.seatedCount} of ${table.maxSeats} seats · Blinds ${table.config.smallBlind}/${table.config.bigBlind}`
            : `Blinds ${preset!.smallBlind}/${preset!.bigBlind} · Buy-in ${formatMoneyLabel(preset!.buyIn)}`}
        </span>
      </span>
      <Button
        href={
          table
            ? `/table/${table.tableId}?invite=${encodeURIComponent(table.inviteCode)}`
            : `/public?stake=${encodeURIComponent(preset!.id)}`
        }
        variant="gold"
        size="sm"
        className="status-live-join"
      >
        Join
      </Button>
    </div>
  );
}

function StatusArt({ watermark }: { watermark: string }) {
  return (
    <div className="status-art" aria-hidden>
      <span className="status-watermark">{watermark}</span>
      {/* eslint-disable-next-line @next/next/no-img-element -- static public asset */}
      <img src="/art/art-404.webp" alt="" className="status-art-img" draggable={false} />
    </div>
  );
}

/**
 * Shared 404 / 5xx lobby status layout — copy + CTAs on the left, empty-table art on the right
 * (stacked on mobile with the art panel first, matching design/desktop/25 and mobile/m26).
 */
export function StatusPage({
  kind,
  onPrimary,
  details,
}: {
  kind: StatusPageKind;
  /** Optional override for the primary action (e.g. error boundary `reset`). */
  onPrimary?: () => void;
  /** Optional small detail under the body (digest, etc.). */
  details?: ReactNode;
}) {
  const copy = COPY[kind];

  return (
    <div className="status-page">
      <div className="status-copy">
        <p className="status-eyebrow text-brass-dim">{copy.eyebrow}</p>
        <h1 className="status-title">{copy.title}</h1>
        <p className="status-body">{copy.body}</p>
        {details ? <div className="status-details">{details}</div> : null}

        <div className="status-actions">
          {copy.primary.href && !onPrimary ? (
            <Button href={copy.primary.href} variant="gold" className="status-btn">
              {copy.primary.label}
            </Button>
          ) : (
            <Button type="button" variant="gold" className="status-btn" onClick={onPrimary}>
              {copy.primary.label}
            </Button>
          )}
          <Button href={copy.secondary.href} variant="ghost" className="status-btn status-btn-secondary">
            {copy.secondary.label}
          </Button>
        </div>

        {copy.showLiveTable ? <LiveTableHint /> : null}
      </div>

      <StatusArt watermark={copy.watermark} />
    </div>
  );
}

/** Standalone shell for `global-error` (root layout failed — no AppChrome). */
export function StatusPageStandalone({
  kind,
  onPrimary,
}: {
  kind: StatusPageKind;
  onPrimary?: () => void;
}) {
  return (
    <div className={cn('status-standalone', 'lobby-paper')}>
      <header className="status-standalone-bar">
        <Link href="/" className="font-display text-lg font-bold tracking-tight text-on-chrome">
          POKR
        </Link>
      </header>
      <main className="status-standalone-main">
        <StatusPage kind={kind} onPrimary={onPrimary} />
      </main>
    </div>
  );
}
