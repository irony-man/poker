'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DEFAULT_STAKE_ID, validateStakes } from '@poker/protocol';
import { ChoiceRow } from '@/components/ChoiceRow';
import { BotGroupPicker } from '@/components/BotGroupPicker';
import { FriendInvitePicker } from '@/components/FriendInvitePicker';
import { ShellIcon } from '@/components/ShellIcon';
import {
  CUSTOM_STAKE_ID,
  presetStakeSelection,
  type StakeSelection,
} from '@/components/StakeChoiceRow';
import { Button } from '@/components/ui/Button';
import { RoomCodeInput } from '@/components/ui/RoomCodeInput';
import { TextField } from '@/components/ui/TextField';
import { SeatRing, type SeatMark } from '@/features/play/SeatRing';
import { StakeCards } from '@/features/play/StakeCards';
import { createTable, fetchPublicBotGroupsWithLabels, type BotGroupLabels, type PublicBotGroup } from '@/lib/api';
import { DEFAULT_BOT_GROUP_LABELS } from '@/lib/api';
import { formatMoneyLabel } from '@/lib/currency';
import { plural } from '@/lib/homeData';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { markFeatureSeen } from '@/lib/newFeatures';
import { useSession } from '@/lib/store';
import { loadSavedTableColorId } from '@/lib/tableColors';

const SEAT_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9] as const;

function customSelection(text: { smallBlind: string; bigBlind: string; stack: string }): StakeSelection {
  const smallBlind = Number(text.smallBlind);
  const bigBlind = Number(text.bigBlind);
  const stack = Number(text.stack);
  const missing = !text.smallBlind || !text.bigBlind || !text.stack;
  return {
    smallBlind,
    bigBlind,
    stack,
    error: missing ? 'Enter blinds and a starting stack' : validateStakes(smallBlind, bigBlind, stack),
  };
}

