'use client';
import { Button } from '@/components/ui';

import Image from 'next/image';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { SiteLegalFooter } from '@/components/SiteLegalFooter';
import { SkipLink } from '@/components/SkipLink';
import { ShellIcon, type ShellIconName } from '@/components/ShellIcon';
import { lobbyHomeHref } from '@/lib/adminHost';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { imageAssetUrl } from '@/lib/assets';
import { formatMoneyLabel } from '@/lib/currency';
import { cn } from '@/lib/cn';
import type { SiteEconomy } from '@/lib/api';
import { ADMIN_NAV, TABS, adminTabHref, type AdminTab } from './tabs';
import { StatCard } from './ui';

const ADMIN_TAB_ICON: Record<AdminTab, ShellIconName> = {
  users: 'user',
  hands: 'cards',
  trophies: 'trophy',
  content: 'bell',
  home: 'home',
  looks: 'palette',
  chat: 'chat',
  legal: 'file',
  sounds: 'sparkles',
  cards: 'cards',
  bots: 'offline',
  economy: 'sliders',
  games: 'public',
};

function AdminNav({
  tab,
  onSelect,
  onClose,
}: {
  tab: AdminTab;
  onSelect: (id: AdminTab) => void;
  onClose?: () => void;
}) {
  return (
    <nav
      className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-2"
      aria-label="Admin"
    >
      {ADMIN_NAV.map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5 pt-3">
          <p className="sidebar-nav-kicker">{group.label}</p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = item.id === tab;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      onSelect(item.id);
                      onClose?.();
                    }}
                    className={cn('nav-sidebar-item w-full', active && 'nav-sidebar-item-active')}
                  >
                    <ShellIcon name={ADMIN_TAB_ICON[item.id]} />
                    <span className="flex-1">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function AdminBrand({ onClick }: { onClick?: () => void }) {
  return (
    <div className="flex shrink-0 items-center justify-between px-6 pb-1 pt-6">
      <Link href="/" onClick={onClick} className="sidebar-brand" aria-label="POKR home">
        <Image
          src={imageAssetUrl('pokr-logo.webp')}
          alt="POKR"
          width={160}
          height={48}
          className="h-8 w-auto object-contain object-left"
          priority
        />
      </Link>
    </div>
  );
}

function AdminFooter({ onClick }: { onClick?: () => void }) {
  return (
    <div className="sidebar-footer">
      <Link href={lobbyHomeHref()} onClick={onClick} className="sidebar-footer-link">
        Back to lobby
      </Link>
    </div>
  );
}

export function AdminShell({
  tab,
  onSelectTab,
  stats,
  economy,
  error,
  children,
}: {
  tab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  stats: { userCount: number; liveTables: number; liveContests: number } | null;
  economy: SiteEconomy | null;
  error?: string | null;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const current = TABS.find((t) => t.id === tab)?.label ?? 'Admin';
  useToastOnMessage(error);

  const sidebarInner = (
    <>
      <AdminBrand onClick={() => setMenuOpen(false)} />
      <AdminNav tab={tab} onSelect={onSelectTab} onClose={() => setMenuOpen(false)} />
      <AdminFooter onClick={() => setMenuOpen(false)} />
    </>
  );

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden">
      <aside className="lobby-sidebar sidebar-rail">{sidebarInner}</aside>

      <div
        className={`fixed inset-0 z-50 md:hidden ${menuOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
        aria-hidden={!menuOpen}
      >
        <Button
          variant="overlay"
          type="button"
          className={menuOpen ? 'opacity-100' : 'opacity-0'}
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
        <aside
          className={`lobby-sidebar absolute inset-y-0 left-0 flex w-[min(18rem,86vw)] flex-col shadow-raised transition-transform duration-base ease-out ${
            menuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex items-start justify-between pr-2">
            <AdminBrand onClick={() => setMenuOpen(false)} />
            <Button
              variant="iconOnChrome"
              type="button"
              onClick={() => setMenuOpen(false)}
              className="mr-2 mt-5"
              aria-label="Close"
            >
              <ShellIcon name="close" size={18} />
            </Button>
          </div>
          <AdminNav tab={tab} onSelect={onSelectTab} onClose={() => setMenuOpen(false)} />
          <AdminFooter onClick={() => setMenuOpen(false)} />
        </aside>
      </div>

      <div className="lobby-main lobby-main-fill">
        <header className="lobby-appbar relative z-30 flex shrink-0 md:hidden">
          <div className="flex h-14 w-full items-center gap-2 pl-3 pr-2.5">
            <Button
              variant="iconOnChrome"
              type="button"
              onClick={() => setMenuOpen(true)}
              className="h-10 w-10"
              aria-label="Open admin menu"
            >
              <ShellIcon name="more" size={20} />
            </Button>
            <Link href="/" className="flex shrink-0 items-center" aria-label="POKR home">
              <Image
                src={imageAssetUrl('pokr-logo.webp')}
                alt="POKR"
                width={120}
                height={36}
                className="h-7 w-auto object-contain"
                priority
              />
            </Link>
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-on-chrome">{current}</p>
          </div>
        </header>

        <SkipLink />
        <main
          id="main-content"
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-4 pt-4 md:px-10 md:pt-8"
        >
          <div className="lobby-content flex-1">
            <LobbyPageShell
              title={current}
              subtitle="Site, players, and live tables"
              signedIn
              requireAuth={false}
            >
              {stats && economy ? (
                <div className="mb-5 flex flex-wrap gap-3">
                  <StatCard label="Users" value={stats.userCount} href={adminTabHref('users')} />
                  <StatCard label="Live tables" value={stats.liveTables} href={adminTabHref('games')} />
                  <StatCard label="Contests" value={stats.liveContests} href={adminTabHref('games')} />
                  <StatCard
                    label="Start chips"
                    value={formatMoneyLabel(economy.startingChipGrant)}
                    href={adminTabHref('economy')}
                  />
                  <StatCard
                    label="Start Whuffies"
                    value={formatMoneyLabel(economy.startingWhuffieGrant)}
                    href={adminTabHref('economy')}
                  />
                </div>
              ) : null}

              <div className="flex flex-col gap-5">{children}</div>
            </LobbyPageShell>
            <SiteLegalFooter />
          </div>
        </main>
      </div>
    </div>
  );
}
