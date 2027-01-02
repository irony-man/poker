'use client';

import { isGameVisible, isLobbyNavVisible } from '@poker/protocol';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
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
        <Button variant="segmentSelected" type="button" className="gap-2" aria-pressed="true">
          <ShellIcon name="cards" size={16} />
          Hold&apos;em
        </Button>
        {courtPieceVisible ? (
          <Button href="/court-piece" variant="segment" className="gap-2">
            <ShellIcon name="cards" size={16} />
            Court Piece
          </Button>
        ) : null}
      </div>
      {learnVisible ? (
        <Button href="/learn" variant="soft" size="sm" className="max-w-full gap-1.5 px-3">
          <ShellIcon name="help" size={14} className="shrink-0" />
          <span className="min-w-0 truncate">New to poker? Learn the basics</span>
        </Button>
      ) : null}
    </div>
  );
}