export function HostTableForm({
  sessionToken,
  ensureSession,
  disabled,
  onError,
}: {
  sessionToken: string | null;
  ensureSession: () => Promise<{ name: string; sessionToken: string }>;
  disabled?: boolean;
  onError: (message: string | null) => void;
}) {
  const router = useRouter();
  const userId = useSession((s) => s.userId);
  const avatarId = useSession((s) => s.avatarId);
  const avatarUrl = useSession((s) => s.avatarUrl);
  const balance = useSession((s) => s.chipBalance);
  const [tableColorId, setTableColorId] = useState(0);
  useEffect(() => {
    setTableColorId(loadSavedTableColorId());
  }, []);
  const [maxSeats, setMaxSeats] = useState(6);
  const [botCount, setBotCount] = useState(0);
  const [botGroups, setBotGroups] = useState<PublicBotGroup[]>([]);
  const [botGroupLabels, setBotGroupLabels] = useState<BotGroupLabels>([...DEFAULT_BOT_GROUP_LABELS]);
  const [botGroupId, setBotGroupId] = useState<string | null>(null);
  const [hostStakeId, setHostStakeId] = useState(DEFAULT_STAKE_ID);
  const [stakes, setStakes] = useState<StakeSelection>(() => presetStakeSelection(DEFAULT_STAKE_ID));
  const [custom, setCustom] = useState(() => {
    const s = presetStakeSelection(DEFAULT_STAKE_ID);
    return { smallBlind: String(s.smallBlind), bigBlind: String(s.bigBlind), stack: String(s.stack) };
  });
  const lastPreset = useRef(DEFAULT_STAKE_ID);
  const [customRoomCode, setCustomRoomCode] = useState('');
  const [inviteFriendIds, setInviteFriendIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const maxBots = Math.max(0, maxSeats - 1);
  const maxFriendInvites = Math.min(8, Math.max(0, maxSeats - botCount - 1));
  const codePreview = customRoomCode.trim();
  const isCustom = hostStakeId === CUSTOM_STAKE_ID;

  useEffect(() => {
    if (botCount > maxBots) setBotCount(maxBots);
  }, [maxSeats, botCount, maxBots]);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicBotGroupsWithLabels().then(({ groups, labels }) => {
      if (cancelled) return;
      setBotGroups(groups);
      setBotGroupLabels(labels);
      setBotGroupId((cur) => {
        if (cur && groups.some((g) => g.id === cur)) return cur;
        return groups.find((g) => g.isDefault)?.id ?? groups[0]?.id ?? null;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (inviteFriendIds.length > maxFriendInvites) {
      setInviteFriendIds((ids) => ids.slice(0, maxFriendInvites));
    }
  }, [maxFriendInvites, inviteFriendIds.length]);

  useEffect(() => {
    if (isCustom) setStakes(customSelection(custom));
  }, [isCustom, custom]);

  function selectStake(id: string) {
    if (id === CUSTOM_STAKE_ID) {
      if (hostStakeId !== CUSTOM_STAKE_ID) {
        const seed = presetStakeSelection(lastPreset.current);
        setCustom({
          smallBlind: String(seed.smallBlind),
          bigBlind: String(seed.bigBlind),
          stack: String(seed.stack),
        });
      }
    } else {
      lastPreset.current = id;
      setStakes(presetStakeSelection(id));
    }
    setHostStakeId(id);
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (stakes.error) {
      onError(stakes.error);
      return;
    }
    enterMobileFullscreen();
    setBusy(true);
    onError(null);
    try {
      const session = await ensureSession();
      const code = customRoomCode.trim();
      if (code && !/^\d{4,8}$/.test(code)) {
        onError('Room code must be 4–8 digits');
        setBusy(false);
        return;
      }
      const table = await createTable(
        {
          name: `${session.name}'s Table`,
          smallBlind: stakes.smallBlind,
          bigBlind: stakes.bigBlind,
          buyIn: stakes.stack,
          turnTimeMs: 20000,
          maxSeats,
          botCount,
          ...(botCount > 0 && botGroupId ? { botGroupId } : {}),
          isPrivate: true,
          lobby: true,
          ...(code ? { inviteCode: code } : {}),
          inviteFriendIds,
        },
        session.sessionToken,
      );
      router.push(`/table/${table.tableId}?invite=${table.inviteCode}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  const locked = disabled || busy;
  const youSeats = userId ? 1 : 0;
  const seats: SeatMark[] = Array.from({ length: maxSeats }, (_, i) => {
    if (i < youSeats) return 'you';
    if (i < youSeats + botCount) return 'bot';
    return 'empty';
  });
  const after =
    balance != null && !stakes.error && Number.isFinite(stakes.stack) ? balance - stakes.stack : null;
  const moreSummary = `${botCount === 0 ? 'No bots' : `${botCount} ${plural(botCount, 'bot', 'bots')}`} · ${
    codePreview ? `Room code ${codePreview}` : 'Room code auto-generated'
  } · Anyone with the code can join`;

  return (
    <form onSubmit={onCreate} className="grid items-start gap-6 pb-6 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,20rem)] xl:pb-0">
      <div className="surface-card flex flex-col gap-7 p-5 sm:p-7">
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.07em] text-muted">1 · Stakes</h2>
            <p className="text-xs text-muted">Blinds · starting stack</p>
          </div>
          <StakeCards selected={hostStakeId} onSelect={selectStake} disabled={locked} allowCustom />
          {isCustom ? (
            <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-3">
              {(
                [
                  ['smallBlind', 'Small blind'],
                  ['bigBlind', 'Big blind'],
                  ['stack', 'Buy-in'],
                ] as const
              ).map(([key, label]) => (
                <TextField
                  key={key}
                  variant="hud"
                  label={label}
                  value={custom[key]}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 7);
                    setCustom((c) => ({ ...c, [key]: digits }));
                  }}
                  className="tabular-nums"
                  inputMode="numeric"
                  autoComplete="off"
                  disabled={locked}
                />
              ))}
            </div>
          ) : null}
          {isCustom ? (
            <p className={stakes.error ? 'text-xs font-medium text-danger' : 'text-xs text-muted'} role={stakes.error ? 'alert' : undefined}>
              {stakes.error ??
                (stakes.bigBlind > 0 ? `${Math.round(stakes.stack / stakes.bigBlind)} big blinds deep` : '')}
            </p>
          ) : null}
        </section>

        <div className="border-t border-line" />

        <section className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.07em] text-muted">2 · Seats</h2>
            <p className="mt-0.5 text-xs text-muted">6-handed is the sweet spot for friends</p>
          </div>
          <ChoiceRow
            name="host-seats"
            selected={maxSeats}
            options={SEAT_OPTIONS}
            onSelect={setMaxSeats}
            disabled={locked}
            variant="segmented"
            trackClassName="w-full max-w-full flex-nowrap overflow-x-auto lg:w-auto"
            optionClassName="min-h-11 min-w-0 flex-1 px-1.5 font-display text-sm normal-case tracking-normal sm:px-2 sm:text-base"
          />
        </section>

        <div className="border-t border-line" />

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.07em] text-muted">3 · Bots & room code</h2>
              <p className="mt-0.5 text-xs text-muted">{moreSummary}</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={moreOpen}
              onClick={() => {
                setMoreOpen((v) => !v);
                if (!moreOpen && botGroups.length > 0) markFeatureSeen('host-bot-groups');
              }}
            >
              Customize
              <ShellIcon name="chevron-down" size={16} className={moreOpen ? 'rotate-180' : ''} />
            </Button>
          </div>
          {moreOpen ? (
            <div className="flex flex-col gap-4">
              <ChoiceRow
                label="Starting bots"
                name="host-bots"
                selected={botCount}
                options={Array.from({ length: maxBots + 1 }, (_, n) => n)}
                onSelect={setBotCount}
                format={(n) => (n === 0 ? 'None' : String(n))}
                disabled={locked}
                variant="segmented"
                optionClassName="min-h-10 min-w-10 px-2 normal-case tracking-normal"
              />
              {botCount > 0 && botGroups.length > 0 ? (
                <BotGroupPicker
                  groups={botGroups}
                  labels={botGroupLabels}
                  name="host-bot-group"
                  selectedId={botGroupId ?? botGroups[0]!.id}
                  onSelect={setBotGroupId}
                  disabled={locked}
                />
              ) : null}
              <RoomCodeInput
                variant="hud"
                label="Room code (optional)"
                value={customRoomCode}
                onChange={setCustomRoomCode}
                help="Leave blank to auto-generate, or enter 4–8 digits"
                disabled={locked}
              />
            </div>
          ) : null}
        </section>

        <div className="border-t border-line" />

        <section>
          <h2 className="text-xs font-semibold uppercase tracking-[0.07em] text-muted">
            4 · Invite friends <span className="font-normal normal-case tracking-normal">(optional)</span>
          </h2>
          <div className="mt-3">
            {sessionToken ? (
              <FriendInvitePicker
                sessionToken={sessionToken}
                selectedIds={inviteFriendIds}
                onChange={setInviteFriendIds}
                disabled={locked}
                maxSelect={Math.max(0, maxFriendInvites)}
                help={
                  maxFriendInvites === 0
                    ? 'Free a seat (reduce bots) to invite friends.'
                    : 'They get a table invite in Friends. Anyone with the room code can still join.'
                }
              />
            ) : (
              <p className="text-sm text-muted">
                Friends lists need an account. Anyone can still join with your room code.
              </p>
            )}
          </div>
        </section>
      </div>

      <aside className="surface-card flex flex-col gap-4 p-5 sm:p-6 xl:sticky xl:top-6">
        <h2 className="font-display text-lg font-bold text-primary">Your table</h2>
        <div className="flex justify-center py-1">
          <SeatRing
            seats={seats}
            you={userId ? { userId, avatarId, avatarUrl } : undefined}
            tableColorId={tableColorId}
          />
        </div>
        <dl className="flex flex-col gap-2.5 text-sm">
          <Row k="Blinds" v={stakes.error ? '—' : `${stakes.smallBlind} / ${stakes.bigBlind}`} />
          <Row k="Buy-in" v={stakes.error ? '—' : `${formatMoneyLabel(stakes.stack)} chips`} />
          <Row k="Seats" v={String(maxSeats)} />
          <Row k="Bots" v={botCount === 0 ? 'None' : String(botCount)} />
          <Row
            k="Invites"
            v={
              inviteFriendIds.length === 0
                ? 'Room code only'
                : `${inviteFriendIds.length} ${plural(inviteFriendIds.length, 'friend', 'friends')}`
            }
          />
        </dl>
        <div className="border-t border-line" />
        {after != null ? (
          <p className={`flex items-center gap-2 text-[13px] ${after < 0 ? 'text-danger' : 'text-primary'}`}>
            <ShellIcon name="cards" size={16} />
            You&apos;ll have <span className="font-semibold tabular-nums">{formatMoneyLabel(after)}</span> chips after
            buy-in
          </p>
        ) : null}
        <Button variant="unstyled"
          disabled={locked || !!stakes.error}
          type="submit"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-[14px] bg-sidebar px-4 text-sm font-semibold text-on-chrome shadow-sm transition hover:bg-sidebar/90 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
        >
          {busy ? 'Creating…' : sessionToken ? 'Create private table' : 'Sign in to create table'}
        </Button>
        <p className="text-center text-xs text-muted">
          {inviteFriendIds.length > 0
            ? 'Invites are sent instantly.'
            : "You'll get a room code to share."}
        </p>
      </aside>

      <div className="sticky bottom-0 z-20 -mx-4 -mb-4 flex items-center justify-between gap-3 border-t border-line bg-panel px-4 py-3 shadow-[0_-6px_20px_rgb(29_4_50/0.08)] md:-mx-10 md:px-10 xl:hidden">
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-bold text-primary">
            {stakes.error ? 'Check blinds' : `${stakes.smallBlind} / ${stakes.bigBlind} · ${maxSeats} seats`}
          </p>
          <p className="truncate text-xs text-muted">
            {stakes.error ? stakes.error : `Buy-in ${formatMoneyLabel(stakes.stack)} chips`}
          </p>
        </div>
        <Button variant="unstyled"
          disabled={locked || !!stakes.error}
          type="submit"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[12px] bg-sidebar px-4 text-sm font-semibold text-on-chrome shadow-sm transition hover:bg-sidebar/90 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
        >
          {busy ? 'Creating…' : sessionToken ? 'Create table' : 'Sign in'}
        </Button>
      </div>
    </form>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{k}</dt>
      <dd className="font-semibold tabular-nums text-primary">{v}</dd>
    </div>
  );
}
