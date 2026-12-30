'use client';

import { useState } from 'react';
import { isLobbyNavVisible } from '@poker/protocol';
import { ArtImage } from '@/components/ArtImage';
import { HostTableForm } from '@/components/HostTableForm';
import { InvitedTables } from '@/components/InvitedTables';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { ShellIcon } from '@/components/ShellIcon';
import { Button, buttonClass } from '@/components/ui/Button';
import { canShowTestingPages } from '@/lib/adminTestingNav';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { useLobbyNav } from '@/lib/useLobbyNav';
import { usePageHeading } from '@/lib/usePageHeading';
import { useLobbySession } from '@/lib/useLobbySession';
import { useSession } from '@/lib/store';

export default function HostPage() {
  const { signedIn, sessionToken, ensureSession } = useLobbySession();
  const lobbyNav = useLobbyNav();
  const pageHeading = usePageHeading('host');
  const isSuperAdmin = useSession((s) => s.isSuperAdmin);
  const showTesting = canShowTestingPages(isSuperAdmin);
  const hostVisible = showTesting || isLobbyNavVisible(lobbyNav, 'host');
  const joinVisible = showTesting || isLobbyNavVisible(lobbyNav, 'join');
  const [error, setError] = useState<string | null>(null);

  if (!hostVisible) {
    return (
      <LobbyPageShell signedIn={signedIn} requireAuth={false}>
        <p className="text-sm text-muted">Hosting is turned off.</p>
        {joinVisible ? (
          <Button href="/join" variant="textBrass" className="mt-3">
            Join with a code instead
          </Button>
        ) : null}
      </LobbyPageShell>
    );
  }

  return (
    <LobbyPageShell signedIn={signedIn} error={error} requireAuth={false}>
      {!signedIn ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-brass bg-brass-light px-4 py-3 text-[rgb(var(--accent-ink))] md:hidden">
          <div className="flex min-w-0 items-start gap-2.5">
            <ShellIcon name="sparkles" size={18} className="mt-0.5 shrink-0 text-brass-dim" />
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug">Hosting needs a free account</p>
              <p className="mt-0.5 text-xs leading-snug text-[rgb(var(--accent-ink)/0.8)]">
                Set it up now — we&apos;ll keep your settings.
              </p>
            </div>
          </div>
          <Button href={authHref('sign-up', '/host')} variant="ink" size="sm" className="shrink-0 px-3.5">
            Join free
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-5">
        <LobbyFeatured
          heading={pageHeading.heading}
          subtitle={pageHeading.subtitle}
          artSrc="/host-table.webp"
          artAlt="Host a private table for your group"
        />

        <div className="host-page w-full">
          <div className="mb-4">
            <InvitedTables
              sessionToken={sessionToken}
              ensureSession={ensureSession}
              onError={setError}
            />
          </div>
          <HostTableForm sessionToken={sessionToken} ensureSession={ensureSession} onError={setError} />
          {joinVisible ? (
            <Button
              href="/join"
              variant="choiceCard"
              className="mt-4 flex w-full items-center gap-3 px-4 py-3 text-left"
            >
              <ArtImage src="/art/art-join-code.webp" alt="" sizes="56px" className="h-12 w-14 object-contain" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-primary">Have a code?</span>
                <span className="block text-xs text-muted">Join a friend&apos;s table</span>
              </span>
              <span className={cn(buttonClass('gold', 'sm'), 'pointer-events-none shrink-0 px-3')}>
                Join
              </span>
            </Button>
          ) : null}
        </div>
      </div>
    </LobbyPageShell>
  );
}
