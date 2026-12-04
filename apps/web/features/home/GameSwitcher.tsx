'use client';

import Link from 'next/link';
import { isGameVisible, isLobbyNavVisible } from '@poker/protocol';
import { ShellIcon } from '@/components/ShellIcon';
import { useGameCatalog, useLobbyNav } from '@/lib/useLobbyNav';

/** Hold'em is this page. Court Piece and Learn follow Admin → Sidebar. */
export function GameSwitcher() {
  const courtPieceVisible = isGameVisible(useGameCatalog(), 'court-piece');
  const learnVisible = isLobbyNavVisible(useLobbyNav(), 'learn');
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <div
        className="inline-flex max-w-full flex-wrap rounded-full bg-brand-soft p-1"
        role="group"
        aria-label="Game"
      >
        <span className="inline-flex items-center gap-2 rounded-full bg-sidebar px-3.5 py-2 text-sm font-semibold text-on-chrome">
          <ShellIcon name="cards" size={16} />
          Hold&apos;em
        </span>
        {courtPieceVisible ? (
          <Link
            href="/court-piece"
            className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold text-primary transition hover:bg-panel"
          >
            <ShellIcon name="cards" size={16} />
            Court Piece
          </Link>
        ) : null}
      </div>
      {learnVisible ? (
        <Link
          href="/learn"
          className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-primary"
        >
          <ShellIcon name="help" size={14} className="shrink-0" />
          <span className="min-w-0 truncate">New to poker? Learn the basics</span>
        </Link>
      ) : null}
    </div>
  );
}
