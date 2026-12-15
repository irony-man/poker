'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { partitionBotGroupsByLabel } from '@poker/engine';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { ChoiceRow } from '@/components/ui/ChoiceRow';
import { choiceSoftCardClass } from '@/components/ui/choiceStyles';
import { authHref } from '@/lib/authRedirect';
import type { BotGroupLabels, PublicBotGroup } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { OfflineSessionSnapshot } from '@/lib/offlineSession';
import { loadSavedTableColorId, tableColorPreset } from '@/lib/tableColors';
import { LobbyPageHead } from '@/components/LobbyPageArt';

/** Seats the offline table already accepts. */
const SEAT_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9] as const;

/** Same id the offline table writes into a saved hand. */
const HUMAN_ID = 'offline-human';

export function OfflineArena({
  signedIn,
  displayName,
  heroUserId,
  seats,
  onSeats,
  groups,
  labels,
  groupsReady,
  selectedId,
  onSelectGroup,
  savedSession,
  onStart,
  onResume,
}: {
  signedIn: boolean;
  displayName: string;
  heroUserId: string | null;
  seats: number;
  onSeats: (seats: number) => void;
  groups: PublicBotGroup[];
  labels: BotGroupLabels;
  groupsReady: boolean;
  selectedId: string | null;
  onSelectGroup: (id: string) => void;
  savedSession: OfflineSessionSnapshot | null;
  onStart: () => void;
  onResume: () => void;
}) {
  const rows = useMemo(
    () => partitionBotGroupsByLabel(groups, labels).filter((row) => row.groups.length > 0),
    [groups, labels],
  );
  const [labelId, setLabelId] = useState<string | null>(null);
  const featured = groups.filter((group) => group.hotOfflineNav);
  const selected = groups.find((group) => group.id === selectedId) ?? null;
  const activeRow =
    rows.find((row) => row.label.id === labelId) ??
    rows.find((row) => row.groups.some((group) => group.id === selectedId)) ??
    rows[0] ??
    null;

  const pickStep = groupsReady && featured.length > 0 ? 1 : 0;
  const sizeStep = groupsReady ? (pickStep > 0 ? 2 : 1) : 0;
  const opponentStep =
    groupsReady && rows.length > 0 ? (pickStep > 0 ? 3 : 2) : 0;

  const sizeLabel = seats === 2 ? 'Heads-up' : `${seats}-handed`;
  const botsLabel = selected
    ? lineupLabel(rows, selected)
    : groupsReady
      ? 'No lineup published'
      : 'Loading lineups';
  const canDeal = groupsReady;

  function chooseGroup(id: string) {
    onSelectGroup(id);
    const row = rows.find((item) => item.groups.some((group) => group.id === id));
    if (row) setLabelId(row.label.id);
  }

  function deal(event: FormEvent) {
    event.preventDefault();
    if (!canDeal) return;
    onStart();
  }

  return (
    <div className="flex flex-col gap-5">
      {!signedIn ? <GuestBanner /> : null}

      <LobbyPageHead
        hero={{ tone: 'dark', height: 360 }}
        className="lobby-art-bleed"
        eyebrow="Solo practice"
        title="Offline arena"
        subtitle="Play bots anytime. Practice chips only. Your wallet is never touched."
        artSrc="/art/art-solo-bots.webp"
        artAlt="Kabir vs bot opponents"
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,20rem)]">
        <form
          id="offline-arena"
          onSubmit={deal}
          className="surface-card flex min-w-0 flex-col gap-7 p-5 sm:p-7"
        >
          {pickStep > 0 ? (
            <>
              <section className="flex flex-col gap-3">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.07em] text-muted">
                    {pickStep} · Pick a table
                  </h2>
                  <p className="text-xs text-muted">Choosing one selects that lineup.</p>
                </div>
                <div className="flex gap-3 overflow-x-auto overflow-y-hidden pb-1 lg:overflow-visible">
                  {featured.map((group) => (
                    <FeaturedLineup
                      key={group.id}
                      group={group}
                      selected={group.id === selectedId}
                      wide={featured.length > 1}
                      onSelect={() => chooseGroup(group.id)}
                    />
                  ))}
                </div>
              </section>
              <div className="border-t border-line" />
            </>
          ) : null}

          <section className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.07em] text-muted">
                {sizeStep > 0 ? `${sizeStep} · Table size` : 'Table size'}
              </h2>
              <p className="text-xs text-muted">
                {seats === 2 ? 'Heads-up. You and 1 bot.' : `${seats}-handed. You and ${seats - 1} bots.`}
              </p>
            </div>
            <ChoiceRow
              name="offline-seats"
              selected={seats}
              options={SEAT_OPTIONS}
              onSelect={onSeats}
              variant="segmented"
              trackClassName="w-full lg:w-auto"
              optionClassName="min-h-10 min-w-9 px-2 font-display text-base normal-case tracking-normal"
            />
          </section>

          <div className="border-t border-line" />

          <section className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex min-w-0 flex-col gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-[0.07em] text-muted">
                  {opponentStep > 0 ? `${opponentStep} · Opponents` : 'Opponents'}
                </h2>
                {rows.length > 1 && activeRow ? (
                  <ChoiceRow
                    name="offline-lineup-type"
                    selected={activeRow.label.id}
                    options={rows.map((row) => row.label.id)}
                    onSelect={setLabelId}
                    format={(id) => {
                      const row = rows.find((item) => item.label.id === id);
                      return row ? `${row.label.name} · ${row.groups.length}` : id;
                    }}
                    variant="segmented"
                    trackClassName="w-full max-w-full overflow-x-auto overflow-y-hidden"
                    optionClassName="min-h-10 shrink-0 whitespace-nowrap px-3 text-sm font-semibold"
                  />
                ) : null}
              </div>
              {rows.length > 1 ? (
                <p className="max-w-sm text-xs text-muted xl:text-right">
                  Lineups are grouped by type. The table seats the one you pick.
                </p>
              ) : null}
            </div>

            {!groupsReady ? (
              <p className="text-sm text-muted">Loading lineups…</p>
            ) : activeRow ? (
              <div
                role="radiogroup"
                aria-label={activeRow.label.name}
                className="grid grid-cols-2 gap-2.5 lg:grid-cols-4"
              >
                {activeRow.groups.map((group) => (
                  <LineupCard
                    key={group.id}
                    group={group}
                    selected={group.id === selectedId}
                    onSelect={() => chooseGroup(group.id)}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">
                You can still deal. Named lineups show up here when the site publishes them.
              </p>
            )}
          </section>
        </form>

        <aside className="flex flex-col gap-4">
          <section className="surface-card hidden flex-col gap-4 p-5 sm:p-6 xl:flex">
            <h2 className="font-display text-lg font-bold text-primary">Ready to deal</h2>
            <FeltPreview
              seats={seats}
              names={botNames(selected)}
              heroUserId={heroUserId}
              heroName={displayName}
            />
            <div className="flex flex-col gap-2">
              <SummaryRow label="Table" value={sizeLabel} />
              <SummaryRow label="Bots" value={botsLabel} />
              <SummaryRow label="Stakes" value="Practice chips" />
            </div>
            <Button type="submit" form="offline-arena" variant="ink" disabled={!canDeal} className="min-h-12 w-full">
              <PlayIcon />
              {startLabel(seats)}
            </Button>
          </section>

          {savedSession ? (
            <ResumeCard
              detail={resumeDetail(savedSession, groups)}
              onResume={onResume}
            />
          ) : !signedIn ? (
            <GuestProgressCard />
          ) : null}
        </aside>
      </div>

      <div className="sticky bottom-[-5rem] z-10 -mx-4 border-t border-line bg-page px-4 py-3 sm:bottom-[-6rem] md:-mx-10 md:px-10 xl:hidden">
        <div className="mb-2 flex items-baseline justify-between gap-3 text-xs text-muted">
          <span className="min-w-0 truncate">
            {selected ? `${selected.name} · ${sizeLabel}` : sizeLabel}
          </span>
          <span className="shrink-0">Practice chips</span>
        </div>
        <Button type="submit" form="offline-arena" variant="ink" disabled={!canDeal} className="min-h-12 w-full">
          <PlayIcon />
          {startLabel(seats)}
        </Button>
      </div>
    </div>
  );
}

function FeaturedLineup({
  group,
  selected,
  wide,
  onSelect,
}: {
  group: PublicBotGroup;
  selected: boolean;
  wide: boolean;
  onSelect: () => void;
}) {
  const description = group.description?.trim() ?? '';
  const names = botNames(group);
  return (
    <Button variant="unstyled"
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={choiceSoftCardClass(
        selected,
        cn(
          'flex shrink-0 flex-col overflow-hidden rounded-2xl border text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar',
          wide ? 'w-52 lg:w-auto lg:min-w-0 lg:flex-1' : 'w-full max-w-sm',
        ),
      )}
    >
      <div className="relative flex h-24 items-center justify-center bg-chrome [--on-chrome:255_255_255]">
        {group.id === 'medium' ? (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-[#E8C15A] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1E0536]">
            Featured
          </span>
        ) : null}
        <FaceRow names={names} size={40} />
      </div>
      <span className="flex flex-col gap-1 px-4 py-3.5">
        <span className="flex items-start justify-between gap-2">
          <span className={cn('text-base font-bold leading-5', selected ? 'text-sidebar' : 'text-primary')}>
            {group.name}
          </span>
          {selected ? (
            <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-sidebar text-on-chrome">
              <ShellIcon name="check" size={12} />
            </span>
          ) : null}
        </span>
        {description ? (
          <span className="text-[13px] leading-5 text-muted">{description}</span>
        ) : null}
      </span>
    </Button>
  );
}

function LineupCard({
  group,
  selected,
  onSelect,
}: {
  group: PublicBotGroup;
  selected: boolean;
  onSelect: () => void;
}) {
  const description = group.description?.trim() ?? '';
  return (
    <Button variant="unstyled"
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={choiceSoftCardClass(
        selected,
        'min-h-[4.25rem] rounded-2xl border px-3.5 py-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar',
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className={cn('block truncate text-sm font-bold', selected ? 'text-sidebar' : 'text-primary')}>
          {group.name}
        </span>
        {selected ? (
          <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-sidebar text-on-chrome">
            <ShellIcon name="check" size={12} />
          </span>
        ) : null}
      </span>
      {description ? (
        <span className="mt-0.5 block text-xs leading-4 text-muted">{description}</span>
      ) : null}
    </Button>
  );
}

function FeltPreview({
  seats,
  names,
  heroUserId,
  heroName,
}: {
  seats: number;
  names: string[];
  heroUserId: string | null;
  heroName: string;
}) {
  const [tableColorId, setTableColorId] = useState(0);
  useEffect(() => {
    setTableColorId(loadSavedTableColorId());
  }, []);
  const preset = tableColorPreset(tableColorId);
  return (
    <div aria-hidden className="relative mx-auto h-36 w-full max-w-[17rem]">
      <div
        className="absolute inset-x-3 bottom-3 top-3 rounded-full"
        style={{
          backgroundColor: preset.swatch,
          boxShadow: `inset 0 0 0 5px rgb(${preset.feltDeep}), inset 0 0 0 7px rgb(var(--brass) / 0.35)`,
        }}
      />
      {Array.from({ length: seats }, (_, index) => {
        const point = seatPoint(index, seats);
        const botName = index === 0 ? null : names[(index - 1) % Math.max(names.length, 1)];
        return (
          <div
            key={index}
            className="absolute"
            style={{ left: point.left, top: point.top, transform: 'translate(-50%, -50%)' }}
          >
            {index === 0 ? (
              heroUserId ? (
                <span className="block rounded-full ring-2 ring-brass">
                  <PlayerAvatar userId={heroUserId} size={28} title={heroName} />
                </span>
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brass text-xs font-bold text-sidebar ring-2 ring-brass">
                  {initial(heroName)}
                </span>
              )
            ) : botName ? (
              <PlayerAvatar userId={`offline-bot:${botName}`} size={28} title={botName} />
            ) : (
              <span className="block h-7 w-7 rounded-full border border-line bg-raised" />
            )}
          </div>
        );
      })}
    </div>
  );
}

function FaceRow({ names, size }: { names: string[]; size: number }) {
  const faces = names.slice(0, 3);
  if (faces.length === 0) return null;
  return (
    <div className="flex items-center justify-center">
      {faces.map((botName, index) => (
        <div
          key={`${botName}-${index}`}
          className={cn('rounded-full ring-2 ring-page', index > 0 && '-ml-2.5')}
        >
          <PlayerAvatar userId={`offline-bot:${botName}`} size={size} title={botName} />
        </div>
      ))}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted">{label}</span>
      <span className="min-w-0 truncate text-right font-semibold text-primary">{value}</span>
    </div>
  );
}

function ResumeCard({ detail, onResume }: { detail: string; onResume: () => void }) {
  return (
    <section className="surface-card flex flex-col gap-3 p-5 sm:p-6">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 text-muted" aria-hidden>
          <RefreshIcon />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-primary">Resume last game</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{detail}</p>
        </div>
      </div>
      <Button
        type="button"
        variant="ghost"
        className="w-full shrink-0 border border-line bg-panel hover:bg-raised"
        onClick={onResume}
      >
        Resume
      </Button>
    </section>
  );
}

function GuestBanner() {
  return (
    <>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-brass-light px-3.5 py-2.5 text-sidebar sm:hidden">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold">Playing as a guest</p>
          <p className="truncate text-[11px] text-sidebar/80">No account needed · practice chips</p>
        </div>
        <Button href={authHref('sign-up', '/solo')} variant="ink" size="sm" className="shrink-0">
          Join free
        </Button>
      </div>
      <div className="hidden flex-row items-center gap-4 rounded-2xl bg-brass-light px-4 py-3 text-sidebar sm:flex">
        <ShellIcon name="sparkles" size={20} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Playing as a guest. No account needed for this table.</p>
          <p className="text-sm text-sidebar/80">
            Practice chips stay on this device. Your wallet is never touched.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <Button href={authHref('sign-up', '/solo')} variant="ink" size="sm">
            Join free
          </Button>
          <Link href={authHref('sign-in', '/solo')} className="text-sm font-semibold text-sidebar">
            Sign in
          </Link>
        </div>
      </div>
    </>
  );
}

function GuestProgressCard() {
  return (
    <section className="surface-card flex flex-col gap-3 border-brass p-5 sm:p-6">
      <div className="flex gap-2.5">
        <ShellIcon name="help" size={20} className="mt-0.5 shrink-0 text-brass" />
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-primary">Guest progress stays on this device</h2>
          <p className="mt-0.5 text-sm text-muted">
            A practice table is saved in this browser. An account is optional here.
          </p>
        </div>
      </div>
      <Button href={authHref('sign-up', '/solo')} variant="ghost" className="w-full">
        Join free
      </Button>
    </section>
  );
}

function PlayIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <polygon points="6 3 20 12 6 21 6 3" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="mt-0.5 shrink-0 text-sidebar"
      aria-hidden
    >
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function botNames(group: PublicBotGroup | null): string[] {
  return group?.names?.map((name) => name.trim()).filter(Boolean) ?? [];
}

function lineupLabel(
  rows: { label: { name: string }; groups: { id: string }[] }[],
  group: PublicBotGroup,
): string {
  const label = rows.find((row) => row.groups.some((item) => item.id === group.id))?.label.name;
  if (!label || label === group.name) return group.name;
  return `${label} · ${group.name}`;
}

function resumeDetail(session: OfflineSessionSnapshot, groups: PublicBotGroup[]): string {
  const group = session.botGroupId
    ? groups.find((item) => item.id === session.botGroupId)
    : undefined;
  const size = session.seats === 2 ? 'Heads-up' : `${session.seats}-handed`;
  const parts = [group?.name, size].filter(Boolean);
  const human = session.state.players.find((player) => player.userId === HUMAN_ID);
  if (human && Number.isFinite(human.stack)) {
    parts.push(`${new Intl.NumberFormat('en-US').format(human.stack)} practice chips`);
  }
  return parts.join(' · ');
}

function startLabel(seats: number): string {
  return seats === 2 ? 'Start heads-up game' : `Start ${seats}-handed game`;
}

function seatPoint(index: number, count: number): { left: string; top: string } {
  const angle = Math.PI / 2 + (2 * Math.PI * index) / count;
  return {
    left: `${50 + 44 * Math.cos(angle)}%`,
    top: `${50 + 40 * Math.sin(angle)}%`,
  };
}

function initial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : 'Y';
}
