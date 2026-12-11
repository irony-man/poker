'use client';

import Image from 'next/image';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MoneyAmount } from '@/components/CurrencyIcon';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { MAX_TABLE_SEATS, TableInviteFriends } from '@/components/TableInviteFriends';
import { Button } from '@/components/ui/Button';
import { cancelFriendChallenge, resendFriendChallenge, type BotGroupLabels, type PublicBotGroup } from '@/lib/api';
import { imageAssetUrl } from '@/lib/assets';
import { formatMoneyAmount } from '@/lib/currency';
import { useSession } from '@/lib/store';
import { canNativeShare as deviceCanShare, shareOrCopy } from '@/lib/share';
import { buildTableJoinLink, buildTableJoinShareText } from '@/lib/tableLink';
import { useIsNarrow } from '@/lib/tableLayout';
import {
  BOT_DIFFICULTIES,
  BOT_DIFFICULTY_COPY,
  countdownSecond,
  DEFAULT_BOT_DIFFICULTY,
  difficultyLabel,
  formatRemaining,
  formatRoomCode,
  getLobbyBannerCopy,
  getLobbySeatCoords,
  getSeatStepperState,
  getStakeLabel,
  groupBotGroups,
  isBotPlayer,
  isJustJoined,
  MIN_TABLE_SEATS,
  type BotDifficulty,
} from '@/lib/tableLobbyData';
import { useModalFocus } from '@/lib/useModalFocus';
import { useSheetSwipe } from '@/lib/useSheetSwipe';

