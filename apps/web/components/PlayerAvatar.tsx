'use client';
import { Button } from '@/components/ui/Button';

import { FixedImage } from '@/components/FixedImage';
import type { ReactNode } from 'react';
import {
  AVATAR_LABELS,
  AVATAR_PRESET_COUNT,
  resolveAvatarId,
  resolveAvatarSrc,
} from '@/lib/avatars';
import { cn } from '@/lib/cn';

function isRemoteAvatarSrc(src: string): boolean {
  return src.startsWith('http://') || src.startsWith('https://');
}

/** Named size scale for v3 (numeric `size` still accepted for call sites). */
export const AVATAR_SIZE_PX = {
  xs: 24,
  sm: 32,
  md: 46,
  lg: 72,
  xl: 112,
  '2xl': 180,
} as const;

export type AvatarSizeToken = keyof typeof AVATAR_SIZE_PX;

function resolveSizePx(size: number | AvatarSizeToken): number {
  return typeof size === 'number' ? size : AVATAR_SIZE_PX[size];
}

export function PlayerAvatar({
  avatarId,
  avatarUrl,
  userId,
  size = 48,
  className = '',
  title,
  fill = false,
  ring,
  online,
}: {
  avatarId?: number | null;
  avatarUrl?: string | null;
  userId?: string | null;
  /** Pixel size or named token (xs–2xl). */
  size?: number | AvatarSizeToken;
  className?: string;
  title?: string;
  /** Expand to parent size (parent should set dimensions). */
  fill?: boolean;
  /** White ring (default for ≥ md) or gold ring for “you” / acting seat. */
  ring?: 'white' | 'gold' | 'none';
  /** Show online status dot. */
  online?: boolean;
}) {
  const id = resolveAvatarId(userId, avatarId);
  const src = resolveAvatarSrc({ avatarUrl, avatarId: id, userId });
  const label = title ?? AVATAR_LABELS[id] ?? `Avatar ${id + 1}`;
  const remote = isRemoteAvatarSrc(src);
  const px = resolveSizePx(size);
  const imagePx = fill ? Math.max(px, 96) : px;
  const ringMode = ring ?? (px >= 46 ? 'white' : 'none');

  return (
    <div
      className={cn(
        'relative shrink-0 rounded-full bg-lobby-card',
        fill ? 'h-full w-full' : '',
        ringMode === 'white' && 'avatar-ring-white',
        ringMode === 'gold' && 'avatar-ring-gold',
        className,
      )}
      style={fill ? undefined : { width: px, height: px }}
      title={label}
      aria-hidden={!title}
    >
      <div className="relative h-full w-full overflow-hidden rounded-full">
        {remote ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={title ? label : ''}
            width={imagePx}
            height={imagePx}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover object-center"
            draggable={false}
          />
        ) : (
          <FixedImage
            px={imagePx}
            src={src}
            alt={title ? label : ''}
            width={imagePx}
            height={imagePx}
            loading="lazy"
            className="h-full w-full object-cover object-center"
            draggable={false}
          />
        )}
      </div>
      {online != null ? (
        <span
          className={cn(
            'absolute bottom-0 right-0 rounded-full border-2 border-white',
            online ? 'bg-positive' : 'bg-caption',
          )}
          style={{ width: Math.max(8, Math.round(px * 0.22)), height: Math.max(8, Math.round(px * 0.22)) }}
          aria-hidden
        />
      ) : null}
    </div>
  );
}

/** Overlapping avatar stack (−1/3 overlap). */
export function AvatarStack({
  avatars,
  size = 'sm',
  max = 5,
  className,
}: {
  avatars: {
    avatarId?: number | null;
    avatarUrl?: string | null;
    userId?: string | null;
    title?: string;
  }[];
  size?: number | AvatarSizeToken;
  max?: number;
  className?: string;
}) {
  const px = resolveSizePx(size);
  const shown = avatars.slice(0, max);
  const overlap = Math.round(px / 3);
  return (
    <div className={cn('flex items-center', className)} style={{ paddingLeft: overlap }}>
      {shown.map((a, i) => (
        <div key={a.userId ?? a.avatarId ?? i} style={{ marginLeft: -overlap }} className="relative">
          <PlayerAvatar
            avatarId={a.avatarId}
            avatarUrl={a.avatarUrl}
            userId={a.userId}
            title={a.title}
            size={size}
            ring="white"
          />
        </div>
      ))}
    </div>
  );
}

export function AvatarPicker({
  value,
  onChange,
  onUpload,
  uploading = false,
}: {
  value: number;
  onChange: (id: number) => void;
  onUpload?: (file: File) => void;
  uploading?: boolean;
}) {
  const chip = 40;
  return (
    <div className="w-full max-w-md">
      <span className="hud-label">Profile picture</span>
      <div className="mt-2 flex flex-wrap gap-2">
        {Array.from({ length: AVATAR_PRESET_COUNT }, (_, id) => {
          const selected = value === id;
          return (
            <Button
              variant={selected ? 'choiceSelected' : 'choice'}
              key={id}
              type="button"
              onClick={() => onChange(id)}
              className="size-10 shrink-0 rounded-full p-0.5 sm:size-11"
              aria-label={AVATAR_LABELS[id]}
              aria-pressed={selected}
            >
              <PlayerAvatar avatarId={id} size={chip} />
            </Button>
          );
        })}
      </div>
      {onUpload ? (
        <div className="mt-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-sidebar/20 px-3 py-2 text-sm hover:bg-sidebar/5">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUpload(file);
                e.target.value = '';
              }}
            />
            {uploading ? 'Uploading…' : 'Upload photo'}
          </label>
        </div>
      ) : null}
    </div>
  );
}
