'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ShellIcon } from '@/components/ShellIcon';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { LoadingScreen } from '@/components/LoadingScreen';
import { buttonClass } from '@/components/ui/Button';
import { useLobbySession } from '@/lib/useLobbySession';

export function LearnFrame({
  title,
  subtitle,
  crumb,
  headerAction,
  children,
  back,
  next,
}: {
  title: string;
  subtitle?: string;
  crumb?: string;
  headerAction?: ReactNode;
  children: ReactNode;
  back?: { href: string; label: string };
  next?: { href: string; label: string; onClick?: () => void };
}) {
  const { authReady, signedIn } = useLobbySession();

  if (!authReady) return <LoadingScreen label="Loading…" />;

  return (
    <LobbyPageShell
      title={title}
      subtitle={subtitle}
      headerAction={headerAction}
      signedIn={signedIn}
      requireAuth={false}
      breadcrumb={
        crumb ? (
          <p className="mb-2 text-xs text-muted">
            <Link href="/learn" className="link-sidebar font-semibold">
              Learn
            </Link>
            <span aria-hidden> › </span>
            {crumb}
          </p>
        ) : null
      }
    >
      {children}
      {back || next ? (
        <div className="sticky bottom-[-5rem] z-10 -mx-4 mb-[-5rem] mt-6 flex items-center justify-between gap-3 border-t border-line bg-page px-4 py-3 sm:bottom-[-6rem] sm:mb-[-6rem] md:static md:bottom-auto md:mx-0 md:mb-0 md:border-0 md:bg-transparent md:px-0">
          {back ? (
            <Link href={back.href} className={buttonClass('ghost')}>
              <ShellIcon name="chevron-right" className="rotate-180" size={16} />
              {back.label}
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={next.href} onClick={next.onClick} className={buttonClass('ink')}>
              {next.label}
              <ShellIcon name="chevron-right" size={16} />
            </Link>
          ) : null}
        </div>
      ) : null}
    </LobbyPageShell>
  );
}
