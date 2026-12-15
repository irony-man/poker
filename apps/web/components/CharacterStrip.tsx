'use client';

import { AVATAR_PRESET_COUNT } from '@/lib/avatars';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { cn } from '@/lib/cn';

/** Eight preset characters in a horizontal strip (home guest / marketing). */
export function CharacterStrip({ className }: { className?: string }) {
  return (
    <div
      className={cn('flex flex-wrap items-center justify-start gap-2 sm:gap-2.5', className)}
      aria-hidden
    >
      {Array.from({ length: AVATAR_PRESET_COUNT }, (_, id) => (
        <PlayerAvatar key={id} avatarId={id} size="md" ring="white" />
      ))}
    </div>
  );
}