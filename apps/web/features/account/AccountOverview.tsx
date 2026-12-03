'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { fetchWalletTrail } from '@/lib/api';
import { KEYBOARD_SHORTCUT_ACTION_IDS, type KeyboardShortcuts } from '@/lib/keyboardShortcuts';
import { tableColorPreset } from '@/lib/tableColors';
import type { UiTheme } from '@/lib/uiTheme';
import {
  walletBalanceSeries,
  walletRangeSince,
  walletRangeSummary,
} from '@/lib/walletTrail';

const LOOK_LABEL: Record<UiTheme, string> = {
  v1: 'Classic',
  v2: 'Arcade',
  v3: 'Glass',
};

export function AccountOverview({
  sessionToken,
  chipBalance,
  handsPlayed,
  look,
  tableColorId,
  shortcuts,
  onOpen,
}: {
  sessionToken: string;
  chipBalance: number;
  handsPlayed: number;
  look: UiTheme;
  tableColorId: number;
  shortcuts: KeyboardShortcuts;
  onOpen: (tab: 'wallet' | 'hands' | 'theme' | 'shortcuts') => void;
}) {
  const walletLine = useWalletLine(sessionToken, chipBalance);
  const keysSet = KEYBOARD_SHORTCUT_ACTION_IDS.filter((id) => shortcuts[id]?.trim()).length;
  const felt = tableColorPreset(tableColorId).label;

  return (
    <div className="flex flex-col gap-4">
      <h3 className="font-display text-base font-bold text-primary">Quick links</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <QuickLink
          title="Wallet"
          detail={walletLine}
          onClick={() => onOpen('wallet')}
          icon={<WalletIcon />}
        />
        <QuickLink
          title="Hands map"
          detail={
            handsPlayed > 0
              ? `${handsPlayed.toLocaleString()} hands played`
              : 'No hands played yet'
          }
          onClick={() => onOpen('hands')}
          icon={<MapIcon />}
        />
        <QuickLink
          title="Theme"
          detail={`${LOOK_LABEL[look]} · ${felt}`}
          onClick={() => onOpen('theme')}
          icon={<PaletteIcon />}
        />
        <QuickLink
          title="Shortcuts"
          detail={`${keysSet} ${keysSet === 1 ? 'key' : 'keys'} set`}
          onClick={() => onOpen('shortcuts')}
          icon={<KeysIcon />}
        />
      </div>
      <Button href="/play" variant="ghost" size="sm" className="self-start">
        Host a table
      </Button>
    </div>
  );
}

function QuickLink({
  title,
  detail,
  onClick,
  icon,
}: {
  title: string;
  detail: string;
  onClick: () => void;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-start gap-2.5 rounded-2xl border border-line bg-panel p-5 text-left transition hover:border-line-strong"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-primary">
        {icon}
      </span>
      <span className="font-display text-base font-bold text-primary">{title}</span>
      <span className="text-sm text-muted">{detail}</span>
    </button>
  );
}

function useWalletLine(sessionToken: string, chipBalance: number): string {
  const [line, setLine] = useState('Chip and Whuffie history');

  useEffect(() => {
    let cancelled = false;
    void fetchWalletTrail(sessionToken, { currency: 'chips', limit: 100 }, { silent: true })
      .then((page) => {
        if (cancelled) return;
        const entries = page.entries ?? [];
        if (entries.length === 0) {
          setLine('No chip changes yet');
          return;
        }
        const now = Date.now();
        const since = walletRangeSince('90d', now);
        const oldest = entries[entries.length - 1];
        const covers =
          page.nextCursor == null ||
          since == null ||
          (oldest != null && oldest.createdAt <= since);
        if (!covers) {
          setLine('Open the wallet for the full trail');
          return;
        }
        const changes = entries.filter(
          (entry) =>
            entry.reason !== 'opening_balance' &&
            entry.delta !== 0 &&
            (since == null || entry.createdAt >= since),
        );
        if (changes.length === 0) {
          setLine('No chip changes in 90 days');
          return;
        }
        const series = walletBalanceSeries(entries, chipBalance);
        const summary = walletRangeSummary(series, {
          since,
          now,
          currentBalance: chipBalance,
        });
        if (!summary) {
          setLine('No chip changes in 90 days');
          return;
        }
        setLine(`${signed(summary.change)} in 90 days`);
      })
      .catch(() => {
        if (!cancelled) setLine('Open the wallet for chip history');
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken, chipBalance]);

  return line;
}

function signed(n: number): string {
  const abs = Math.abs(Math.trunc(n)).toLocaleString();
  if (n > 0) return `+${abs}`;
  if (n < 0) return `−${abs}`;
  return '0';
}

function WalletIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MapIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z" strokeLinejoin="round" />
      <path d="M9 3v15M15 6v15" />
    </svg>
  );
}

function PaletteIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1 0-4h.5A4.5 4.5 0 0 0 17 7.5 4.5 4.5 0 0 0 12 3Z" strokeLinejoin="round" />
      <circle cx="7.5" cy="10.5" r="0.8" fill="currentColor" />
      <circle cx="10" cy="7.5" r="0.8" fill="currentColor" />
      <circle cx="14" cy="7.5" r="0.8" fill="currentColor" />
    </svg>
  );
}

function KeysIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h.01M12 14h.01M16 14h.01" strokeLinecap="round" />
    </svg>
  );
}
