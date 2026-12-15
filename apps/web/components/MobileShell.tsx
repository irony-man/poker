'use client';
import { Button } from '@/components/ui';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { LEGAL_DOC_PATHS } from '@poker/protocol';
import { ChipsImage, CurrencyIcon } from '@/components/CurrencyIcon';
import { OnlineFriendsStrip } from '@/components/OnlineFriends';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { NewBadge } from '@/components/NewBadge';
import { ShellIcon, type ShellIconName } from '@/components/ShellIcon';
import { HowToPlayHelp } from '@/components/HowToPlayHelp';
import { imageAssetUrl } from '@/lib/assets';
import { authHref } from '@/lib/authRedirect';
import { loadSavedAvatarId } from '@/lib/avatars';
import { isGameVisible } from '@poker/protocol';
import { adminTestingLinks, canShowTestingPages } from '@/lib/adminTestingNav';
import { mobileOverflowNav, type MobileBottomIcon } from '@/lib/lobbyNav';
import { useNewFeature } from '@/lib/useNewFeature';
import { formatCompactAmount, formatMoneyLabel } from '@/lib/currency';
import { useGameCatalog, useLobbyNav, useLobbyShellReady, useMobileTabBar } from '@/lib/useLobbyNav';
import { useSession } from '@/lib/store';
import { useSheetSwipe } from '@/lib/useSheetSwipe';
import { NotificationBell } from '@/components/NotificationBell';
import { cn } from '@/lib/cn';

/** Routes where the first viewport uses a dark art hero under the mobile bar. */
function mobileAppBarTransparent(pathname: string): boolean {
  if (pathname === '/') return true;
  if (pathname === '/public' || pathname.startsWith('/public/')) return true;
  if (pathname === '/contests' || pathname.startsWith('/contest/')) return true;
  if (pathname === '/play' || pathname === '/solo') return true;
  if (pathname === '/analysis' || pathname.startsWith('/analysis/')) return true;
  if (pathname === '/friends') return true;
  if (pathname === '/messages') return true;
  if (pathname === '/chat') return true;
  if (pathname === '/learn' || pathname.startsWith('/learn/')) return true;
  if (pathname === '/profile') return true;
  if (pathname === '/games' || pathname === '/arcade') return true;
  if (pathname.startsWith('/u/')) return true;
  if (pathname.startsWith('/f/')) return true;
  if (pathname.startsWith('/recap/')) return true;
  return false;
}

/** More-sheet rows for lobby items that don't fit the tab bar (descriptions are generic, not data). */
const OVERFLOW_META: Partial<Record<MobileBottomIcon, { icon: ShellIconName; title: string; sub: string }>> = {
  play: { icon: 'play', title: "Host or join Hold'em", sub: 'Private tables with a room code' },
  public: { icon: 'public', title: 'Public tables', sub: 'Drop into an open table' },
  offline: { icon: 'offline', title: 'Offline arena', sub: 'Practise against bots · no chips at risk' },
  analysis: { icon: 'analysis', title: 'Hand analysis', sub: 'Review your tables and hands' },
  messages: { icon: 'chat', title: 'Messages', sub: 'Private chats with friends' },
  chat: { icon: 'chat', title: 'Chat', sub: 'Ask the Pokr assistant' },
  learn: { icon: 'help', title: 'Learn poker', sub: 'Rankings, quiz and a coached hand' },
};

/** Chips | Whuffies pill for the mobile app bar. Hidden until /api/me has loaded balances. */
function WalletPill() {
  const chipBalance = useSession((s) => s.chipBalance);
  const whuffieBalance = useSession((s) => s.whuffieBalance);
  if (chipBalance == null) return null;
  return (
    <Link
      href="/profile?tab=wallet"
      className="wallet-pill"
      aria-label={`Wallet: ${formatMoneyLabel(chipBalance)} chips${
        whuffieBalance != null ? `, ${formatMoneyLabel(whuffieBalance)} Whuffies` : ''
      }`}
    >
      <ChipsImage className="!h-4 !w-6 sm:!h-4" />
      <span title={`${formatMoneyLabel(chipBalance)} chips`}>{formatCompactAmount(chipBalance)}</span>
      {whuffieBalance != null ? (
        <>
          <span className="wallet-pill-divider" aria-hidden />
          <CurrencyIcon size={14} className="text-on-chrome" />
          <span title={`${formatMoneyLabel(whuffieBalance)} Whuffies`}>
            {formatCompactAmount(whuffieBalance)}
          </span>
        </>
      ) : null}
    </Link>
  );
}

