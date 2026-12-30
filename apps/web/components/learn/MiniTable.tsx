import { PlayingCard } from '@/components/PlayingCard';
import { sortCards } from '@/lib/sortCards';
import { cn } from '@/lib/cn';

function Seat({
  className,
  label,
  cards,
  faceDown,
}: {
  className: string;
  label: string;
  cards?: string[];
  faceDown?: boolean;
}) {
  return (
    <div className={cn('absolute flex flex-col items-center gap-1', className)}>
      {cards && cards.length > 0 ? (
        <div className="flex gap-0.5">
          {sortCards(cards).map((code) => (
            <PlayingCard key={code} code={faceDown ? undefined : code} faceDown={faceDown} size="xs" />
          ))}
        </div>
      ) : null}
      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-cream/40 bg-chrome text-[10px] font-semibold text-cream">
        {label}
      </span>
    </div>
  );
}

/** Static lesson table. Pots and stacks drawn here are the script, not a live game. */
export function MiniTable({
  board = [],
  pot,
  hero,
  villain,
  showBlinds = false,
  tag,
  tagTone = 'gold',
  compact = false,
}: {
  board?: readonly string[];
  pot?: number;
  hero?: { cards: readonly string[]; faceDown?: boolean };
  villain?: { cards: readonly string[]; faceDown?: boolean };
  showBlinds?: boolean;
  tag?: string;
  tagTone?: 'gold' | 'dark' | 'danger';
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'relative mx-auto w-full rounded-[999px] border-4 border-felt-edge bg-felt shadow-felt',
        compact ? 'aspect-[5/3] max-w-sm' : 'aspect-[2/1] max-w-xl',
      )}
    >
      <Seat className="left-3 top-1/2 -translate-y-1/2" label="L" />
      <Seat className="right-3 top-1/2 -translate-y-1/2" label="R" />
      <Seat
        className="left-1/2 top-2 -translate-x-1/2"
        label="A"
        cards={villain ? [...villain.cards] : undefined}
        faceDown={villain?.faceDown}
      />
      <Seat
        className="bottom-2 left-1/2 -translate-x-1/2"
        label="Y"
        cards={hero ? [...hero.cards] : undefined}
        faceDown={hero?.faceDown}
      />

      <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1">
        {board.length > 0 ? (
          <div className="flex gap-0.5">
            {board.map((code) => (
              <PlayingCard key={code} code={code} size="xs" />
            ))}
          </div>
        ) : (
          <div className="flex gap-1" aria-hidden>
            {Array.from({ length: 5 }).map((_, i) => (
              <span key={i} className="h-8 w-6 rounded-sm border border-dashed border-cream/30" />
            ))}
          </div>
        )}
        {pot != null ? (
          <span className="rounded-full bg-chrome px-2 py-0.5 text-[11px] font-bold text-cream">
            Pot {pot}
          </span>
        ) : null}
        {showBlinds ? (
          <span className="text-[11px] font-semibold text-cream">SB 5 · BB 10</span>
        ) : null}
        {tag ? (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-bold',
              tagTone === 'danger' && 'bg-danger text-cream',
              tagTone === 'dark' && 'bg-chrome text-cream',
              tagTone === 'gold' && 'bg-brass text-chrome',
            )}
          >
            {tag}
          </span>
        ) : null}
      </div>
    </div>
  );
}
