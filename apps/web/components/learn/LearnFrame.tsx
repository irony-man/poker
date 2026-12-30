'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ShellIcon } from '@/components/ShellIcon';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { Button } from '@/components/ui/Button';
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
  const { signedIn } = useLobbySession();

  return (
    <LobbyPageShell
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
      {title ? (
        <div className="mb-5">
          <LobbyFeatured heading={title} subtitle={subtitle} compact>
            {headerAction}
          </LobbyFeatured>
        </div>
      ) : null}
      {children}
      {back || next ? (
        <div className="sticky bottom-[-5rem] z-10 -mx-4 mb-[-5rem] mt-6 flex items-center justify-between gap-3 border-t border-line bg-page px-4 py-3 sm:bottom-[-6rem] sm:mb-[-6rem] md:static md:bottom-auto md:mx-0 md:mb-0 md:border-0 md:bg-transparent md:px-0">
          {back ? (
            <Button href={back.href} variant="ghost">
              <ShellIcon name="chevron-right" className="rotate-180" size={16} />
              {back.label}
            </Button>
          ) : (
            <span />
          )}
          {next ? (
            <Button href={next.href} onClick={next.onClick} variant="ink">
              {next.label}
              <ShellIcon name="chevron-right" size={16} />
            </Button>
          ) : null}
        </div>
      ) : null}
    </LobbyPageShell>
  );
}
