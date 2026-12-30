'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { AvatarPicker, PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { fetchMe, requestAvatarUploadUrl, updateMe, type MeProfile } from '@/lib/api';
import { saveAvatarId } from '@/lib/avatars';
import { formatMoneyLabel } from '@/lib/currency';
import { optimizeImageFile } from '@/lib/optimizeUploadImage';
import { useLobbySession } from '@/lib/useLobbySession';
import { useSession } from '@/lib/store';
import { useToastOnMessage } from '@/lib/useToastOnMessage';

export default function ProfileEditPage() {
  const router = useRouter();
  const { authReady, signedIn, sessionToken } = useLobbySession();
  const setAvatarId = useSession((s) => s.setAvatarId);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [tableNickname, setTableNickname] = useState('');
  const [avatarId, setAvatar] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);

  useEffect(() => {
    if (!sessionToken) return;
    void fetchMe(sessionToken).then((me) => {
      setProfile(me);
      setDisplayName(me.name);
      setUsername(me.username);
      setCity(me.city ?? '');
      setBio(me.bio ?? '');
      setTableNickname(me.tableNickname ?? '');
      setAvatar(me.avatarId);
    });
  }, [sessionToken]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!sessionToken) return;
    setBusy(true);
    setError(null);
    try {
      await updateMe(sessionToken, {
        displayName,
        username,
        city: city.trim() || null,
        bio: bio.trim() || null,
        tableNickname: tableNickname.trim() || null,
        avatarId,
      }, { silent: true });
      saveAvatarId(avatarId);
      setAvatarId(avatarId);
      router.push('/profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile');
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    if (!sessionToken) return;
    setBusy(true);
    try {
      const optimized = await optimizeImageFile(file, 'avatar');
      const { uploadUrl, publicUrl } = await requestAvatarUploadUrl(sessionToken, {
        contentType: optimized.contentType,
        contentLength: optimized.contentLength,
      }, { silent: true });
      await fetch(uploadUrl, {
        method: 'PUT',
        body: optimized.blob,
        headers: { 'Content-Type': optimized.contentType },
      });
      const me = await updateMe(sessionToken, { avatarUrl: publicUrl }, { silent: true });
      setProfile(me);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload photo');
    } finally {
      setBusy(false);
    }
  }

  if (!authReady) return <PageSkeleton variant="form" label="Loading…" />;

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div>
          <Button href="/profile" variant="text">
            ← Back to profile
          </Button>
          <div className="mt-3 flex items-center justify-between lg:hidden">
            <h1 className="font-display text-xl font-bold text-primary">Edit profile</h1>
            <Button type="submit" form="profile-edit-form" variant="gold" size="sm">
              Save
            </Button>
          </div>
          <h1 className="mt-4 font-display text-[40px] font-bold leading-none text-primary">
            How the table sees you
          </h1>
          <div className="mt-8 flex flex-col items-start gap-3">
            <PlayerAvatar
              avatarId={avatarId}
              avatarUrl={profile?.avatarUrl}
              userId={profile?.id}
              size="2xl"
              ring="gold"
            />
            <label className="inline-flex cursor-pointer rounded-full bg-chrome px-4 py-2 text-sm font-semibold text-on-chrome">
              Upload a photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void upload(file);
                }}
              />
            </label>
          </div>
          <p className="mt-8 text-xs font-bold uppercase tracking-wide text-muted">Pick a character</p>
          <div className="mt-3">
            <AvatarPicker value={avatarId} onChange={setAvatar} />
          </div>
        </div>
        <form id="profile-edit-form" onSubmit={(e) => void onSubmit(e)} className="rounded-[24px] border border-line bg-white p-6 shadow-elev-sm">
          <h2 className="font-display text-xl font-bold text-primary">Your details</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <TextField label="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            <TextField label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </div>
          <div className="mt-4">
            <TextField label="City" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div className="mt-4">
            <TextField label="Bio" value={bio} onChange={(e) => setBio(e.target.value)} />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <TextField label="Profile badge" value={profile ? `${formatMoneyLabel(profile.handsPlayed)} hands` : ''} readOnly />
            <TextField label="Table nickname" value={tableNickname} onChange={(e) => setTableNickname(e.target.value)} />
          </div>
          <p className="mt-5 text-xs font-bold uppercase tracking-wide text-muted">Preview at the table</p>
          <div className="mt-2 flex items-center gap-3 rounded-full bg-raised px-4 py-3">
            <PlayerAvatar avatarId={avatarId} avatarUrl={profile?.avatarUrl} userId={profile?.id} size="md" />
            <span className="rounded-xl bg-chrome px-3 py-1 text-sm font-semibold text-on-chrome">
              {tableNickname || displayName || 'You'} · {formatMoneyLabel(profile?.chipBalance ?? 0)}
            </span>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => router.push('/profile')}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" disabled={busy}>
              {busy ? 'Saving…' : 'Save profile'}
            </Button>
          </div>
        </form>
      </div>
    </LobbyPageShell>
  );
}