export function TableLobby({
  table,
  userId,
  inviteCode,
  botGroups,
  botGroupLabels,
  botGroupId,
  onBotGroupChange,
  onAddBot,
  onFillBots,
  onRemoveBot,
  onSetSeats,
  onStart,
  onCancelStart,
  onLeave,
  botDifficulty = DEFAULT_BOT_DIFFICULTY,
  onBotDifficultyChange,
  voiceControl,
  soundControl,
  helpControl,
  desktopChat,
  onOpenMobileChat,
  isSpectating = false,
}: {
  table: import('@/lib/store').PublicTable;
  userId: string | null;
  inviteCode: string | null;
  botGroups: PublicBotGroup[];
  botGroupLabels?: BotGroupLabels | null;
  botGroupId: string | null;
  onBotGroupChange: (id: string) => void;
  onAddBot: (seat: number) => void;
  onFillBots: () => void;
  onRemoveBot: (seat: number) => void;
  onSetSeats: (maxSeats: number) => void;
  onStart: () => void;
  onCancelStart?: () => void;
  onLeave: () => void;
  botDifficulty?: BotDifficulty;
  onBotDifficultyChange?: (difficulty: BotDifficulty) => void;
  voiceControl?: ReactNode;
  soundControl?: ReactNode;
  helpControl?: ReactNode;
  desktopChat?: ReactNode;
  onOpenMobileChat?: () => void;
  isSpectating?: boolean;
}) {
  const narrow = useIsNarrow();
  const sessionToken = useSession((s) => s.sessionToken);
  const chat = useSession((s) => s.chat);
  const outgoingChallenges = useSession((s) => s.social?.outgoingChallenges);

  const isHost = !!userId && table.hostUserId === userId;
  const seated = useMemo(() => table.players.filter((p) => p.userId), [table.players]);
  const seatedCount = seated.length;
  const emptyCount = table.players.length - seatedCount;
  const humanIds = useMemo(
    () => seated.filter((p) => !isBotPlayer(p)).map((p) => p.userId!),
    [seated],
  );
  const host = seated.find((p) => p.userId === table.hostUserId);
  const hostName = host?.name ?? 'the host';
  const mySeatPlayer = userId ? seated.find((p) => p.userId === userId) : undefined;
  const maxSeats = table.config.maxSeats;
  const turnSeconds = Math.round(table.config.turnTimeMs / 1000);
  const formattedCode = formatRoomCode(inviteCode);
  const stakeLabel = getStakeLabel(table.config);

  const stepper = getSeatStepperState(maxSeats, seatedCount);
  const banner = getLobbyBannerCopy({
    isHost,
    seatedCount,
    maxSeats,
    table,
    hostName,
    mySeat: mySeatPlayer ? mySeatPlayer.seat : null,
  });

  const pendingInvites = useMemo(
    () => (outgoingChallenges ?? []).filter((c) => c.tableId === table.tableId),
    [outgoingChallenges, table.tableId],
  );

  const seatLayout = useMemo(
    () => getLobbySeatCoords(table.players, userId),
    [table.players, userId],
  );

  const groupedBots = useMemo(
    () => groupBotGroups(botGroups, botGroupLabels),
    [botGroups, botGroupLabels],
  );
  const selectedBotGroup =
    botGroups.find((g) => g.id === botGroupId) ?? botGroups[0] ?? null;

  const [now, setNow] = useState(() => Date.now());
  const [countSheetOpen, setCountSheetOpen] = useState(true);
  const [copiedWhat, setCopiedWhat] = useState<'code' | 'link' | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [botsModalOpen, setBotsModalOpen] = useState(false);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [desktopChatVisible, setDesktopChatVisible] = useState(true);
  const [cancelingInviteId, setCancelingInviteId] = useState<string | null>(null);
  const [resendingInviteId, setResendingInviteId] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);

  const inviteSectionRef = useRef<HTMLElement | null>(null);
  const shareModalRef = useRef<HTMLDivElement | null>(null);
  const botsModalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCanNativeShare(deviceCanShare());
  }, []);

  const startCountdownEndsAt = table.startCountdownEndsAt ?? null;
  const countingDown = typeof startCountdownEndsAt === 'number' && startCountdownEndsAt > now;
  const countSec = countdownSecond(startCountdownEndsAt, now);
  const seatsLocked = countingDown;

  useEffect(() => {
    const tmr = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tmr);
  }, []);

  useEffect(() => {
    if (countingDown) setCountSheetOpen(true);
  }, [countingDown]);

  const inviteBySeat = useMemo(() => {
    const map = new Map<number, (typeof pendingInvites)[number]>();
    for (const c of pendingInvites) {
      if (typeof c.seat === 'number') map.set(c.seat, c);
    }
    return map;
  }, [pendingInvites]);

  useModalFocus({ open: shareOpen, containerRef: shareModalRef, onClose: () => setShareOpen(false) });
  useModalFocus({ open: botsModalOpen, containerRef: botsModalRef, onClose: () => setBotsModalOpen(false) });
  const shareSwipe = useSheetSwipe({ enabled: shareOpen && narrow, onClose: () => setShareOpen(false), maxSheetWidth: 1101 });
  const botsSwipe = useSheetSwipe({ enabled: botsModalOpen && narrow, onClose: () => setBotsModalOpen(false), maxSheetWidth: 1101 });
  const countSwipe = useSheetSwipe({ enabled: countSheetOpen && narrow, onClose: () => setCountSheetOpen(false), maxSheetWidth: 1101 });

  useEffect(() => {
    if (!copiedWhat) return;
    const t = setTimeout(() => setCopiedWhat(null), 2000);
    return () => clearTimeout(t);
  }, [copiedWhat]);

  const copyText = async (text: string, what: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWhat(what);
    } catch {
      /* ignore clipboard denial */
    }
  };

  const handleNativeShare = async () => {
    if (!inviteCode) return;
    const result = await shareOrCopy({
      title: table.name || 'POKR table',
      text: buildTableJoinShareText(table.tableId, inviteCode),
      url: buildTableJoinLink(table.tableId, inviteCode),
    });
    if (result === 'copied') setCopiedWhat('link');
  };

  const openShare = () => {
    if (narrow && canNativeShare) {
      void handleNativeShare();
      return;
    }
    setShareOpen(true);
  };

  const focusInviteSection = () => {
    const el = inviteSectionRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const input = el.querySelector<HTMLInputElement>('input');
    input?.focus();
  };

  const handleResendInvite = async (challengeId: string) => {
    if (!sessionToken || resendingInviteId) return;
    setResendingInviteId(challengeId);
    try {
      await resendFriendChallenge(challengeId, { sessionToken, silent: true });
    } catch {
      /* keep current pending row */
    } finally {
      setResendingInviteId(null);
    }
  };

  const handleCancelInvite = async (challengeId: string) => {
    if (!sessionToken || cancelingInviteId) return;
    setCancelingInviteId(challengeId);
    try {
      await cancelFriendChallenge(challengeId, { sessionToken, silent: true });
    } catch {
      /* WS/UI keeps current state */
    } finally {
      setCancelingInviteId(null);
    }
  };

  const joinLink = inviteCode ? buildTableJoinLink(table.tableId, inviteCode) : '';
  const joinOriginHost =
    typeof window !== 'undefined' ? window.location.host : 'pokr.site';

  const latestChat = chat.length > 0 ? chat[chat.length - 1] : null;
  const chatSummaryText = latestChat
    ? `${latestChat.name ? `${latestChat.name}: ` : ''}${latestChat.text}`
    : 'Quiet so far — say hi';

  const renderSeatStepper = () => (
    <div className="tl-detail-row">
      <div>
        <div className="tl-detail-label">Seats</div>
        <div className="tl-detail-hint">
          {MIN_TABLE_SEATS} – {MAX_TABLE_SEATS}
        </div>
      </div>
      {isHost ? (
        <div className="tl-stepper">
          <Button variant="unstyled"
            type="button"
            className="tl-step-btn"
            aria-label="Remove a seat"
            disabled={!stepper.canDecrement || seatsLocked}
            onClick={() => onSetSeats(maxSeats - 1)}
          >
            −
          </Button>
          <span className="tl-step-val tabular-nums">{maxSeats}</span>
          <Button variant="unstyled"
            type="button"
            className="tl-step-btn"
            aria-label="Add a seat"
            disabled={!stepper.canIncrement || seatsLocked}
            onClick={() => onSetSeats(maxSeats + 1)}
          >
            +
          </Button>
        </div>
      ) : (
        <div className="tl-detail-val tabular-nums inline-flex items-center gap-1.5">
          <span>{maxSeats}</span>
          <ShellIcon name="lock" className="h-3.5 w-3.5 opacity-60" />
        </div>
      )}
    </div>
  );

  const renderRoomDetailsBody = () => (
    <>
      <div className="tl-detail-list">
        <div className="tl-detail-row">
          <span className="tl-detail-label">Blinds</span>
          <span className="tl-detail-val tabular-nums">
            {formatMoneyAmount(table.config.smallBlind)} /{' '}
            {formatMoneyAmount(table.config.bigBlind)}
          </span>
        </div>
        <div className="tl-detail-row">
          <span className="tl-detail-label">Buy-in</span>
          <span className="tl-detail-val tabular-nums inline-flex items-center gap-1">
            <MoneyAmount amount={table.config.buyIn} showChips />
            chips
          </span>
        </div>
        <div className="tl-detail-row">
          <span className="tl-detail-label">Turn timer</span>
          <span className="tl-detail-val tabular-nums">{turnSeconds}s</span>
        </div>
        {renderSeatStepper()}
      </div>

      {isHost && stepper.shrinkBlocked ? (
        <div className="tl-callout-warn" role="status">
          <span aria-hidden className="tl-callout-icon">
            !
          </span>
          <span>Remove a bot to free a seat before shrinking the table.</span>
        </div>
      ) : null}

      {!isHost ? (
        <p className="tl-lock-note">
          <ShellIcon name="lock" className="h-3.5 w-3.5 shrink-0" />
          <span>Only the host can change table settings</span>
        </p>
      ) : null}
    </>
  );

  const renderBotsCard = () => {
    if (!isHost) return null;
    const fillLabel =
      emptyCount === 0
        ? 'Seats full'
        : narrow
          ? `Fill ${emptyCount}`
          : `Fill ${emptyCount} ${emptyCount === 1 ? 'seat' : 'seats'}`;
    return (
      <section aria-labelledby="tl-bots-title" className="tl-card">
        <div className="tl-card-head">
          <h2 id="tl-bots-title" className="tl-card-title">
            Bots
          </h2>
          <span className="tl-card-sub">
            {emptyCount === 0
              ? 'All seats are taken — add a seat to bring in more'
              : 'Fill empty seats in one tap'}
          </span>
        </div>

        <div className="tl-level-row">
          <span className="tl-level-kicker">Level</span>
          {BOT_DIFFICULTIES.map((d) => (
            <Button variant="unstyled"
              key={d}
              type="button"
              className={`tl-level-chip ${botDifficulty === d ? 'is-on' : ''}`}
              aria-pressed={botDifficulty === d}
              disabled={seatsLocked}
              onClick={() => onBotDifficultyChange?.(d)}
            >
              {difficultyLabel(d)}
            </Button>
          ))}
          <span className="tl-level-hint">{BOT_DIFFICULTY_COPY[botDifficulty]}</span>
        </div>

        <div className={narrow ? 'tl-bots-stack' : 'tl-bots-row'}>
          {botGroups.length > 0 ? (
            <Button variant="unstyled"
              type="button"
              className="tl-bot-select"
              onClick={() => setBotsModalOpen(true)}
            >
              <span className="tl-bot-select-icon">
                <ShellIcon name="offline" className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className="tl-bot-select-kicker">Bot style · group</span>
                <span className="tl-bot-select-name">
                  {selectedBotGroup?.name ?? 'Default bots'}
                </span>
              </span>
              <ShellIcon name="chevron-right" className="h-4 w-4 shrink-0 opacity-70" />
            </Button>
          ) : null}

          <Button
            type="button"
            variant="ink"
            disabled={emptyCount === 0 || seatsLocked}
            onClick={onFillBots}
            className="tl-fill-btn"
          >
            <ShellIcon name="offline" className="h-4 w-4" />
            <span>{fillLabel}</span>
          </Button>
        </div>
      </section>
    );
  };

  const renderInviteCard = () => {
    if (!isHost) return null;
    const openSlots = Math.max(0, MAX_TABLE_SEATS - seatedCount);
    return (
      <section
        ref={inviteSectionRef}
        aria-labelledby="tl-invite-title"
        className="tl-card tl-invite-card"
      >
        <div className="tl-card-head">
          <h2 id="tl-invite-title" className="tl-card-title">
            Invite friends
          </h2>
          <span className="tl-card-sub tabular-nums">
            {openSlots > 0
              ? `Up to ${openSlots} more · max ${MAX_TABLE_SEATS} seats`
              : `Max ${MAX_TABLE_SEATS} seats reached`}
          </span>
        </div>

        {pendingInvites.length > 0 ? (
          <div className="tl-pending-wrap">
            {pendingInvites.map((c) => {
              const remaining = (c.expiresAt ?? 0) - now;
              return (
                <div key={c.id} className="tl-invite-pending-row">
                  <span className="tl-tag is-invited">INVITED</span>
                  <PlayerAvatar
                    userId={c.challenged.userId}
                    avatarId={c.challenged.avatarId}
                    avatarUrl={c.challenged.avatarUrl}
                    size={22}
                  />
                  <span className="truncate font-semibold">{c.challenged.name}</span>
                  <span className="tabular-nums opacity-80">
                    waiting · {formatRemaining(remaining)}
                  </span>
                  {sessionToken ? (
                    <span className="tl-invite-pending-actions">
                      <Button variant="unstyled"
                        type="button"
                        className="tl-invite-resend"
                        disabled={resendingInviteId === c.id || seatsLocked}
                        onClick={() => void handleResendInvite(c.id)}
                      >
                        Resend
                      </Button>
                      <Button variant="unstyled"
                        type="button"
                        className="tl-invite-cancel-link"
                        disabled={cancelingInviteId === c.id}
                        onClick={() => void handleCancelInvite(c.id)}
                      >
                        Cancel
                      </Button>
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        <TableInviteFriends
          tableId={table.tableId}
          seatedUserIds={humanIds}
          seatedCount={seatedCount}
          pickerTitle=""
          previewLimit={4}
          help={
            openSlots > 0
              ? 'Seats are added for invited friends.'
              : undefined
          }
        />
      </section>
    );
  };

  const renderGuestBottomCards = () => {
    if (isHost) return null;
    return (
      <div className={narrow ? 'space-y-3' : 'grid grid-cols-2 gap-4'}>
        {inviteCode ? (
          <section aria-labelledby="tl-bring-title" className="tl-card">
            <h2 id="tl-bring-title" className="tl-card-title">
              Bring a friend
            </h2>
            <p className="tl-card-copy">
              Share the room code — the host lets new players in.
            </p>
            <div className="tl-guest-code-box">
              <span className="tl-code-text text-xl">{formattedCode}</span>
              <Button
                type="button"
                variant="soft"
                size="sm"
                onClick={() => void copyText(inviteCode, 'code')}
              >
                <ShellIcon
                  name={copiedWhat === 'code' ? 'check' : 'copy'}
                  className="h-3.5 w-3.5"
                />
                <span>{copiedWhat === 'code' ? 'Copied' : 'Copy'}</span>
              </Button>
            </div>
          </section>
        ) : null}

        <section aria-labelledby="tl-before-title" className="tl-card">
          <h2 id="tl-before-title" className="tl-card-title">
            Before you start
          </h2>
          <p className="tl-card-copy">
            Everyone gets {formatMoneyAmount(table.config.buyIn)} chips. You can leave
            before the game starts — nothing is charged.
            {table.playMoney ? ' Play money only.' : ''}
          </p>
        </section>
      </div>
    );
  };

  return (
    <div className="tl-root">
      {/* Top chrome bar */}
      <header className="tl-top">
        {narrow ? (
          <>
            <Button variant="unstyled"
              type="button"
              className="tl-top-back"
              onClick={onLeave}
              aria-label="Leave lobby"
            >
              <ShellIcon name="chevron-right" className="h-5 w-5 rotate-180" />
            </Button>
            <div className="min-w-0 flex-1">
              <div className="tl-top-title truncate">
                {table.name || 'Private table'}
              </div>
              <div className="tl-top-sub truncate">
                Waiting lobby · {formatMoneyAmount(table.config.smallBlind)}/
                {formatMoneyAmount(table.config.bigBlind)}
                {isSpectating ? ' · Spec' : ''}
              </div>
            </div>
            <div className="tl-top-actions">
              {helpControl}
              <Button variant="unstyled"
                type="button"
                className="tl-leave-btn"
                onClick={onLeave}
              >
                <ShellIcon name="logout" className="h-4 w-4" />
                <span>Leave</span>
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="tl-top-brand">
              <Image
                src={imageAssetUrl('pokr-logo.webp')}
                alt="POKR"
                width={94}
                height={29}
                className="h-7 w-auto"
                priority
              />
              <span className="tl-top-divider" aria-hidden />
              <div className="min-w-0">
                <div className="tl-top-kicker">WAITING LOBBY</div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="tl-top-title truncate">
                    {table.name || 'Private table'}
                  </h1>
                  <span className="tl-stake-pill">
                    {stakeLabel.toUpperCase()} STAKES ·{' '}
                    {formatMoneyAmount(table.config.smallBlind)}/
                    {formatMoneyAmount(table.config.bigBlind)}
                  </span>
                  {table.playMoney ? (
                    <span className="tl-meta-pill">PRACTICE CHIPS</span>
                  ) : null}
                  {isSpectating ? (
                    <span className="tl-meta-pill">SPEC</span>
                  ) : null}
                </div>
              </div>
            </div>

            {inviteCode ? (
              <div className="tl-code-pill">
                <div className="pr-1">
                  <div className="tl-code-kicker">ROOM CODE</div>
                  <div className="tl-code-text text-lg text-white">
                    {formattedCode}
                  </div>
                </div>
                <Button variant="unstyled"
                  type="button"
                  className={`tl-code-copy ${copiedWhat === 'code' ? 'is-copied' : ''}`}
                  onClick={() => void copyText(inviteCode, 'code')}
                >
                  <ShellIcon
                    name={copiedWhat === 'code' ? 'check' : 'copy'}
                    className="h-3.5 w-3.5"
                  />
                  <span>{copiedWhat === 'code' ? 'Copied' : 'Copy'}</span>
                </Button>
                <Button variant="unstyled"
                  type="button"
                  className="tl-code-share"
                  onClick={openShare}
                >
                  <ShellIcon name="share" className="h-3.5 w-3.5" />
                  <span>Share</span>
                </Button>
              </div>
            ) : null}

            <div className="tl-top-actions">
              {voiceControl}
              {soundControl}
              {helpControl}
              <Button variant="unstyled" type="button" className="tl-leave-btn" onClick={onLeave}>
                <ShellIcon name="logout" className="h-4 w-4" />
                <span>Leave</span>
              </Button>
            </div>
          </>
        )}
      </header>

      {/* Main scroll area */}
      {narrow ? (
        <div className="tl-mobile-scroll">
          {inviteCode ? (
            <section aria-label="Room code" className="tl-mobile-code-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="tl-code-kicker">ROOM CODE</div>
                  <div className="tl-code-text text-3xl text-white">
                    {formattedCode}
                  </div>
                </div>
                <p className="text-right text-xs leading-snug text-white/80">
                  Friends join with
                  <br />
                  this code
                </p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="unstyled"
                  type="button"
                  className={`tl-m-code-btn ${copiedWhat === 'code' ? 'is-copied' : ''}`}
                  onClick={() => void copyText(inviteCode, 'code')}
                >
                  <ShellIcon
                    name={copiedWhat === 'code' ? 'check' : 'copy'}
                    className="h-4 w-4"
                  />
                  <span>{copiedWhat === 'code' ? 'Copied' : 'Copy code'}</span>
                </Button>
                <Button variant="unstyled"
                  type="button"
                  className="tl-m-share-btn"
                  onClick={openShare}
                >
                  <ShellIcon name="share" className="h-4 w-4" />
                  <span>Share invite</span>
                </Button>
              </div>
            </section>
          ) : null}

          <div className="flex items-center justify-between gap-2 px-0.5">
            <div>
              <h2 className="tl-on tl-m-heading">
                {seatedCount} of {maxSeats} seated
              </h2>
              <p className="tl-onm text-xs">
                {isHost ? 'Add bots or invite friends' : `Host: ${hostName}`}
              </p>
            </div>
            <span className="tl-seat-count-badge tabular-nums">
              {maxSeats} seats
            </span>
          </div>

          {/* 2-column seat grid */}
          <div className="grid grid-cols-2 gap-2">
            {table.players.map((p) => {
              const occupied = Boolean(p.userId);
              const bot = isBotPlayer(p);
              const isSelf = !!userId && p.userId === userId;
              const isSeatHost = p.userId === table.hostUserId;

              if (!occupied) {
                const invited = inviteBySeat.get(p.seat);
                if (invited) {
                  return (
                    <div key={p.seat} className="tl-card tl-m-seat-card">
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar
                          userId={invited.challenged.userId}
                          avatarId={invited.challenged.avatarId}
                          avatarUrl={invited.challenged.avatarUrl}
                          size={36}
                          title={invited.challenged.name}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold">{invited.challenged.name}</div>
                          <div className="tl-m-seat-sub">
                            Invited · {formatRemaining((invited.expiresAt ?? 0) - now)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={p.seat} className="tl-m-seat-open">
                    <div className="flex items-center gap-2">
                      <span className="tl-m-open-circle">+</span>
                      <span className="tl-on text-sm font-semibold">Open seat</span>
                    </div>
                    {isHost && !seatsLocked && !inviteBySeat.get(p.seat) ? (
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <Button variant="unstyled"
                          type="button"
                          className="tl-seat-bot-btn"
                          onClick={() => onAddBot(p.seat)}
                        >
                          <ShellIcon name="offline" className="h-3.5 w-3.5" />
                          <span>Bot</span>
                        </Button>
                        <Button variant="unstyled"
                          type="button"
                          className="tl-seat-inv-btn"
                          onClick={focusInviteSection}
                        >
                          <span>Invite</span>
                        </Button>
                      </div>
                    ) : null}
                  </div>
                );
              }

              const roleParts = [
                isSeatHost
                  ? 'Host'
                  : bot
                    ? `Bot${p.botDifficulty ? ` · ${difficultyLabel(p.botDifficulty)}` : ''}`
                    : isJustJoined(p.joinedAt, now)
                      ? 'Just joined'
                      : 'Player',
                isSelf ? 'you' : null,
              ].filter(Boolean);

              return (
                <div key={p.seat} className="tl-card tl-m-seat-card">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`tl-avatar-ring ${
                        isSeatHost
                          ? 'is-host'
                          : isSelf
                            ? 'is-self'
                            : ''
                      }`}
                    >
                      <PlayerAvatar
                        userId={p.userId}
                        avatarId={p.avatarId}
                        avatarUrl={p.avatarUrl}
                        size={36}
                        title={p.name ?? `Seat ${p.seat + 1}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold">
                        {p.name ?? `Seat ${p.seat + 1}`}
                      </div>
                      <div className="tl-m-seat-sub truncate">
                        {roleParts.join(' · ')}
                      </div>
                    </div>
                    {isHost && bot ? (
                      <Button variant="unstyled"
                        type="button"
                        className="tl-seat-remove-inline"
                        aria-label={`Remove ${p.name ?? 'bot'}`}
                        onClick={() => onRemoveBot(p.seat)}
                      >
                        ×
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Collapsible Room details */}
          <section className="tl-card tl-accordion">
            <Button variant="unstyled"
              type="button"
              className="tl-accordion-btn"
              aria-expanded={mobileDetailsOpen}
              onClick={() => setMobileDetailsOpen((v) => !v)}
            >
              <div className="min-w-0 text-left">
                <div className="tl-card-title text-base">Room details</div>
                <div className="tl-card-sub truncate">
                  Blinds {formatMoneyAmount(table.config.smallBlind)}/
                  {formatMoneyAmount(table.config.bigBlind)} ·{' '}
                  {formatMoneyAmount(table.config.buyIn)} chips · {turnSeconds}s ·{' '}
                  {maxSeats} seats
                </div>
              </div>
              <ShellIcon
                name="chevron-down"
                className={`h-4 w-4 shrink-0 transition-transform ${
                  mobileDetailsOpen ? 'rotate-180' : ''
                }`}
              />
            </Button>
            {mobileDetailsOpen ? (
              <div className="px-4 pb-4 pt-1 border-t border-black/10 dark:border-white/10">
                {renderRoomDetailsBody()}
              </div>
            ) : null}
          </section>

          {renderBotsCard()}
          {renderInviteCard()}
          {renderGuestBottomCards()}

          {/* Mobile chat bar */}
          <Button variant="unstyled"
            type="button"
            className="tl-card tl-m-chat-bar"
            onClick={onOpenMobileChat}
          >
            <ShellIcon name="chat" className="h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1 text-left">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold">Chat</span>
                {chat.length > 0 ? (
                  <span className="tl-chat-count">{chat.length}</span>
                ) : null}
              </div>
              <div className="tl-card-sub truncate">{chatSummaryText}</div>
            </div>
            <ShellIcon name="chevron-right" className="h-4 w-4 shrink-0 opacity-60" />
          </Button>
        </div>
      ) : (
        <div className="tl-desktop-scroll">
          <div className="tl-desktop-grid">
            {/* Left main column */}
            <div className="flex min-w-0 flex-col gap-3">
              {/* Status + Start banner */}
              <section aria-live="polite" className={`tl-banner ${countingDown ? 'is-counting' : ''}`}>
                <div className="min-w-0 flex-1">
                  <h2 className="tl-on text-xl font-bold leading-tight">
                    {countingDown ? 'Dealing in 3 · 2 · 1' : banner.title}
                  </h2>
                  <p className="tl-onm mt-1 text-sm">
                    {countingDown
                      ? 'Seats are locked. Chat stays open at the table.'
                      : banner.subtitle}
                  </p>
                </div>
                {countingDown ? (
                  <div className="tl-count-pills" aria-label={`Dealing in ${countSec}`}>
                    {[3, 2, 1].map((n) => (
                      <span key={n} className={`tl-count-pill ${countSec === n ? 'is-on' : ''}`}>
                        {n}
                      </span>
                    ))}
                  </div>
                ) : isHost ? (
                  <Button
                    type="button"
                    variant={banner.canStart ? 'primary' : 'ghost'}
                    disabled={!banner.canStart}
                    onClick={onStart}
                    className={`tl-start-btn ${banner.canStart ? 'is-ready' : 'is-disabled'}`}
                  >
                    <ShellIcon name="play" className="h-4 w-4" />
                    <span>Start game</span>
                  </Button>
                ) : (
                  <span className="tl-guest-wait-pill">
                    <span className="tl-dot" aria-hidden />
                    <span>Host starts the game</span>
                  </span>
                )}
              </section>

              {/* Oval felt table with seats */}
              <div className="tl-felt-stage" aria-label="Table seats">
                <div className="tl-felt">
                                    <div className={`tl-felt-center${countingDown ? " is-counting" : ""}`}>
                    {countingDown ? (
                      <>
                        <div className="tl-count-orb">{countSec || 1}</div>
                        {isHost ? (
                          <Button variant="unstyled"
                            type="button"
                            className="tl-cancel-start"
                            onClick={() => onCancelStart?.()}
                          >
                            Cancel start
                          </Button>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <div className="text-2xl font-bold text-white tabular-nums">
                          {seatedCount} / {maxSeats} seated
                        </div>
                        <div className="mt-0.5 text-sm text-white/80">
                          {emptyCount === 0
                            ? 'All seats taken'
                            : isHost
                              ? `Blinds ${formatMoneyAmount(table.config.smallBlind)}/${formatMoneyAmount(table.config.bigBlind)} · ${formatMoneyAmount(table.config.buyIn)} chips each`
                              : `Host: ${hostName}`}
                        </div>
                        {pendingInvites.length > 0 ? (
                          <div className="mt-2 rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-white">
                            {pendingInvites.length}{' '}
                            {pendingInvites.length === 1 ? 'invite' : 'invites'} pending
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>

                {seatLayout.map(({ seat, player, leftPct, topPct, isHero }) => {
                  const occupied = Boolean(player.userId);
                  const bot = isBotPlayer(player);
                  const isSeatHost = player.userId === table.hostUserId;

                  return (
                    <div
                      key={seat}
                      className="tl-seat-node"
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    >
                      {occupied ? (
                        <>
                          <div className="relative">
                            <div
                              className={`tl-avatar-ring ${
                                isSeatHost
                                  ? 'is-host'
                                  : isHero
                                    ? 'is-self'
                                    : ''
                              }`}
                            >
                              <PlayerAvatar
                                userId={player.userId}
                                avatarId={player.avatarId}
                                avatarUrl={player.avatarUrl}
                                size={54}
                                title={player.name ?? `Seat ${seat + 1}`}
                              />
                            </div>
                            {isHost && bot ? (
                              <Button variant="unstyled"
                                type="button"
                                className="tl-seat-remove"
                                aria-label={`Remove ${player.name ?? 'bot'}`}
                                onClick={() => onRemoveBot(seat)}
                              >
                                ×
                              </Button>
                            ) : null}
                          </div>
                          <div className="tl-plate">
                            {player.name ?? `Seat ${seat + 1}`}
                          </div>
                          <div className="flex items-center justify-center gap-1">
                            {isSeatHost ? (
                              <span className="tl-tag is-host">HOST</span>
                            ) : null}
                            {isHero ? (
                              <span className="tl-tag is-you">YOU</span>
                            ) : null}
                            {bot ? (
                              <span className="tl-tag is-bot">
                                BOT{player.botDifficulty ? ` · ${difficultyLabel(player.botDifficulty)}` : ''}
                              </span>
                            ) : null}
                            {!bot && isJustJoined(player.joinedAt, now) ? (
                              <span className="tl-tag is-joined">JUST JOINED</span>
                            ) : null}
                          </div>
                        </>
                      ) : (
                        <>
                          {inviteBySeat.get(seat) ? (
                            <>
                              <div className="tl-avatar-ring">
                                <PlayerAvatar
                                  userId={inviteBySeat.get(seat)!.challenged.userId}
                                  avatarId={inviteBySeat.get(seat)!.challenged.avatarId}
                                  avatarUrl={inviteBySeat.get(seat)!.challenged.avatarUrl}
                                  size={54}
                                  title={inviteBySeat.get(seat)!.challenged.name}
                                />
                              </div>
                              <div className="tl-plate">
                                {inviteBySeat.get(seat)!.challenged.name}
                              </div>
                              <span className="tl-tag is-invited">
                                INVITED · {formatRemaining((inviteBySeat.get(seat)!.expiresAt ?? 0) - now)}
                              </span>
                            </>
                          ) : (
                            <>
                              <div className="tl-open-circle">+</div>
                              <div className="tl-plate is-open">Open seat</div>
                              {isHost && !seatsLocked ? (
                                <div className="flex items-center gap-1">
                                  <Button variant="unstyled"
                                    type="button"
                                    className="tl-mini-bot"
                                    onClick={() => onAddBot(seat)}
                                  >
                                    <ShellIcon name="offline" className="h-3 w-3" />
                                    <span>Bot</span>
                                  </Button>
                                  <Button variant="unstyled"
                                    type="button"
                                    className="tl-mini-inv"
                                    onClick={focusInviteSection}
                                  >
                                    <ShellIcon name="user-plus" className="h-3 w-3" />
                                    <span>Invite</span>
                                  </Button>
                                </div>
                              ) : null}
                            </>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Bottom host/guest action cards */}
              {isHost ? (
                <div className="grid grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] gap-4 items-start">
                  {renderBotsCard()}
                  {renderInviteCard()}
                </div>
              ) : (
                renderGuestBottomCards()
              )}
            </div>

            {/* Right sidebar column */}
            <aside className="flex flex-col gap-4">
              <section aria-labelledby="tl-details-title" className="tl-card">
                <div className="tl-card-head">
                  <h2 id="tl-details-title" className="tl-card-title">
                    Room details
                  </h2>
                  {isHost ? (
                    <span className="tl-card-sub">Host can edit</span>
                  ) : null}
                </div>
                {renderRoomDetailsBody()}
              </section>

              {desktopChat ? (
                desktopChatVisible ? (
                  <section
                    aria-label="Lobby chat"
                    className="tl-chat-card"
                  >
                    <div className="tl-chat-card-inner">{desktopChat}</div>
                    <Button variant="unstyled"
                      type="button"
                      className="tl-chat-hide-btn"
                      onClick={() => setDesktopChatVisible(false)}
                    >
                      Hide
                    </Button>
                  </section>
                ) : (
                  <section className="tl-card flex items-center justify-between gap-2 py-3">
                    <div className="flex items-center gap-2">
                      <ShellIcon name="chat" className="h-4 w-4" />
                      <span className="text-sm font-bold">Chat</span>
                      {chat.length > 0 ? (
                        <span className="tl-chat-count">{chat.length}</span>
                      ) : null}
                    </div>
                    <Button variant="unstyled"
                      type="button"
                      className="text-xs font-semibold underline underline-offset-2"
                      onClick={() => setDesktopChatVisible(true)}
                    >
                      Show
                    </Button>
                  </section>
                )
              ) : null}
            </aside>
          </div>
        </div>
      )}

      {/* Mobile sticky footer */}
      {narrow ? (
        <div className="tl-mobile-footer">
          {countingDown ? (
            isHost ? (
              <Button variant="unstyled"
                type="button"
                className="tl-cancel-start w-full"
                onClick={() => onCancelStart?.()}
              >
                Cancel start
              </Button>
            ) : (
              <p role="status" className="text-center text-sm font-semibold tl-on">
                Dealing in {countSec}…
              </p>
            )
          ) : isHost ? (
            <>
              <Button
                type="button"
                variant={banner.canStart ? 'primary' : 'ghost'}
                disabled={!banner.canStart}
                onClick={onStart}
                className={`w-full h-12 text-base font-bold ${
                  banner.canStart ? 'tl-start-btn is-ready' : 'tl-start-btn is-disabled'
                }`}
              >
                <ShellIcon name="play" className="h-4 w-4" />
                <span>Start game</span>
              </Button>
              {!banner.canStart ? (
                <p className="mt-1.5 text-center text-xs tl-onm">
                  Need at least 2 players
                </p>
              ) : null}
            </>
          ) : (
            <p role="status" className="text-center text-sm font-semibold tl-on">
              Waiting for {hostName} to start…
            </p>
          )}
        </div>
      ) : null}

      {narrow && countingDown && countSheetOpen ? (
        <div
          className="tl-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCountSheetOpen(false);
          }}
        >
          <div className="tl-modal is-sheet tl-count-sheet" role="dialog" aria-modal="true" aria-labelledby="tl-count-title" {...countSwipe.panelProps} style={countSwipe.sheetStyle}>
            <div className="flex items-start justify-between">
              <div className="text-left">
                <h2 id="tl-count-title" className="text-xl font-bold">
                  Dealing in {countSec}...
                </h2>
                <p className="mt-0.5 text-sm opacity-75">Host started the game</p>
              </div>
              <Button variant="unstyled"
                type="button"
                className="tl-modal-close"
                aria-label="Hide countdown"
                onClick={() => setCountSheetOpen(false)}
              >
                <ShellIcon name="close" className="h-4 w-4" />
              </Button>
            </div>
            <div className="tl-count-orb">{countSec || 1}</div>
            <div className="tl-count-pills justify-center">
              {[3, 2, 1].map((n) => (
                <span key={n} className={`tl-count-pill ${countSec === n ? 'is-on' : ''}`}>{n}</span>
              ))}
            </div>
            <p className="text-sm opacity-70">
              Seats are locked · {seatedCount} players · {formatMoneyAmount(table.config.buyIn)} chips each
            </p>
            {isHost ? (
              <Button variant="unstyled" type="button" className="tl-cancel-start w-full" onClick={() => onCancelStart?.()}>
                Cancel start
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Share / Invite modal (74a / 74aM) */}
      {shareOpen && inviteCode ? (
        <div
          className="tl-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShareOpen(false);
          }}
        >
          <div
            ref={shareModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tl-share-modal-title"
            {...shareSwipe.panelProps}
            style={shareSwipe.sheetStyle}
            className={`tl-modal ${narrow ? 'is-sheet' : ''}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="tl-share-modal-title" className="text-xl font-bold">
                  Invite to {table.name || 'this table'}
                </h2>
                <p className="mt-0.5 text-sm opacity-75">
                  {stakeLabel} stakes · {formatMoneyAmount(table.config.smallBlind)}/
                  {formatMoneyAmount(table.config.bigBlind)} ·{' '}
                  {formatMoneyAmount(table.config.buyIn)} chips · {seatedCount} of{' '}
                  {maxSeats} seated
                </p>
              </div>
              <Button variant="unstyled"
                type="button"
                className="tl-modal-close"
                aria-label="Close"
                onClick={() => setShareOpen(false)}
              >
                <ShellIcon name="close" className="h-4 w-4" />
              </Button>
            </div>

            <div className="tl-share-code-hero">
              <div className="tl-code-kicker">ROOM CODE</div>
              <div className="tl-code-text mt-1 text-4xl text-white">
                {formattedCode}
              </div>
              <div className="mt-1 text-xs text-white/75">
                Enter it at {joinOriginHost} → Join with code
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="tl-share-row">
                <div className="flex items-center gap-3 min-w-0">
                  <ShellIcon name="copy" className="h-4 w-4 shrink-0 opacity-70" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold">Copy code</div>
                    <div className="truncate text-xs opacity-70">{inviteCode}</div>
                  </div>
                </div>
                <Button
                  type="button"
                  variant={copiedWhat === 'code' ? 'primary' : 'soft'}
                  size="sm"
                  onClick={() => void copyText(inviteCode, 'code')}
                >
                  {copiedWhat === 'code' ? 'Copied ✓' : 'Copy'}
                </Button>
              </div>

              <div className="tl-share-row">
                <div className="flex items-center gap-3 min-w-0">
                  <ShellIcon name="link" className="h-4 w-4 shrink-0 opacity-70" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold">Copy invite link</div>
                    <div className="truncate text-xs opacity-70">{joinLink}</div>
                  </div>
                </div>
                <Button
                  type="button"
                  variant={copiedWhat === 'link' ? 'primary' : 'soft'}
                  size="sm"
                  onClick={() => void copyText(joinLink, 'link')}
                >
                  {copiedWhat === 'link' ? 'Copied ✓' : 'Copy'}
                </Button>
              </div>

              {canNativeShare ? (
                <div className="tl-share-row">
                  <div className="flex items-center gap-3 min-w-0">
                    <ShellIcon name="share" className="h-4 w-4 shrink-0 opacity-70" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold">Share via…</div>
                      <div className="truncate text-xs opacity-70">
                        Opens your device share menu
                      </div>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    onClick={() => void handleNativeShare()}
                  >
                    Share
                  </Button>
                </div>
              ) : null}
            </div>

            <p className="text-center text-xs opacity-70">
              Anyone with the code can join while seats are open.
              {table.playMoney ? ' Play money only — no deposits.' : ''}
            </p>
          </div>
        </div>
      ) : null}

      {/* Choose bots modal / bottom sheet (73b / 73bM) */}
      {botsModalOpen ? (
        <div
          className="tl-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBotsModalOpen(false);
          }}
        >
          <div
            ref={botsModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tl-bots-modal-title"
            {...botsSwipe.panelProps}
            style={botsSwipe.sheetStyle}
            className={`tl-modal tl-bots-modal ${narrow ? 'is-sheet' : ''}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="tl-bots-modal-title" className="text-xl font-bold">
                  Choose bots
                </h2>
                <p className="mt-0.5 text-sm opacity-75">
                  Applies to bots added from now on
                </p>
              </div>
              <Button variant="unstyled"
                type="button"
                className="tl-modal-close"
                aria-label="Close"
                onClick={() => setBotsModalOpen(false)}
              >
                <ShellIcon name="close" className="h-4 w-4" />
              </Button>
            </div>

            <div className="tl-level-row">
              <span className="tl-level-kicker">Level</span>
              {BOT_DIFFICULTIES.map((d) => (
                <Button variant="unstyled"
                  key={d}
                  type="button"
                  className={`tl-level-chip ${botDifficulty === d ? 'is-on' : ''}`}
                  aria-pressed={botDifficulty === d}
                  onClick={() => onBotDifficultyChange?.(d)}
                >
                  {difficultyLabel(d)}
                </Button>
              ))}
              <span className="tl-level-hint">{BOT_DIFFICULTY_COPY[botDifficulty]}</span>
            </div>

            <div className="tl-bots-modal-body">
              {groupedBots.map(({ label, groups }) => (
                <div key={label.id} className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider opacity-65">
                    {label.name}
                  </div>
                  <div className={narrow ? 'space-y-2' : 'grid grid-cols-2 gap-2.5'}>
                    {groups.map((g) => {
                      const active = g.id === (selectedBotGroup?.id ?? '');
                      return (
                        <Button variant="unstyled"
                          key={g.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onBotGroupChange(g.id)}
                          className={`tl-bot-option ${active ? 'is-active' : ''}`}
                        >
                          <span
                            className={`tl-radio ${active ? 'is-active' : ''}`}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1 text-left">
                            <span className="block text-sm font-bold">{g.name}</span>
                            {g.description ? (
                              <span className="mt-0.5 block text-xs opacity-75">
                                {g.description}
                              </span>
                            ) : null}
                          </span>
                        </Button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/10">
              <span className="text-xs opacity-70">
                Bots use play money only
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  onClick={() => setBotsModalOpen(false)}
                >
                  Cancel
                </Button>
                {emptyCount > 0 ? (
                  <Button
                    type="button"
                    variant="ink"
                    size="sm"
                    onClick={() => {
                      onFillBots();
                      setBotsModalOpen(false);
                    }}
                  >
                    <ShellIcon name="offline" className="h-4 w-4" />
                    <span>
                      Fill {emptyCount} {emptyCount === 1 ? 'seat' : 'seats'}
                      {` · ${difficultyLabel(botDifficulty)}`}
                      {selectedBotGroup ? ` · ${selectedBotGroup.name}` : ''}
                    </span>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ink"
                    size="sm"
                    onClick={() => setBotsModalOpen(false)}
                  >
                    Done
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
