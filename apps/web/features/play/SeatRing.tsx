import { PlayerAvatar } from '@/components/PlayerAvatar';
import { cn } from '@/lib/cn';
import { tableColorPreset } from '@/lib/tableColors';

export type SeatMark = 'you' | 'bot' | 'taken' | 'empty';

/** Oval with one dot per seat. Filled dots are seated. Empty dots are open. */
export function SeatRing({
  seats,
  size = 'md',
  you,
  tableColorId,
  className,
}: {
  seats: readonly SeatMark[];
  size?: 'sm' | 'md';
  you?: { userId?: string | null; avatarId?: number | null; avatarUrl?: string | null };
  tableColorId?: number | null;
  className?: string;
}) {
  const n = Math.max(1, Math.min(seats.length, 9));
  const w = size === 'sm' ? 124 : 220;
  const h = size === 'sm' ? 74 : 128;
  const dot = size === 'sm' ? 18 : 26;
  const taken = seats.slice(0, n).filter((s) => s !== 'empty').length;
  const preset = tableColorPreset(tableColorId);

  return (
    <div
      className={cn('relative shrink-0', className)}
      style={{ width: w, height: h }}
      role="img"
      aria-label={`${taken} of ${n} seats filled`}
    >
      <div
        className="absolute inset-x-3 inset-y-2 rounded-full"
        style={{
          backgroundColor: preset.swatch,
          boxShadow: `inset 0 0 0 4px rgb(${preset.feltDeep}), inset 0 0 0 6px rgb(var(--brass) / 0.4)`,
        }}
      />
      {seats.slice(0, n).map((mark, i) => {
        const angle = Math.PI / 2 + (i / n) * Math.PI * 2;
        const rx = (w - dot) / 2 - 1;
        const ry = (h - dot) / 2 - 1;
        const left = w / 2 + Math.cos(angle) * rx - dot / 2;
        const top = h / 2 + Math.sin(angle) * ry - dot / 2;
        const style = { width: dot, height: dot, left, top };
        if (mark === 'empty') {
          return (
            <span
              key={i}
              className="absolute rounded-full border-2 border-dashed border-line-strong bg-panel/80"
              style={style}
            />
          );
        }
        if (mark === 'you' && you) {
          return (
            <span key={i} className="absolute overflow-hidden rounded-full ring-2 ring-panel" style={style}>
              <PlayerAvatar
                userId={you.userId}
                avatarId={you.avatarId}
                avatarUrl={you.avatarUrl}
                size={dot}
                title="You"
              />
            </span>
          );
        }
        return (
          <span
            key={i}
            className={cn(
              'absolute rounded-full ring-2 ring-panel',
              mark === 'bot' ? 'bg-brass' : 'bg-sidebar',
            )}
            style={style}
          />
        );
      })}
    </div>
  );
}
