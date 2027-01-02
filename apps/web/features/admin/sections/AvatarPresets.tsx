import { Button } from '@/components/ui/Button';
import { FORM_LABEL_CLASS, TextField } from '@/components/ui/TextField';
import type { AvatarPresetsConfig } from '@/lib/api';
import { resolvePublicImage } from '@/lib/assets';
import { AVATAR_LABELS, AVATAR_PRESET_COUNT, DEFAULT_AVATAR_PRESET_URLS } from '@/lib/avatars';
import { ADMIN_SAVE_BTN, AdminInset, SaveBar, Section, Subhead } from '../ui';

export function AvatarPresetsSection({
  avatarPresets,
  busy,
  busyKey,
  imageUploadDisabled,
  uploadingAvatarPresetIndex,
  onAvatarPresetUrl,
  onAvatarPresetUpload,
  onSave,
}: {
  avatarPresets: AvatarPresetsConfig;
  busy: boolean;
  busyKey: string | null;
  imageUploadDisabled: boolean;
  uploadingAvatarPresetIndex: number | null;
  onAvatarPresetUrl: (index: number, value: string) => void;
  onAvatarPresetUpload: (index: number) => void;
  onSave: () => void;
}) {
  return (
    <Section
      title="Profile picture presets"
      description="Eight choices on sign-up and profile. Site-wide by index — not Classic vs Arcade."
    >
      <div className="space-y-3">
        <Subhead>Presets</Subhead>
        <div className="grid gap-3">
          {Array.from({ length: AVATAR_PRESET_COUNT }, (_, index) => {
            const url = avatarPresets.urls[index] ?? DEFAULT_AVATAR_PRESET_URLS[index] ?? '';
            const preview = url.trim() ? resolvePublicImage(url.trim()) : '';
            const uploading = uploadingAvatarPresetIndex === index;
            return (
              <AdminInset
                key={index}
                className="grid gap-2 sm:grid-cols-[auto_6rem_1fr_auto] sm:items-end"
              >
                <div
                  className="relative size-11 shrink-0 overflow-hidden rounded-full bg-raised"
                  title={AVATAR_LABELS[index]}
                >
                  {preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt=""
                      className="h-full w-full object-cover object-center"
                    />
                  ) : null}
                </div>
                <div>
                  <span className={FORM_LABEL_CLASS}>{AVATAR_LABELS[index]}</span>
                  <span className="mt-1 block font-mono text-[11px] text-muted">#{index}</span>
                </div>
                <TextField
                  type="text"
                  value={url}
                  placeholder={DEFAULT_AVATAR_PRESET_URLS[index]}
                  onChange={(e) => onAvatarPresetUrl(index, e.target.value)}
                  className="font-mono text-xs"
                  maxLength={512}
                />
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy || uploading || imageUploadDisabled}
                  onClick={() => onAvatarPresetUpload(index)}
                  className="min-h-11 px-4 text-xs"
                >
                  {uploading ? 'Uploading…' : 'Upload'}
                </Button>
              </AdminInset>
            );
          })}
        </div>
        <SaveBar hint="Upload or paste paths/URLs, then save. Players see updates after refresh or window focus.">
          <Button type="button" disabled={busy} className={ADMIN_SAVE_BTN} onClick={onSave}>
            {busyKey === 'avatar-presets' ? 'Saving…' : 'Save profile presets'}
          </Button>
        </SaveBar>
      </div>
    </Section>
  );
}
