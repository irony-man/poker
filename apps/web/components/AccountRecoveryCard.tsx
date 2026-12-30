'use client';

import { FormEvent, useEffect, useId, useState } from 'react';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import {
  INSTAGRAM_ENABLED,
  InstagramSignInButton,
} from '@/components/InstagramSignInButton';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import {
  exportAccount,
  fetchPrivacy,
  fetchPublicSite,
  linkGoogle,
  listBlocks,
  listSessions,
  logoutAll,
  resetChips,
  resendVerificationEmail,
  setRecoveryEmail,
  unlinkGoogle,
  unlinkInstagram,
  type AuthSessionInfo,
  type MeProfile,
} from '@/lib/api';
import { formatMoneyLabel } from '@/lib/currency';
import { cn } from '@/lib/cn';
import { useToastOnMessage } from '@/lib/useToastOnMessage';

type BusyKind = 'email' | 'resend' | 'google' | 'instagram' | 'logout-all' | 'reset' | 'export';

function sessionLabel(session: AuthSessionInfo): string {
  const ua = session.userAgent ?? '';
  if (/android/i.test(ua)) return 'Pokr app · Android';
  if (/iphone|ipad|ios/i.test(ua)) return 'Pokr app · iOS';
  if (/edg/i.test(ua)) return 'Microsoft Edge';
  if (/chrome/i.test(ua) && !/edg/i.test(ua)) {
    if (/mac/i.test(ua)) return 'Chrome on Mac';
    if (/windows/i.test(ua)) return 'Chrome on Windows';
    if (/linux/i.test(ua)) return 'Chrome on Linux';
    return 'Chrome';
  }
  if (/firefox/i.test(ua)) return 'Firefox';
  if (/safari/i.test(ua)) return 'Safari';
  return ua ? ua.slice(0, 42) : 'This device';
}

