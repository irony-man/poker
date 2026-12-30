'use client';

import { useState } from 'react';
import { isLobbyNavVisible } from '@poker/protocol';
import { ArtImage } from '@/components/ArtImage';
import { JoinTableForm } from '@/components/JoinTableForm';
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

export default function JoinPage() {
  const { signedIn, ensureSession } = useLobbySession();
  const lobbyNav = useLobbyNav();
  const pageHeading = usePageHeading('join');
  const isSuperAdmin = useSession((s) => s.isSuperAdmin);
  const showTesting = canShowTestingPages(isSuperAdmin);
  const hostVisible = showTesting || isLobbyNavVisible(lobbyNav, 'host');
  const joinVisible = showTesting || isLobbyNavVisible(lobbyNav, 'join');
  const [error, setError] = useState<string | null>(null);

  if (!joinVisible) {
    return (
      <LobbyPageShell signedIn={signedIn} requireAuth={false}>
        <p className="text-sm text-muted">Joining with a code is turned off.</p>
        {hostVisible ? (
          <Button href="/host" variant="textBrass" className="mt-3">
            Host a table instead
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
              <p className="text-sm font-bold leading-snug">Joining needs a free account</p>
              <p className="mt-0.5 text-xs leading-snug text-[rgb(var(--accent-ink)/0.8)]">You can enter the room code first.</p>
            </div>
          </div>
          <Button href={authHref('sign-up', '/join')} variant="ink" size="sm" className="shrink-0 px-3.5">
            Join free
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-5">
        <LobbyFeatured
          heading={pageHeading.heading}
          subtitle={pageHeading.subtitle}
          artSrc="/art/art-join-code.webp"
          artAlt="Enter a table with an invite code"
        />

        <div className="w-full">
          <JoinTableForm ensureSession={ensureSession} onError={setError} />
          {hostVisible ? (
            <Button
              href="/host"
              variant="choiceCard"
              className="mt-4 flex w-full items-center gap-3 px-4 py-3 text-left"
            >
              <ArtImage src="/host-table.webp" alt="" sizes="56px" className="h-12 w-14 object-contain" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-primary">Want to deal?</span>
                <span className="block text-xs text-muted">Host a private table for friends</span>
              </span>
              <span className={cn(buttonClass('gold', 'sm'), 'pointer-events-none shrink-0 px-3')}>
                Host
              </span>
            </Button>
          ) : null}
        </div>
      </div>
    </LobbyPageShell>
  );
}
