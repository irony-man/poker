'use client';

import { FormEvent, useEffect, useId, useState, type ReactNode } from 'react';
import { GoogleG, GoogleSignInButton } from '@/components/GoogleSignInButton';
import {
  INSTAGRAM_ENABLED,
  InstagramGlyph,
  InstagramSignInButton,
} from '@/components/InstagramSignInButton';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { StatusChip } from '@/components/ui/StatusChip';
import { TextField } from '@/components/ui/TextField';
import {
  linkGoogle,
  logoutAll,
  resendVerificationEmail,
  setRecoveryEmail,
  unlinkGoogle,
  unlinkInstagram,
  type MeProfile,
} from '@/lib/api';

type BusyKind = 'email' | 'resend' | 'google' | 'instagram' | 'logout-all';

/** Profile card: password, recovery email, linked accounts, and the danger zone. */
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
  const igGradientId = useId().replace(/:/g, '');

  useEffect(() => {
    setEmail(profile.email ?? '');
  }, [profile.email]);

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

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
      <section
        className="rounded-2xl border border-line bg-panel p-5 sm:p-6"
        aria-labelledby="account-security-heading"
      >
        <h3 id="account-security-heading" className="font-display text-lg font-bold text-primary">
          Account &amp; security
        </h3>
        <p className="mt-1 text-sm text-muted">How you sign in, and how to get back in.</p>

        <ul className="mt-2">
          <AccountRow
            icon={<LockIcon />}
            title="Password"
            detail={
              profile.hasPassword
                ? `Sign in with your username @${profile.username} and password.`
                : `You sign in with ${showInstagram ? 'Google or Instagram' : 'Google'} only. Add a password to use your username too.`
            }
            action={
              <Button href="/change-password" variant="ghost" size="sm">
                {profile.hasPassword ? 'Change password' : 'Set password'}
              </Button>
            }
          />

          <AccountRow
            icon={<MailIcon />}
            title="Recovery email"
            detail={
              profile.email
                ? profile.emailVerified
                  ? `${profile.email} · verified`
                  : `${profile.email} · waiting for confirmation`
                : 'Used only for password resets and account recovery.'
            }
            action={
              profile.email && !profile.emailVerified && !emailChanged ? (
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
              ) : null
            }
          >
            <form onSubmit={onSaveEmail} className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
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
              </div>
              <Button
                type="submit"
                variant="ghost"
                size="sm"
                className="min-h-10 shrink-0"
                disabled={busy !== null || !email.trim() || !emailChanged}
              >
                {busy === 'email' ? 'Saving…' : profile.email ? 'Update' : 'Save'}
              </Button>
            </form>
          </AccountRow>

          <AccountRow
            icon={<GoogleG />}
            title="Google sign-in"
            status={
              profile.googleLinked ? <StatusChip tone="positive">Connected</StatusChip> : null
            }
            detail={
              profile.googleLinked
                ? (profile.googleEmail ??
                  'Connected. Your Google email shows here after your next Google sign-in.')
                : 'Sign in with one tap. Your username and progress stay the same.'
            }
            action={
              profile.googleLinked ? null : (
                <div className="w-full sm:w-60">
                  <GoogleSignInButton
                    text="continue_with"
                    disabled={busy !== null}
                    onError={setError}
                    onCredential={(idToken) =>
                      void run('google', () => linkGoogle(sessionToken, idToken), 'Google connected.')
                    }
                  />
                </div>
              )
            }
          >
            {profile.googleLinked && !canUnlinkGoogle ? (
              <p className="mt-2 text-xs text-muted">
                Google is your only way to sign in. Set a password
                {INSTAGRAM_ENABLED ? ' or connect Instagram' : ''} before disconnecting it.
              </p>
            ) : null}
          </AccountRow>

          {showInstagram ? (
            <AccountRow
              icon={<InstagramGlyph gradientId={igGradientId} />}
              title="Instagram"
              status={
                profile.instagramLinked ? <StatusChip tone="positive">Connected</StatusChip> : null
              }
              detail={
                profile.instagramLinked ? (
                  profile.instagramUsername ? (
                    <a
                      href={`https://www.instagram.com/${encodeURIComponent(profile.instagramUsername)}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      @{profile.instagramUsername}
                    </a>
                  ) : (
                    'Connected. Your Instagram handle shows here after your next Instagram sign-in.'
                  )
                ) : (
                  'Sign in with your professional Instagram account.'
                )
              }
              action={
                profile.instagramLinked ? (
                  canUnlinkInstagram ? (
                    <Button
                      type="button"
                      variant="dangerQuiet"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() =>
                        void run(
                          'instagram',
                          () => unlinkInstagram(sessionToken),
                          'Instagram disconnected.',
                        )
                      }
                    >
                      {busy === 'instagram' ? 'Disconnecting…' : 'Disconnect'}
                    </Button>
                  ) : null
                ) : INSTAGRAM_ENABLED ? (
                  <div className="w-full sm:w-60">
                    <InstagramSignInButton
                      intent="link"
                      next="/profile"
                      disabled={busy !== null}
                      onError={setError}
                      label="Connect Instagram"
                    />
                  </div>
                ) : null
              }
            >
              {profile.instagramLinked && !canUnlinkInstagram ? (
                <p className="mt-2 text-xs text-muted">
                  Instagram is your only way to sign in. Set a password or connect Google before
                  disconnecting it.
                </p>
              ) : null}
            </AccountRow>
          ) : null}
        </ul>

        {notice ? (
          <Notice tone="positive" role="status" className="mt-4">
            {notice}
          </Notice>
        ) : null}
        {error ? (
          <Notice tone="danger" role="alert" className="mt-4">
            {error}
          </Notice>
        ) : null}
      </section>

      <aside className="rounded-2xl border border-danger/35 bg-panel p-5" aria-label="Danger zone">
        <div className="flex items-center gap-2 text-danger">
          <ShieldIcon />
          <h3 className="font-display text-base font-bold">Danger zone</h3>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          These actions take effect immediately.
        </p>
        <ul className="mt-2">
          {profile.googleLinked && canUnlinkGoogle ? (
            <li className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-primary">Disconnect Google</p>
                <p className="text-sm text-muted">
                  {profile.hasPassword
                    ? 'Keep signing in with your password.'
                    : 'Keep signing in with Instagram.'}
                </p>
              </div>
              <Button
                type="button"
                variant="dangerQuiet"
                size="sm"
                disabled={busy !== null}
                onClick={() =>
                  void run('google', () => unlinkGoogle(sessionToken), 'Google disconnected.')
                }
              >
                {busy === 'google' ? 'Disconnecting…' : 'Disconnect'}
              </Button>
            </li>
          ) : null}
          <li className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-primary">Sign out everywhere</p>
              <p className="text-sm text-muted">Ends sessions on all devices.</p>
            </div>
            <Button
              type="button"
              variant="dangerQuiet"
              size="sm"
              disabled={signingOut || busy !== null}
              onClick={() => {
                setBusy('logout-all');
                setError(null);
                setMessage(null);
                void logoutAll(sessionToken)
                  .then(() => {
                    onSignOut();
                  })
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
      </aside>
    </div>
  );
}

function AccountRow({
  icon,
  title,
  status,
  detail,
  action,
  children,
}: {
  icon: ReactNode;
  title: string;
  status?: ReactNode;
  detail: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex gap-3.5 border-t border-line py-4 first:border-t-0">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary"
        aria-hidden
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[15px] font-semibold text-primary">{title}</p>
              {status}
            </div>
            <p className="mt-0.5 text-sm text-muted">{detail}</p>
          </div>
          {action ? <div className="flex shrink-0 items-center">{action}</div> : null}
        </div>
        {children}
      </div>
    </li>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 3 5 6v6c0 4.2 2.8 7.2 7 8.5 4.2-1.3 7-4.3 7-8.5V6l-7-3Z" strokeLinejoin="round" />
    </svg>
  );
}
