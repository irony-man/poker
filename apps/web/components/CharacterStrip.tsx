'use client';

import { AVATAR_PRESET_COUNT, AVATAR_LABELS } from '@/lib/avatars';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { cn } from '@/lib/cn';

/** Eight preset characters in a horizontal strip (home guest / marketing). */
export function CharacterStrip({ className }: { className?: string }) {
  return (
    <div
      className={cn('flex flex-wrap items-end justify-start gap-2 sm:gap-3', className)}
      aria-hidden
    >
      {Array.from({ length: AVATAR_PRESET_COUNT }, (_, id) => (
        <AvatarChip key={id} id={id} />
      ))}
    </div>
  );
}

function AvatarChip({ id }: { id: number }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <PlayerAvatar avatarId={id} size="md" ring="white" />
      <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
        {AVATAR_LABELS[id]?.split(' ')[0] ?? ''}
      </span>
    </div>
  );
}