'use client';
import { Button } from '@/components/ui';

import Image from 'next/image';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { SiteLegalFooter } from '@/components/SiteLegalFooter';
import { SkipLink } from '@/components/SkipLink';
import { lobbyHomeHref } from '@/lib/adminHost';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { imageAssetUrl } from '@/lib/assets';
import { formatMoneyLabel } from '@/lib/currency';
import type { SiteEconomy } from '@/lib/api';
import { ADMIN_NAV, TABS, adminTabHref, type AdminTab } from './tabs';
import { StatCard } from './ui';
function MenuIcon() {
  return (
    <span className="flex flex-col gap-1" aria-hidden>
      <span className="block h-0.5 w-4 bg-on-chrome" />
      <span className="block h-0.5 w-4 bg-on-chrome" />
      <span className="block h-0.5 w-4 bg-on-chrome" />
    </span>
  );
}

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
    <nav className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 py-3" aria-label="Admin">
      {ADMIN_NAV.map((group) => (
        <div key={group.label}>
          <p className="sidebar-nav-kicker">
            {group.label}
          </p>
          <div className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = item.id === tab;
              return (
                <Button
                  variant={active ? 'choiceOnChromeSelected' : 'choiceOnChrome'}
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item.id);
                    onClose?.();
                  }}
                  className="w-full justify-start py-2"
                >
                  {item.label}
                </Button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function AdminBrand({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      href="/"
      onClick={onClick}
      className="group sidebar-brand"
    >
      <Image
        src={imageAssetUrl('pokr-logo.webp')}
        alt="POKR"
        width={160}
        height={48}
        className="h-11 w-auto object-contain object-left"
        priority
      />
      <p className="mt-2 font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-on-chrome/90">
        Admin
      </p>
    </Link>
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
      <div className="sidebar-footer">
        <Link
          href={lobbyHomeHref()}
          onClick={() => setMenuOpen(false)}
          className="sidebar-footer-link"
        >
          Back to lobby
        </Link>
      </div>
    </>
  );

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden">
      <aside className="lobby-sidebar sidebar-rail">
        {sidebarInner}
      </aside>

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
              ✕
            </Button>
          </div>
          <AdminNav tab={tab} onSelect={onSelectTab} onClose={() => setMenuOpen(false)} />
          <div className="sidebar-footer">
            <Link
              href={lobbyHomeHref()}
              onClick={() => setMenuOpen(false)}
              className="sidebar-footer-link"
            >
              Back to lobby
            </Link>
          </div>
        </aside>
      </div>

      <div className="lobby-main lobby-main-fill">
        <header className="admin-mobile-bar flex shrink-0 items-center gap-3 bg-sidebar px-3 py-2.5 md:hidden">
          <Button
            variant="iconOnChrome"
            type="button"
            onClick={() => setMenuOpen(true)}
            className="h-10 w-10"
            aria-label="Open admin menu"
          >
            <MenuIcon />
          </Button>
          <p className="font-display text-sm font-semibold uppercase tracking-[0.14em] text-on-chrome">
            {current}
          </p>
        </header>

        <SkipLink />
        <main
          id="main-content"
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-4 pb-4 sm:px-8 sm:py-5 lg:px-12"
        >
          <header className="mb-5 hidden md:block">
            <h1 className="font-title-page">Admin</h1>
            <p className="mt-1.5 text-sm text-muted">Site, players, and live tables</p>
          </header>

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
          <SiteLegalFooter inset />
        </main>
      </div>
    </div>
  );
}
