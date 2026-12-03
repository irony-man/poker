'use client';

import { PlayingCard } from '@/components/PlayingCard';
import { ShellIcon } from '@/components/ShellIcon';
import { StatusChip } from '@/components/ui/StatusChip';
import { formatHandWhen } from '@/features/progress/playedHand';
import { handEnding, viewerMoney, type AnalysisHandRow } from './analysisHand';
import { SignedChips } from './SignedChips';

/** One hand in the table overview. Opens the hand detail. */
export function HandAnalysisCard({
  hand,
  handNumber,
  userId,
  review,
  onOpen,
}: {
  hand: AnalysisHandRow;
  handNumber: number;
  userId: string;
  review?: string | null;
  onOpen: () => void;
}) {
  const { played } = hand;
  const when = formatHandWhen(played.startedAt);
  const ending = handEnding(hand.result, userId);
  const money = viewerMoney(hand.result, userId);
  const won = played.won;
  const resultLabel = won ? 'You won' : played.winnerName ? `${played.winnerName} won` : 'Hand complete';
  const handName = played.handName && played.handName !== 'Uncontested' ? played.handName : null;

  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 px-3 py-3 text-left transition hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar/40 sm:px-4"
      >
        <div className="flex shrink-0 gap-0.5">
          <PlayingCard code={played.holeCards?.[0]} faceDown={!played.holeCards} size="xs" dealDelay={0} />
          <PlayingCard code={played.holeCards?.[1]} faceDown={!played.holeCards} size="xs" dealDelay={0} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-primary">
            <span className="mr-2 font-mono text-xs font-semibold text-muted">#{handNumber}</span>
            <span className={won ? 'text-positive' : money && money.net < 0 ? 'text-danger' : 'text-primary'}>
              {resultLabel}
            </span>
            {handName ? <span className="font-medium text-muted"> · {handName}</span> : null}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted">
            {when || 'Unknown time'} · {ending.note}
          </p>
        </div>
        {review ? (
          <StatusChip tone="brass" className="hidden shrink-0 sm:inline-flex">
            Key hand
          </StatusChip>
        ) : null}
        {money ? <SignedChips amount={money.net} className="shrink-0 text-sm" /> : null}
        <ShellIcon name="chevron-right" size={16} className="shrink-0 text-muted" />
      </button>
    </li>
  );
}
