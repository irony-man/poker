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
import { Button, buttonClass } from '@/components/ui/Button';
import { RoomCodeInput } from '@/components/ui/RoomCodeInput';
import { TextField } from '@/components/ui/TextField';
import { StakeCards } from '@/features/play/StakeCards';
import { createTable, fetchPublicBotGroupsWithLabels, type BotGroupLabels, type PublicBotGroup } from '@/lib/api';
import { DEFAULT_BOT_GROUP_LABELS } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatMoneyLabel } from '@/lib/currency';
import { plural } from '@/lib/homeData';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { markFeatureSeen } from '@/lib/newFeatures';
import { useSession } from '@/lib/store';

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

function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <Button
      variant="row"
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="gap-2.5 px-0"
    >
      <span className={buttonClass(checked ? 'switchOn' : 'switch', 'md', 'shrink-0')}>
        <span
          className={cn(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-elev-sm transition',
            checked ? 'left-5' : 'left-0.5',
          )}
        />
      </span>
      {label}
    </Button>
  );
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
  const sessionName = useSession((s) => s.name);
  const [tableName, setTableName] = useState('');
  const nameTouched = useRef(false);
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
  const [isPrivate, setIsPrivate] = useState(true);
  const [fillEmpty, setFillEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const maxBots = Math.max(0, maxSeats - 1);
  const maxFriendInvites = Math.min(8, Math.max(0, maxSeats - botCount - 1));
  const fillBots = fillEmpty;
  const isCustom = hostStakeId === CUSTOM_STAKE_ID;

  useEffect(() => {
    if (!nameTouched.current) {
      setTableName(sessionName ? `${sessionName}'s Table` : '');
    }
  }, [sessionName]);

  useEffect(() => {
    if (fillEmpty) {
      setBotCount(maxBots);
      return;
    }
    if (botCount > maxBots) setBotCount(maxBots);
  }, [maxSeats, botCount, maxBots, fillEmpty]);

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

  function setFillBots(on: boolean) {
    setFillEmpty(on);
    setBotCount(on ? maxBots : 0);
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
      const name = tableName.trim() || `${session.name}'s Table`;
      const table = await createTable(
        {
          name,
          smallBlind: stakes.smallBlind,
          bigBlind: stakes.bigBlind,
          buyIn: stakes.stack,
          turnTimeMs: 20000,
          maxSeats,
          botCount,
          ...(botCount > 0 && botGroupId ? { botGroupId } : {}),
          isPrivate,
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
  const hostCta = busy
    ? 'Creating…'
    : sessionToken
      ? 'Host table'
      : 'Sign in to host table';
  const mobileCta = busy
    ? 'Creating…'
    : sessionToken
      ? `Host table · ${stakes.error ? 'check stack' : `${formatMoneyLabel(stakes.stack)} chips`}`
      : 'Sign in to host table';

  return (
    <form onSubmit={onCreate} className="host-form flex flex-col gap-4 pb-28 md:pb-0">
      <div className="host-card overflow-hidden rounded-[24px]">
        <div className="flex flex-col gap-5 p-4 sm:p-6">
          <TextField
            variant="form"
            label="Table name"
            value={tableName}
            onChange={(e) => {
              nameTouched.current = true;
              setTableName(e.target.value.slice(0, 64));
            }}
            autoComplete="off"
            disabled={locked}
            placeholder="Your table"
          />

          <section className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Stakes</p>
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
                    variant="form"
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
            {isCustom || stakes.error ? (
              <p
                className={stakes.error ? 'text-xs font-medium text-danger' : 'text-xs text-muted'}
                role={stakes.error ? 'alert' : undefined}
              >
                {stakes.error ??
                  (stakes.bigBlind > 0 ? `${Math.round(stakes.stack / stakes.bigBlind)} big blinds deep` : '')}
              </p>
            ) : null}
          </section>

          <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Seats</p>
            </div>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Seats">
              {SEAT_OPTIONS.map((n) => {
                const on = maxSeats === n;
                return (
                  <Button
                    key={n}
                    variant={on ? 'choiceSelected' : 'choice'}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={locked}
                    onClick={() => setMaxSeats(n)}
                    className="min-w-10"
                  >
                    {n}
                  </Button>
                );
              })}
            </div>
          </section>

          <section className="host-invite rounded-[20px] border border-line bg-page/55 p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-primary">
                Invite friends
              </h2>
              {inviteFriendIds.length > 0 ? (
                <p className="text-xs font-semibold text-sidebar">
                  {inviteFriendIds.length} {plural(inviteFriendIds.length, 'friend', 'friends')} selected
                </p>
              ) : null}
            </div>
            <div className="mt-3">
              {sessionToken ? (
                <FriendInvitePicker
                  sessionToken={sessionToken}
                  selectedIds={inviteFriendIds}
                  onChange={setInviteFriendIds}
                  disabled={locked}
                  maxSelect={Math.max(0, maxFriendInvites)}
                  previewLimit={6}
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

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Toggle
                checked={isPrivate}
                onChange={setIsPrivate}
                disabled={locked}
                label="Private · code only"
              />
              <div className="rounded-xl border border-brass/60 bg-brass/10 px-3 py-1.5">
                <Toggle
                  checked={fillBots}
                  onChange={setFillBots}
                  disabled={locked}
                  label="Fill empty seats with bots"
                />
                <p className="text-xs text-muted">Bots sit in any open seat so your game starts right away.</p>
              </div>
            </div>
            <Button
              variant="gold"
              disabled={locked || !!stakes.error}
              type="submit"
              className="hidden min-h-12 px-6 md:inline-flex"
            >
              {hostCta}
            </Button>
          </div>

          <p className="text-xs text-muted">100% free · play money only · no real money</p>

          <div className="border-t border-line pt-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted">
                {botCount === 0 ? 'No bots' : `${botCount} ${plural(botCount, 'bot', 'bots')}`}
                {' · '}
                {customRoomCode.trim() ? `Room code ${customRoomCode.trim()}` : 'Room code auto-generated'}
              </p>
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
              <div className="mt-4 flex flex-col gap-4">
                <ChoiceRow
                  label="Starting bots"
                  name="host-bots"
                  selected={botCount}
                  options={Array.from({ length: maxBots + 1 }, (_, n) => n)}
                  onSelect={(n) => {
                    setBotCount(n);
                    setFillEmpty(n > 0 && n >= maxBots);
                  }}
                  format={(n) => (n === 0 ? 'None' : String(n))}
                  disabled={locked}
                  variant="segmented"
                  optionClassName="min-h-10 min-w-10 px-2"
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
                  variant="form"
                  label="Room code (optional)"
                  value={customRoomCode}
                  onChange={setCustomRoomCode}
                  help="Leave blank to auto-generate, or enter 4–8 digits"
                  disabled={locked}
                />
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="sticky bottom-[-1rem] z-20 -mx-4 -mb-4 border-t border-line bg-page px-4 py-3 shadow-soft md:hidden">
        <Button
          variant="gold"
          disabled={locked || !!stakes.error}
          type="submit"
          className="min-h-12 w-full"
        >
          {mobileCta}
        </Button>
      </div>
    </form>
  );
}