function SheetRow({
  href,
  icon,
  title,
  sub,
  badge,
  prefetch,
}: {
  href: string;
  icon: ShellIconName;
  title: string;
  sub: string;
  badge?: ReactNode;
  prefetch?: boolean;
}) {
  return (
    <Link href={href} prefetch={prefetch} className="sheet-row">
      <span className="sheet-icon-tile">
        <ShellIcon name={icon} size={22} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-base font-semibold leading-5">
          {title}
          {badge}
        </span>
        <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-muted">{sub}</span>
      </span>
      <ShellIcon name="chevron-right" size={18} className="shrink-0 text-muted" />
    </Link>
  );
}

/** Mobile "More" bottom sheet: profile + balances, overflow nav, settings, legal, sign out. */
function MoreSheet({
  open,
  onClose,
  signedIn,
  displayName,
  onLogout,
  onHowToPlay,
}: {
  open: boolean;
  onClose: () => void;
  signedIn: boolean;
  displayName: string | null;
  onLogout: () => void;
  /** Close the sheet and open the existing HowToPlayHelp panel. */
  onHowToPlay: () => void;
}) {
  const pathname = usePathname();
  const lobbyNav = useLobbyNav();
  const mobileTabs = useMobileTabBar();
  const gameCatalog = useGameCatalog();
  const isSuperAdmin = useSession((s) => s.isSuperAdmin);
  const courtPieceVisible = isGameVisible(gameCatalog, 'court-piece');
  const userId = useSession((s) => s.userId);
  const username = useSession((s) => s.username);
  const sessionAvatarId = useSession((s) => s.avatarId);
  const avatarUrl = useSession((s) => s.avatarUrl);
  const chipBalance = useSession((s) => s.chipBalance);
  const whuffieBalance = useSession((s) => s.whuffieBalance);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [savedAvatarId, setSavedAvatarId] = useState(0);
  const learnNew = useNewFeature('learn');
  const avatarId = sessionAvatarId ?? savedAvatarId;
  const handle = (username ?? displayName ?? '').trim();

  useEffect(() => {
    if (!open) return;
    if (signedIn) setSavedAvatarId(loadSavedAvatarId());
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, signedIn]);

  const swipe = useSheetSwipe({ enabled: open, onClose, maxSheetWidth: 768 });

  if (!open) return null;

  const overflow = mobileOverflowNav(lobbyNav, mobileTabs);
  const testingLinks = canShowTestingPages(isSuperAdmin) ? adminTestingLinks(lobbyNav, gameCatalog) : [];

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:hidden">
      <Button variant="unstyled"
        type="button"
        className="absolute inset-0 bg-overlay/60"
        aria-label="Close menu"
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="more-sheet-title"
        {...swipe.panelProps}
        className="lobby-sheet relative flex max-h-[92dvh] flex-col overflow-y-auto overscroll-contain rounded-t-[28px] px-4 pb-6 pt-2 [&>*]:shrink-0"
        style={{ ...swipe.sheetStyle, paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
      >
        <div
          {...swipe.handleProps}
          className="mx-auto mb-3 flex w-full shrink-0 cursor-grab touch-none justify-center py-1.5 active:cursor-grabbing"
          aria-hidden
        >
          <span className="h-1 w-10 rounded-full bg-line-strong/50" />
        </div>
        <div className="mb-4 flex items-center justify-between">
          <h2 id="more-sheet-title" className="font-display text-xl font-bold">
            More
          </h2>
          <Button variant="unstyled"
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-raised text-primary transition hover:bg-brand-soft"
            aria-label="Close"
          >
            <ShellIcon name="close" size={20} />
          </Button>
        </div>

        {signedIn ? (
          <div className="sheet-card mb-3 flex items-center gap-3 p-3">
            <span className="relative shrink-0">
              <PlayerAvatar avatarId={avatarId} avatarUrl={avatarUrl} userId={userId} size={44} title={handle || 'Player'} />
              <span className="presence-dot border-white" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-bold leading-5">{handle || 'Player'}</span>
              <span className="mt-1 flex items-center gap-3 text-[13px] font-semibold tabular-nums text-muted">
                <span className="inline-flex items-center gap-1">
                  <ChipsImage className="!h-4 !w-6 sm:!h-4" />
                  {chipBalance != null ? formatMoneyLabel(chipBalance) : '…'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CurrencyIcon size={13} />
                  {whuffieBalance != null ? formatMoneyLabel(whuffieBalance) : '…'}
                </span>
              </span>
            </span>
            <Link href="/profile" className="text-[15px] font-semibold text-primary underline underline-offset-2">
              View profile
            </Link>
          </div>
        ) : (
          <div className="mb-3 flex flex-col gap-3 rounded-2xl bg-gradient-to-br from-[#34105A] to-[#1E0536] p-4 text-on-chrome shadow-sm">
            <div>
              <p className="font-display text-base font-bold text-on-chrome">Play free with friends</p>
              <p className="mt-1 text-sm text-on-chrome/75">
                Save chips, add friends and earn Whuffies with a free account.
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                href={authHref('sign-up', pathname)}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[12px] bg-[#E8C15A] px-3 text-sm font-semibold text-[#1E0536] shadow-[0_3px_0_#B8902F] transition hover:brightness-105"
              >
                Join free
              </Link>
              <Link
                href={authHref('sign-in', pathname)}
                className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-on-chrome/25 bg-on-chrome/10 px-4 text-sm font-semibold text-on-chrome transition hover:bg-on-chrome/15"
              >
                Sign in
              </Link>
            </div>
          </div>
        )}

        <div className="sheet-card mb-3 overflow-hidden">
          {isGameVisible(gameCatalog, 'teen-patti') ? (
            <SheetRow
              href="/teen-patti"
              prefetch={false}
              icon="cards"
              title="Teen Patti"
              sub="3-card classic with friends"
              badge={<NewBadge tone="light" />}
            />
          ) : null}
          {courtPieceVisible ? (
            <SheetRow
              href="/court-piece"
              prefetch={false}
              icon="cards"
              title="Court Piece"
              sub="4-player team trick-taking · Rang"
            />
          ) : null}
          {overflow.map((item) => {
            const meta = OVERFLOW_META[item.id];
            if (!meta) return null;
            return (
              <SheetRow
                key={item.id}
                href={item.href}
                icon={meta.icon}
                title={meta.title}
                sub={meta.sub}
                badge={
                  item.id === 'analysis' && !signedIn ? (
                    <span className="inline-flex items-center rounded-md bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold text-muted">
                      Lock
                    </span>
                  ) : item.id === 'learn' && learnNew ? (
                    <NewBadge tone="light" />
                  ) : null
                }
              />
            );
          })}
          {signedIn ? (
            <SheetRow
              href="/profile?tab=theme"
              icon="palette"
              title="Theme & sounds"
              sub="App look, table felt, cards and sound"
            />
          ) : null}
        </div>

        {testingLinks.length > 0 ? (
          <div className="sheet-card mb-3 overflow-hidden">
            <p className="px-4 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-muted">Testing</p>
            {testingLinks.map((link) => (
              <SheetRow
                key={link.id}
                href={link.href}
                icon={link.icon}
                title={link.label}
                sub="Hidden from players"
              />
            ))}
          </div>
        ) : null}

        <div className="sheet-card mb-3 overflow-hidden">
          <Button variant="unstyled" type="button" className="sheet-row w-full text-left" onClick={onHowToPlay}>
            <span className="sheet-icon-tile">
              <ShellIcon name="help" size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold leading-5">How to play</span>
              <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-muted">
                Hand rankings, betting rounds
              </span>
            </span>
            <ShellIcon name="chevron-right" size={18} className="shrink-0 text-muted" />
          </Button>
        </div>

        <div className="mb-3 flex gap-3">
          <Link href={LEGAL_DOC_PATHS.privacy} className="btn-sheet">
            <ShellIcon name="shield" size={18} />
            Privacy
          </Link>
          <Link href={LEGAL_DOC_PATHS.terms} className="btn-sheet">
            <ShellIcon name="file" size={18} />
            Terms
          </Link>
        </div>
        {signedIn ? (
          <Button variant="unstyled"
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="btn-sheet btn-sheet-danger w-full flex-none"
          >
            <ShellIcon name="logout" size={18} />
            Sign out
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Placeholder while Admin → Sidebar config loads — keeps the chrome height. */
export function MobileAppBarSkeleton() {
  return (
    <header
      className="lobby-appbar relative z-30 flex shrink-0 flex-col md:hidden"
      aria-busy="true"
      aria-label="Loading app bar"
    >
      <div className="flex h-14 items-center gap-2 pl-4 pr-2.5" aria-hidden>
        <Link href="/" className="flex min-w-0 flex-1 items-center" aria-label="POKR home">
          <Image
            src={imageAssetUrl('pokr-logo.webp')}
            alt="POKR"
            width={120}
            height={36}
            className="h-7 w-auto object-contain"
            priority
          />
        </Link>
        <span className="sidebar-skel h-9 w-24 rounded-full" />
        <span className="sidebar-skel h-11 w-11 rounded-xl" />
      </div>
    </header>
  );
}

/** Mobile app bar: logo, wallet pill (or Sign in), More menu; online friends strip underneath. */
export function MobileAppBar({
  signedIn,
  displayName,
  onLogout,
}: {
  signedIn: boolean;
  displayName: string | null;
  onLogout: () => void;
}) {
  const pathname = usePathname();
  const shellReady = useLobbyShellReady();
  const [moreOpen, setMoreOpen] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);
  const closeMore = useCallback(() => setMoreOpen(false), []);
  const openHowToPlay = useCallback(() => {
    setMoreOpen(false);
    setHowToOpen(true);
  }, []);

  useEffect(() => {
    setMoreOpen(false);
    setHowToOpen(false);
  }, [pathname]);

  const userId = useSession((s) => s.userId);
  const sessionAvatarId = useSession((s) => s.avatarId);
  const avatarUrl = useSession((s) => s.avatarUrl);
  const [savedAvatarId, setSavedAvatarId] = useState(0);
  const avatarId = sessionAvatarId ?? savedAvatarId;
  const barTransparent = mobileAppBarTransparent(pathname);

  useEffect(() => {
    if (!signedIn) return;
    setSavedAvatarId(loadSavedAvatarId());
  }, [signedIn, userId, sessionAvatarId]);

  if (!shellReady) {
    return <MobileAppBarSkeleton />;
  }

  return (
    <header
      className={cn(
        'lobby-appbar relative z-30 flex shrink-0 flex-col md:hidden',
        barTransparent && 'lobby-appbar--transparent',
      )}
    >
      <div className="flex h-14 items-center gap-2 pl-4 pr-2.5">
        <Link href="/" className="flex min-w-0 flex-1 items-center" aria-label="POKR home">
          <Image
            src={imageAssetUrl('pokr-logo.webp')}
            alt="POKR"
            width={120}
            height={36}
            className="h-7 w-auto object-contain"
            priority
          />
        </Link>
        {signedIn ? (
          <>
            <NotificationBell />
            <WalletPill />
            <Link href="/profile" className="shrink-0" aria-label="Profile">
              <PlayerAvatar
                avatarId={avatarId}
                avatarUrl={avatarUrl}
                userId={userId}
                size={40}
                ring="gold"
                title="Your profile"
              />
            </Link>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              href={authHref('sign-in', pathname)}
              className="px-2 py-1.5 text-[13px] font-semibold text-on-chrome/90 transition hover:text-on-chrome"
            >
              Sign in
            </Link>
            <Link
              href={authHref('sign-up', pathname)}
              className="inline-flex h-8 items-center justify-center rounded-[10px] bg-[#E8C15A] px-3 text-[13px] font-semibold text-[#1E0536] shadow-[0_3px_0_#B8902F] transition hover:brightness-105 active:translate-y-[1px] active:shadow-[0_2px_0_#B8902F]"
            >
              Join free
            </Link>
          </div>
        )}
        <Button variant="unstyled"
          type="button"
          onClick={() => setMoreOpen(true)}
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-on-chrome transition hover:bg-on-chrome/10"
          aria-label="More"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
        >
          <ShellIcon name="more" size={22} strokeWidth={2.4} />
        </Button>
      </div>
      {pathname === '/' ? (
        <OnlineFriendsStrip signedIn={signedIn} className="px-4 pb-2.5 pt-0.5" />
      ) : null}
      <MoreSheet
        open={moreOpen}
        onClose={closeMore}
        signedIn={signedIn}
        displayName={displayName}
        onLogout={onLogout}
        onHowToPlay={openHowToPlay}
      />
      {/*
        Existing HowToPlayHelp popover, opened from More → How to play. Its own "?" trigger is kept
        invisible (not focusable) at the app bar's bottom edge so the panel anchors under the bar.
      */}
      <HowToPlayHelp
        open={howToOpen}
        onOpenChange={setHowToOpen}
        className="invisible pointer-events-none !absolute bottom-0 right-3 h-0 w-0 overflow-hidden"
      />
    </header>
  );
}
