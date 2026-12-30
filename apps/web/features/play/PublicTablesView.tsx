'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { STAKE_PRESETS, type StakePreset } from '@poker/protocol';
import { ArtImage } from '@/components/ArtImage';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { FindSeatBar, useQuickMatch } from '@/components/QuickMatchPanel';
import { AnchoredMenu, Button, IconButton, Modal } from '@/components/ui';
import { SeatRing, type SeatMark } from '@/features/play/SeatRing';
import { fetchPublicSite, type ContestView, type PublicTableSummary } from '@/lib/api';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyLabel } from '@/lib/currency';
import { plural } from '@/lib/homeData';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { usePageHeading } from '@/lib/usePageHeading';
import { useHydratedSearchParams } from '@/lib/useHydratedSearchParams';

type SortId = 'players' | 'blinds';

function buyInOf(table: PublicTableSummary): number | null {
  if (Number.isFinite(table.config?.buyIn)) return table.config.buyIn;
  return STAKE_PRESETS.find((s) => s.id === table.stakeId)?.buyIn ?? null;
}

function blindsOf(table: PublicTableSummary): { sb: number; bb: number } | null {
  const preset = STAKE_PRESETS.find((s) => s.id === table.stakeId);
  const sb = table.config?.smallBlind ?? preset?.smallBlind;
  const bb = table.config?.bigBlind ?? preset?.bigBlind;
  if (sb == null || bb == null) return null;
  return { sb, bb };
}

/** Contests carry blinds + buy-in, not a stakeId; map back to a preset so the stake filter applies. */
function contestStakeId(contest: ContestView): string | null {
  return (
    STAKE_PRESETS.find(
      (s) =>
        s.buyIn === contest.entryFee &&
        s.smallBlind === contest.smallBlind &&
        s.bigBlind === contest.bigBlind,
    )?.id ?? null
  );
}

function stakeLabel(table: PublicTableSummary): string {
  const preset = STAKE_PRESETS.find((s) => s.id === table.stakeId);
  return preset ? `${preset.label} stakes` : table.name;
}

function marksFor(table: PublicTableSummary): SeatMark[] {
  const n = Math.max(1, Math.min(table.maxSeats, 9));
  const filled = Math.max(0, Math.min(table.seatedCount, n));
  return Array.from({ length: n }, (_, i) => (i < filled ? 'taken' : 'empty'));
}

function SeatBadge({ open, seated }: { open: number; seated: number }) {
  if (seated === 0) {
    return <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-muted">Empty</span>;
  }
  if (open === 1) {
    return (
      <span className="rounded-full bg-brass/20 px-2 py-0.5 text-xs font-semibold text-brass">1 seat left</span>
    );
  }
  if (open > 1) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-positive/15 px-2 py-0.5 text-xs font-semibold text-positive">
        <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden />
        {open} open
      </span>
    );
  }
  return <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-muted">Full</span>;
}