function relativeSeen(ms: number, current: boolean): string {
  if (current) return 'Active now';
  const diff = Date.now() - ms;
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function passwordAge(createdAt: number): string {
  const days = Math.max(0, Math.round((Date.now() - createdAt) / 86_400_000));
  if (days < 14) return 'Last changed recently';
  if (days < 60) return `Account opened ${Math.round(days / 7)} weeks ago`;
  return `Account opened ${Math.round(days / 30)} months ago`;
}

/** Profile card: password, recovery email, linked accounts, sessions, and the danger zone. */
export function AccountRecoveryCard({
  profile,
  sessionToken,
  onProfile,
  onSignOut,
  signingOut = false,
}: {
  profile: MeProfile;
  sessionToken: string;
  onProfile: (next: MeProfile) => void;
  onSignOut: () => void;
  signingOut?: boolean;
}) {
  const [email, setEmail] = useState(profile.email ?? '');
  const [busy, setBusy] = useState<BusyKind | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);
  useToastOnMessage(notice, 'success');
  const [sessions, setSessions] = useState<AuthSessionInfo[]>([]);
  const [blocked, setBlocked] = useState(0);
  const [grant, setGrant] = useState<number | null>(null);
  const [visibility, setVisibility] = useState('Everyone');
  const igGradientId = useId().replace(/:/g, '');
  void igGradientId;

  useEffect(() => {
    setEmail(profile.email ?? '');
  }, [profile.email]);

  useEffect(() => {
    void listSessions(sessionToken)
      .then((res) => setSessions(res.sessions ?? []))
      .catch(() => undefined);
    void listBlocks(sessionToken)
      .then((res) => setBlocked(res.players?.length ?? 0))
      .catch(() => undefined);
    void fetchPrivacy(sessionToken)
      .then((privacy) => {
        setVisibility(
          privacy.profileVisibility === 'friends'
            ? 'Friends'
            : privacy.profileVisibility === 'only_me'
              ? 'Only me'
              : 'Everyone',
        );
      })
      .catch(() => undefined);
    void fetchPublicSite()
      .then((site) => {
        if (typeof site.startingChipGrant === 'number' && Number.isFinite(site.startingChipGrant)) {
          setGrant(Math.floor(site.startingChipGrant));
        }
      })
      .catch(() => undefined);
  }, [sessionToken]);

  const emailChanged = email.trim().toLowerCase() !== (profile.email ?? '').toLowerCase();

  async function run(kind: BusyKind, fn: () => Promise<MeProfile>, ok: string) {
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      onProfile(await fn());
      setNotice(ok);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(null);
    }
  }

  function onSaveEmail(e: FormEvent) {
    e.preventDefault();
    const next = email.trim();
    void run(
      'email',
      () => setRecoveryEmail(sessionToken, next),
      `We sent a confirmation link to ${next}. Open it to finish setting up recovery.`,
    );
  }

  const canUnlinkGoogle = profile.hasPassword || profile.instagramLinked;
  const canUnlinkInstagram = profile.hasPassword || profile.googleLinked;
  const showInstagram = INSTAGRAM_ENABLED || profile.instagramLinked;
  const grantLabel = grant != null ? formatMoneyLabel(grant) : null;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm sm:p-6" aria-labelledby="account-security-heading">
          <h2 id="account-security-heading" className="font-display text-lg font-bold text-primary">
            Sign-in methods
          </h2>
          <ul className="mt-2">
            <li className="flex items-center justify-between gap-3 border-b border-line py-3">
              <div>
                <p className="text-sm font-semibold text-primary">Password</p>
                <p className="text-xs text-muted">
                  {profile.hasPassword ? passwordAge(profile.createdAt) : 'No password yet'}
                </p>
              </div>
              <Button href="/change-password" variant="ghost" size="sm">
                {profile.hasPassword ? 'Change' : 'Set'}
              </Button>
            </li>
            <li className="border-b border-line py-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-primary">Recovery email</p>
                  <p className="text-xs text-muted">{profile.email || 'Used only for password resets'}</p>
                </div>
                {profile.email && profile.emailVerified ? (
                  <span className="rounded-full bg-positive/15 px-2.5 py-1 text-xs font-semibold text-positive">
                    Confirmed
                  </span>
                ) : profile.email && !profile.emailVerified && !emailChanged ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy !== null}
                    onClick={() =>
                      void run(
                        'resend',
                        () => resendVerificationEmail(sessionToken),
                        `Sent a new confirmation link to ${profile.email}.`,
                      )
                    }
                  >
                    {busy === 'resend' ? 'Sending…' : 'Resend link'}
                  </Button>
                ) : null}
              </div>
              <form onSubmit={onSaveEmail} className="mt-3 flex flex-col gap-2 sm:flex-row">
                <TextField
                  variant="form"
                  aria-label="Recovery email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  maxLength={254}
                  required
                />
                <Button type="submit" variant="ghost" size="sm" disabled={busy !== null || !email.trim() || !emailChanged}>
                  {busy === 'email' ? 'Saving…' : profile.email ? 'Update' : 'Save'}
                </Button>
              </form>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3">
              <div>
                <p className="text-sm font-semibold text-primary">Google sign-in</p>
                <p className="text-xs text-muted">
                  {profile.googleLinked ? profile.googleEmail ?? 'Connected' : 'Sign in with one tap'}
                </p>
              </div>
              {profile.googleLinked ? (
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-positive/15 px-2.5 py-1 text-xs font-semibold text-positive">
                    Connected
                  </span>
                  {canUnlinkGoogle ? (
                    <Button
                      type="button"
                      variant="dangerQuiet"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void run('google', () => unlinkGoogle(sessionToken), 'Google disconnected.')}
                    >
                      {busy === 'google' ? 'Disconnecting…' : 'Disconnect'}
                    </Button>
                  ) : null}
                </div>
              ) : (
                <div className="w-full sm:w-56">
                  <GoogleSignInButton
                    text="continue_with"
                    disabled={busy !== null}
                    onError={setError}
                    onCredential={(idToken) =>
                      void run('google', () => linkGoogle(sessionToken, idToken), 'Google connected.')
                    }
                  />
                </div>
              )}
            </li>
            {showInstagram ? (
              <li className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-primary">Instagram</p>
                  <p className="text-xs text-muted">Find friends from Instagram</p>
                </div>
                {profile.instagramLinked ? (
                  canUnlinkInstagram ? (
                    <Button
                      type="button"
                      variant="dangerQuiet"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() =>
                        void run('instagram', () => unlinkInstagram(sessionToken), 'Instagram disconnected.')
                      }
                    >
                      {busy === 'instagram' ? 'Disconnecting…' : 'Disconnect'}
                    </Button>
                  ) : (
                    <span className="rounded-full bg-positive/15 px-2.5 py-1 text-xs font-semibold text-positive">
                      Connected
                    </span>
                  )
                ) : INSTAGRAM_ENABLED ? (
                  <InstagramSignInButton
                    intent="link"
                    next="/profile?tab=account"
                    disabled={busy !== null}
                    onError={setError}
                    label="Connect Instagram"
                  />
                ) : null}
              </li>
            ) : null}
          </ul>
        </section>

        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm sm:p-6">
          <h2 className="font-display text-lg font-bold text-primary">Sessions</h2>
          <ul className="mt-2">
            {sessions.length === 0 ? (
              <li className="py-3 text-sm text-muted">This device is signed in.</li>
            ) : (
              sessions.map((session) => (
                <li key={session.id} className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-b-0">
                  <div>
                    <p className="text-sm font-semibold text-primary">
                      {session.current ? `This device · ${sessionLabel(session)}` : sessionLabel(session)}
                    </p>
                    <p className="text-xs text-muted">{session.ip || 'Signed-in device'}</p>
                  </div>
                  <span
                    className={cn(
                      'text-xs font-semibold',
                      session.current ? 'rounded-full bg-positive/15 px-2.5 py-1 text-positive' : 'text-muted',
                    )}
                  >
                    {relativeSeen(session.lastSeenAt, session.current)}
                  </span>
                </li>
              ))
            )}
            <li className="flex items-center justify-between gap-3 pt-3">
              <div>
                <p className="text-sm font-semibold text-primary">Sign out everywhere</p>
                <p className="text-xs text-muted">Ends sessions on all devices</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={signingOut || busy !== null}
                onClick={() => {
                  setBusy('logout-all');
                  setError(null);
                  void logoutAll(sessionToken)
                    .then(() => onSignOut())
                    .catch((err) => {
                      setError(err instanceof Error ? err.message : 'Could not sign out everywhere');
                      setBusy(null);
                    });
                }}
              >
                {busy === 'logout-all' || signingOut ? 'Signing out…' : 'Sign out all'}
              </Button>
            </li>
          </ul>
        </section>
      </div>

      <div className="flex flex-col gap-4">
        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm sm:p-6">
          <h2 className="font-display text-lg font-bold text-primary">Privacy</h2>
          <Button href="/profile/privacy" variant="settingRow" className="mt-3 border-b border-line py-3">
            <span className="font-semibold text-primary">Profile visibility</span>
            <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-primary">{visibility}</span>
          </Button>
          <Button href="/profile/privacy" variant="settingRow" className="border-b border-line py-3">
            <span className="font-semibold text-primary">Blocked players</span>
            <span className="text-xs font-semibold text-brass-dim">
              {blocked} blocked →
            </span>
          </Button>
          <Button href="/profile?tab=notifications" variant="settingRow" className="py-3">
            <span className="font-semibold text-primary">Notification preferences</span>
            <span className="text-xs font-semibold text-brass-dim">Manage →</span>
          </Button>
        </section>

        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm sm:p-6" aria-label="Danger zone">
          <h2 className="font-display text-lg font-bold text-danger">Danger zone</h2>
          <p className="mt-1 text-sm text-muted">These actions take effect immediately.</p>
          <div className="mt-3 flex items-center justify-between gap-3 border-b border-line py-3">
            <div>
              <p className="text-sm font-semibold text-primary">
                {grantLabel ? `Reset chips to ${grantLabel}` : 'Reset chips'}
              </p>
              <p className="text-xs text-muted">Starts your bankroll over</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy !== null}
              onClick={() => {
                setBusy('reset');
                setError(null);
                void resetChips(sessionToken)
                  .then((result) => {
                    setNotice(`Chips reset to ${formatMoneyLabel(result.resetTo)}.`);
                    onProfile({ ...profile, chipBalance: result.balance });
                  })
                  .catch((err) => setError(err instanceof Error ? err.message : 'Could not reset chips'))
                  .finally(() => setBusy(null));
              }}
            >
              {busy === 'reset' ? 'Resetting…' : 'Reset'}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-3 border-b border-line py-3">
            <div>
              <p className="text-sm font-semibold text-primary">Export my data</p>
              <p className="text-xs text-muted">Download a zip of your account</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy !== null}
              onClick={() => {
                setBusy('export');
                void exportAccount(sessionToken)
                  .then((blob) => {
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'pokr-account.zip';
                    a.click();
                    URL.revokeObjectURL(url);
                  })
                  .catch((err) => setError(err instanceof Error ? err.message : 'Could not export account'))
                  .finally(() => setBusy(null));
              }}
            >
              {busy === 'export' ? 'Preparing…' : 'Export'}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-3 py-3">
            <div>
              <p className="text-sm font-semibold text-primary">Delete account</p>
              <p className="text-xs text-muted">Removes your profile, chips and history</p>
            </div>
            <Button href="/profile/delete" variant="danger" size="sm">
              Delete…
            </Button>
          </div>
        </section>
      </div>

    </div>
  );
}
