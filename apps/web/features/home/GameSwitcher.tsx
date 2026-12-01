'use client';

import Link from 'next/link';
import { ShellIcon } from '@/components/ShellIcon';

/** Hold'em is this page. Court Piece is the only other game with a route. */
export function GameSwitcher() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div
        className="inline-flex max-w-full rounded-full bg-brand-soft p-1"
        role="group"
        aria-label="Game"
      >
        <span className="inline-flex items-center gap-2 rounded-full bg-sidebar px-3.5 py-2 text-sm font-semibold text-on-chrome">
          <ShellIcon name="cards" size={16} />
          Hold&apos;em
        </span>
        <Link
          href="/court-piece"
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold text-primary transition hover:bg-panel"
        >
          <ShellIcon name="cards" size={16} />
          Court Piece
        </Link>
      </div>
      <Link
        href="/learn"
        className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-primary"
      >
        <ShellIcon name="help" size={14} />
        New to poker? Learn the basics
      </Link>
    </div>
  );
}