function TableCard({
  table,
  signedIn,
  busy,
  onSit,
  onGuestSit,
}: {
  table: PublicTableSummary;
  signedIn: boolean;
  busy: boolean;
  onSit: (table: PublicTableSummary) => void;
  onGuestSit: (context: { label: string; blinds: string; returnTo: string }) => void;
}) {
  const open = Math.max(0, table.maxSeats - table.seatedCount);
  const blinds = blindsOf(table);
  const buyIn = buyInOf(table);
  const full = open === 0;
  const returnTo = `/public?stake=${encodeURIComponent(table.stakeId)}`;

  const watchHref = `/table/${table.tableId}?mode=spectate&invite=${encodeURIComponent(table.inviteCode)}`;
  const players = table.players ?? [];
  const preview = players.length
    ? players.slice(0, 5)
    : Array.from({ length: Math.min(table.seatedCount, 5) }, (_, i) => ({
        userId: '',
        avatarId: i,
        avatarUrl: null as string | null,
      }));

  return (
    <article className="flex items-center gap-3 rounded-[20px] border border-line bg-white px-3 py-3 shadow-elev-sm sm:gap-4 sm:px-4">
      <div className="flex shrink-0 -space-x-2">
        {preview.map((player, i) => (
          <span key={player.userId || `seat-${i}`} className="rounded-full ring-2 ring-white">
            <PlayerAvatar
              avatarId={player.avatarId}
              avatarUrl={player.avatarUrl}
              userId={player.userId || undefined}
              size="sm"
            />
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-primary">{table.name}</p>
        <p className="text-sm text-muted">
          Blinds {blinds ? `${blinds.sb}/${blinds.bb}` : '—'} · {table.seatedCount}/{table.maxSeats} seats
          {table.pot ? ` · pot ${formatMoneyLabel(table.pot)}` : ''}
        </p>
      </div>
      <SeatBadge open={open} seated={table.seatedCount} />
      {full ? (
        <Button href={watchHref} variant="ghost" size="sm" className="min-h-10 px-3">
          Watch
        </Button>
      ) : signedIn ? (
        <Button
          variant="gold" size="sm"
          type="button"
          disabled={busy}
          onClick={() => onSit(table)}
          className="min-h-10 px-4"
        >
          Join
        </Button>
      ) : (
        <Button
          variant="gold" size="sm"
          type="button"
          onClick={() =>
            onGuestSit({
              label: stakeLabel(table),
              blinds: blinds ? `${blinds.sb}/${blinds.bb}` : table.name,
              returnTo,
            })
          }
          className="min-h-10 px-4"
        >
          Join
        </Button>
      )}
      {!full ? (
        <Button href={watchHref} variant="ghost" size="sm" className="hidden min-h-10 px-3 sm:inline-flex">
          Watch
        </Button>
      ) : null}
    </article>
  );
}

function ContestCard({
  contest,
  signedIn,
  userId,
}: {
  contest: ContestView;
  signedIn: boolean;
  userId: string | null;
}) {
  const registered = Boolean(userId && contest.entrants.some((e) => e.userId === userId));
  const full = contest.entrants.length >= contest.fieldSize;
  const filled = Math.min(
    100,
    Math.round((contest.entrants.length / Math.max(1, contest.fieldSize)) * 100),
  );
  const host =
    contest.entrants.find((e) => e.userId === contest.hostUserId)?.name ??
    (userId && contest.hostUserId === userId ? 'you' : 'the host');
  const href = `/contest/${contest.id}`;

  return (
    <article className="surface-card flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-chrome text-on-chrome [--on-chrome:255_255_255]">
          <ShellIcon name={contest.mode === 'rounds' ? 'cards' : 'trophy'} size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-bold text-primary">{contest.name}</p>
          <p className="text-xs text-muted">
            {contestModeLabel(contest.mode)} · {contest.smallBlind}/{contest.bigBlind} · host {host}
          </p>
        </div>
        <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-muted">
          Public contest
        </span>
      </div>
      <div className="flex flex-wrap gap-5 text-sm">
        <div>
          <p className="text-xs text-muted">Buy-in</p>
          <p className="font-semibold tabular-nums text-primary">
            {contest.entryFee > 0 ? formatMoneyLabel(contest.entryFee) : 'Free'}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Prize pool</p>
          <p className="font-semibold tabular-nums text-primary">{formatMoneyLabel(contest.prizePool)}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Players</p>
          <p className="font-semibold tabular-nums text-primary">
            {contest.entrants.length} / {contest.fieldSize}
          </p>
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-sidebar" style={{ width: `${filled}%` }} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted">
          {full ? 'Full — waiting for the host to start' : 'Starts when the host starts it'}
        </p>
        {registered ? (
          <Button href={href} variant="primary" className="min-h-11 sm:min-w-[140px]">
            Registered · View
          </Button>
        ) : signedIn ? (
          <Button href={href} variant="primary" className="min-h-11 sm:min-w-[140px]">
            {full ? 'View' : 'Register'}
          </Button>
        ) : (
          <Button
            href={authHref('sign-in', href)}
            variant="primary"
            className="min-h-11 sm:min-w-[140px]"
          >
            Sign in to register
          </Button>
        )}
      </div>
    </article>
  );
}

export function PublicTablesView({
  tables,
  contests,
  userId,
  loaded,
  error,
  signedIn,
  balance,
  onSit,
  onStartMatch,
  onFound,
}: {
  tables: PublicTableSummary[] | null;
  /** Public contests open for registration; null while not yet loaded. */
  contests?: ContestView[] | null;
  userId?: string | null;
  loaded: boolean;
  error: string | null;
  signedIn: boolean;
  balance: number | null;
  onSit: (table: PublicTableSummary) => void;
  onStartMatch: () => Promise<unknown>;
  onFound: (tableId: string) => void;
}) {
  const router = useRouter();
  const pageHeading = usePageHeading('public');
  const searchParams = useHydratedSearchParams();
  const initial = searchParams.get('stake') ?? searchParams.get('table');
  const [stake, setStake] = useState(initial && initial.length > 0 ? initial : 'all');
  const [startingChipGrant, setStartingChipGrant] = useState<number | null>(null);
  useToastOnMessage(error);
  useEffect(() => {
    void fetchPublicSite()
      .then((site) => {
        if (typeof site.startingChipGrant === 'number' && Number.isFinite(site.startingChipGrant)) {
          setStartingChipGrant(Math.floor(site.startingChipGrant));
        }
      })
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    const next = searchParams.get('stake') ?? searchParams.get('table');
    setStake(next && next.length > 0 ? next : 'all');
  }, [searchParams]);
  const [openOnly, setOpenOnly] = useState(true);
  const [sort, setSort] = useState<SortId>('players');
  const [sortOpen, setSortOpen] = useState(false);
  const sortTriggerRef = useRef<HTMLButtonElement>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [guestGate, setGuestGate] = useState<{ label: string; blinds: string; returnTo: string } | null>(null);
  const match = useQuickMatch(onFound);

  const list = tables ?? [];
  const seatedSum = list.reduce((n, t) => n + Math.max(0, t.seatedCount), 0);
  const openSum = list.reduce((n, t) => n + Math.max(0, t.maxSeats - t.seatedCount), 0);

  const stakeIds = useMemo(() => {
    const ids = new Set<string>(STAKE_PRESETS.map((s) => s.id));
    for (const t of list) if (t.stakeId) ids.add(t.stakeId);
    const extras = [...ids].filter((id) => !STAKE_PRESETS.some((s) => s.id === id));
    return [...STAKE_PRESETS.map((s) => s.id), ...extras];
  }, [list]);

  const visible = useMemo(() => {
    let rows = list.filter((t) => (stake === 'all' ? true : t.stakeId === stake));
    if (openOnly) rows = rows.filter((t) => t.seatedCount < t.maxSeats);
    const blinds = (t: PublicTableSummary) => blindsOf(t)?.sb ?? 0;
    rows = [...rows].sort((a, b) =>
      sort === 'players' ? b.seatedCount - a.seatedCount || blinds(a) - blinds(b) : blinds(a) - blinds(b),
    );
    return rows;
  }, [list, stake, openOnly, sort]);

  const visiblePresets = useMemo(
    () => (stake === 'all' ? STAKE_PRESETS : STAKE_PRESETS.filter((s) => s.id === stake)),
    [stake],
  );

  const featured = useMemo(() => {
    const open = [...list].sort((a, b) => b.seatedCount - a.seatedCount)[0];
    return open ?? null;
  }, [list]);

  const visibleContests = useMemo(() => {
    let rows = (contests ?? []).filter((c) => !c.isPrivate && c.status === 'registering');
    if (stake !== 'all') rows = rows.filter((c) => contestStakeId(c) === stake);
    if (openOnly) rows = rows.filter((c) => c.entrants.length < c.fieldSize);
    return [...rows].sort((a, b) => b.entrants.length - a.entrants.length);
  }, [contests, stake, openOnly]);

  function selectStake(next: string) {
    setStake(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next === 'all') params.delete('stake');
    else params.set('stake', next);
    const qs = params.toString();
    router.replace(qs ? `/public?${qs}` : '/public', { scroll: false });
  }

  async function sit(table: PublicTableSummary) {
    if (busyId) return;
    setBusyId(table.tableId);
    try {
      enterMobileFullscreen();
      await onSit(table);
    } finally {
      setBusyId(null);
    }
  }

  const featuredBlinds = featured ? blindsOf(featured) : null;
  const featuredOpen = featured ? Math.max(0, featured.maxSeats - featured.seatedCount) : 0;

  return (
    <div className="flex flex-col gap-6">
      <LobbyFeatured
        heading={pageHeading.heading}
        subtitle={
          loaded && list.length > 0
            ? `${pageHeading.subtitle} ${formatMoneyLabel(list.length)} ${plural(list.length, 'table', 'tables')} running right now${
                seatedSum > 0 ? `, ${formatMoneyLabel(seatedSum)} seated.` : '.'
              }`
            : pageHeading.subtitle
        }
        artSrc="/public-tables.webp"
        artAlt="Open public ring games ready to join"
      >
        <div className="flex flex-wrap gap-2">
          <FilterChip on={stake === 'all'} onClick={() => selectStake('all')}>
            All stakes
          </FilterChip>
          {STAKE_PRESETS.map((preset) => (
              <FilterChip key={preset.id} on={stake === preset.id} onClick={() => selectStake(preset.id)}>
                {preset.label}
              </FilterChip>
            ))}
          <FilterChip on={openOnly} onClick={() => setOpenOnly((v) => !v)}>
            Seats open
          </FilterChip>
        </div>
      </LobbyFeatured>

      <div className="flex flex-col gap-3">
        {featured ? (
          <article className="overflow-hidden rounded-[24px] bg-chrome text-on-chrome">
            <div className="grid gap-4 p-5 sm:grid-cols-[1.1fr_0.9fr] sm:items-center">
              <div>
                <span className="inline-flex rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold">
                  Featured · live
                </span>
                <h2 className="mt-3 font-display text-2xl font-bold">{featured.name}</h2>
                <p className="mt-1 text-sm text-on-chrome/75">
                  Blinds {featuredBlinds ? `${featuredBlinds.sb}/${featuredBlinds.bb}` : '—'} · {featured.seatedCount} of{' '}
                  {featured.maxSeats} seats
                  {featured.pot ? ` · pot ${formatMoneyLabel(featured.pot)}` : ''}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {featuredOpen > 0 && signedIn ? (
                    <Button
                      variant="gold"
                      type="button"
                      className="min-h-11 px-4"
                      onClick={() => void sit(featured)}
                    >
                      {featuredOpen === 1 ? 'Take last seat' : 'Take a seat'}
                    </Button>
                  ) : featuredOpen > 0 ? (
                    <Button href={authHref('sign-up', '/public')} variant="gold" className="min-h-11 px-4">
                      Join free
                    </Button>
                  ) : null}
                  <Button
                    href={`/table/${featured.tableId}?mode=spectate&invite=${encodeURIComponent(featured.inviteCode)}`}
                    variant="ghostOnChrome"
                    className="min-h-11 px-4"
                  >
                    Watch
                  </Button>
                </div>
              </div>
              <div className="hidden sm:block" aria-hidden>
                <ArtImage
                  src="/home-host.webp"
                  alt=""
                  sizes="240px"
                  className="mx-auto h-auto max-h-[180px] w-auto object-contain"
                />
              </div>
            </div>
          </article>
        ) : null}

      <div className="hidden flex-wrap items-center justify-between gap-3">
        <div
          className="flex max-w-full gap-1 overflow-x-auto overflow-y-hidden rounded-xl border border-line bg-brand-soft/60 p-1"
          role="group"
          aria-label="Stake"
        >
          <FilterChip on={stake === 'all'} onClick={() => selectStake('all')}>
            All stakes
          </FilterChip>
          {stakeIds.map((id) => {
            const preset = STAKE_PRESETS.find((s) => s.id === id);
            return (
              <FilterChip key={id} on={stake === id} onClick={() => selectStake(id)}>
                {preset ? preset.label : id}
              </FilterChip>
            );
          })}
        </div>
        <div className="flex items-center gap-4">
          <Button variant="row"
            type="button"
            role="switch"
            aria-checked={openOnly}
            onClick={() => setOpenOnly((v) => !v)}
            className="gap-2 px-0"
          >
            <span
              className={cn(
                'relative h-6 w-11 rounded-full transition',
                openOnly ? 'bg-positive' : 'bg-line-strong/40',
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 h-5 w-5 rounded-full bg-panel shadow-elev-sm transition',
                  openOnly ? 'left-5' : 'left-0.5',
                )}
              />
            </span>
            Open seats only
          </Button>
          <div className="relative">
            <Button variant="ghost" size="sm"
              ref={sortTriggerRef}
              type="button"
              className="min-h-10"
              aria-expanded={sortOpen}
              onClick={() => setSortOpen((v) => !v)}
            >
              <ShellIcon name="filter" size={16} />
              {sort === 'players' ? 'Most players' : 'Blinds'}
              <ShellIcon name="chevron-down" size={14} />
            </Button>
            <AnchoredMenu
              open={sortOpen}
              onClose={() => setSortOpen(false)}
              anchorRef={sortTriggerRef}
              align="end"
              className="min-w-[160px] rounded-xl border border-line bg-panel p-1 shadow-elev-md"
            >
              {(
                [
                  ['players', 'Most players'],
                  ['blinds', 'Blinds'],
                ] as const
              ).map(([id, label]) => (
                <Button
                  variant={sort === id ? 'segmentSelected' : 'segment'}
                  key={id}
                  type="button"
                  className="h-auto w-full justify-start px-3 py-2 text-left font-semibold"
                  onClick={() => {
                    setSort(id);
                    setSortOpen(false);
                  }}
                >
                  {label}
                </Button>
              ))}
            </AnchoredMenu>
          </div>
        </div>
      </div>


      {!loaded && !error ? (
        <p className="text-sm text-muted">Loading public tables…</p>
      ) : error && !loaded ? (
        <p className="text-sm text-muted">Could not load public tables.</p>
      ) : visible.length > 0 ? (
        <div className="flex flex-col gap-3">
          {visible.map((table) => (
            <TableCard
              key={table.tableId}
              table={table}
              signedIn={signedIn}
              busy={busyId === table.tableId}
              onSit={(t) => void sit(t)}
              onGuestSit={setGuestGate}
            />
          ))}
        </div>
      ) : visiblePresets.length === 0 ? (
        <div className="surface-empty-lg text-sm text-muted">
          {visibleContests.length > 0 ? 'No cash tables match these filters.' : 'No tables match these filters.'}
        </div>
      ) : null}

      {visiblePresets.length > 0 ? (
        <section aria-labelledby="public-presets-title" className="flex flex-col gap-3">
          <div>
            <h2 id="public-presets-title" className="font-display text-lg font-bold text-primary">
              Preset tables
            </h2>
            <p className="text-sm text-muted">Pick a stake and we&apos;ll find you a seat.</p>
          </div>
          <StakePresets
            presets={visiblePresets}
            signedIn={signedIn}
            balance={balance}
            searchingStake={match.searchingStake}
            secondsLeft={match.secondsLeft}
            onSit={(stakeId) => void match.sitDown(stakeId, onStartMatch)}
            onCancel={match.cancel}
            onGuestSit={setGuestGate}
          />
        </section>
      ) : null}

      <FindSeatBar
        tables={tables}
        loaded={loaded}
        balance={balance}
        signedIn={signedIn}
        onStart={onStartMatch}
        match={match}
        fallbackStakeId={stake}
      />
      </div>

      <Modal
        open={Boolean(guestGate)}
        onClose={() => setGuestGate(null)}
        labelledBy="public-gate-title"
        zClass="z-[90]"
        panelClassName="border border-[#D9CDD5] bg-[#FBF7F4] text-[#1E0536] shadow-[0_20px_50px_rgba(30,5,54,0.28)]"
        contentClassName="p-5 sm:p-6"
      >
        {guestGate ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="public-gate-title" className="font-display text-xl font-bold text-[#1E0536]">
                  Sign in to sit down
                </h2>
                <p className="mt-1 text-sm text-[#5E4E6E]">
                  Free account
                  {startingChipGrant != null ? ` · ${formatMoneyLabel(startingChipGrant)} starter chips` : ''} · no real money.
                </p>
              </div>
              <IconButton
                variant="close"
                onClick={() => setGuestGate(null)}
                label="Close"
                icon={<ShellIcon name="close" size={18} />}
              />
            </div>
            <div className="mt-4 rounded-xl border border-[#E4D9E1] bg-[#F3ECF0] px-3.5 py-2.5 text-xs font-semibold text-[#1E0536]">
              After you sign in: {guestGate.label} · {guestGate.blinds} · take a seat
            </div>
            <div className="mt-4 flex flex-col gap-2.5">
              <Button
                href={authHref('sign-up', guestGate.returnTo)}
                variant="gold"
                className="min-h-12 w-full rounded-[14px] px-4"
              >
                Join free
              </Button>
              <p className="text-center text-[13px] text-[#5E4E6E]">
                Already playing?{' '}
                <Link
                  href={authHref('sign-in', guestGate.returnTo)}
                  className="font-semibold text-[#1E0536] underline-offset-2 hover:underline"
                >
                  Sign in
                </Link>
              </p>
              <Link
                href="/solo"
                className="mt-1 text-center text-xs font-semibold text-[#5E4E6E] underline-offset-4 hover:text-[#1E0536] hover:underline"
              >
                Not now — play offline as a guest
              </Link>
            </div>
          </>
        ) : null}
      </Modal>
    </div>
  );
}

function StakePresets({
  presets,
  signedIn,
  balance,
  searchingStake,
  secondsLeft,
  onSit,
  onCancel,
  onGuestSit,
}: {
  presets: StakePreset[];
  signedIn: boolean;
  balance: number | null;
  searchingStake: string | null;
  secondsLeft: number | null;
  onSit: (stakeId: string) => void;
  onCancel: () => void;
  onGuestSit: (context: { label: string; blinds: string; returnTo: string }) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        {presets.map((preset) => {
          const short = balance != null && balance < preset.buyIn;
          const finding = searchingStake === preset.id;
          const label = short ? 'Not enough chips' : 'Sit down';
          return (
            <article key={preset.id} className="surface-card flex flex-col justify-between gap-3 p-4">
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{preset.label} stakes</p>
                <p className="font-display text-[28px] font-bold leading-none text-primary">
                  {preset.smallBlind}/{preset.bigBlind}
                </p>
                <p className="mt-2 text-sm text-muted">Buy-in {formatMoneyLabel(preset.buyIn)}</p>
              </div>
              {finding ? (
                <div className="flex flex-col gap-2">
                  <p className="text-center text-sm text-muted" role="status">
                    Finding a seat…{secondsLeft != null ? ` ${secondsLeft}s` : ''}
                  </p>
                  <Button variant="ghost" type="button" onClick={onCancel} className="min-h-11 w-full">
                    Cancel
                  </Button>
                </div>
              ) : signedIn ? (
                <Button
                  variant="gold"
                  type="button"
                  disabled={short || searchingStake != null}
                  aria-label={`${label}, ${preset.label} stakes`}
                  onClick={() => onSit(preset.id)}
                  className="min-h-11 w-full"
                >
                  {label}
                </Button>
              ) : (
                <Button
                  variant="gold"
                  type="button"
                  aria-label={`Sign in to sit, ${preset.label} stakes`}
                  onClick={() =>
                    onGuestSit({
                      label: `${preset.label} Stakes`,
                      blinds: `${preset.smallBlind}/${preset.bigBlind}`,
                      returnTo: `/public?stake=${encodeURIComponent(preset.id)}`,
                    })
                  }
                  className="min-h-11 w-full"
                >
                  Sign in to sit
                </Button>
              )}
            </article>
          );
        })}
    </div>
  );
}

function FilterChip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      variant={on ? 'segmentSelected' : 'segment'}
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="h-auto shrink-0 whitespace-nowrap py-1.5"
    >
      {children}
    </Button>
  );
}
