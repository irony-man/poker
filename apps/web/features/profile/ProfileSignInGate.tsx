'use client';

import { useEffect, useId } from 'react';
import { useRouter } from 'next/navigation';
import type { AuthSession } from '@poker/protocol';
import { GoogleAuthPanel } from '@/components/GoogleAuthPanel';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { authHref } from '@/lib/authRedirect';
import { saveAvatarId } from '@/lib/avatars';
import { writeStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';

export function ProfileSignInGate({
  open,
  title,
  summary,
  returnTo,
  onClose,
}: {
  open: boolean;
  title: string;
  summary?: string;
  returnTo: string;
  onClose: () => void;
}) {
  const titleId = useId();
  const router = useRouter();
  const setSession = useSession((s) => s.setSession);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const finish = (session: AuthSession) => {
    const avatarId = session.avatarId ?? 0;
    const stored = { ...session, avatarId };
    setSession(stored);
    writeStoredSession(stored);
    saveAvatarId(avatarId);
    onClose();
    router.replace(returnTo);
    router.refresh();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-overlay/80 p-3 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="surface-card w-full max-w-md p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-caption">Sign in to continue</p>
            <h2 id={titleId} className="mt-1 font-display text-2xl font-bold text-primary">
              {title}
            </h2>
            {summary ? <p className="mt-2 text-sm text-muted">{summary}</p> : null}
          </div>
          <button type="button" className="btn-ghost h-10 w-10 px-0" aria-label="Close" onClick={onClose}>
            <ShellIcon name="close" size={18} />
          </button>
        </div>
        <div className="mt-5 flex flex-col gap-2">
          <Button href={authHref('sign-in', returnTo)}>Sign in</Button>
          <Button variant="ghost" href={authHref('sign-up', returnTo)}>
            Create free account
          </Button>
          <GoogleAuthPanel mode="sign-in" onSession={finish} returnTo={returnTo} />
          <Button variant="ghost" href="/offline">
            Not now — play offline as a guest
          </Button>
        </div>
        <p className="mt-4 text-xs text-muted">Free. Play money only. 18+.</p>
      </div>
    </div>
  );
}
