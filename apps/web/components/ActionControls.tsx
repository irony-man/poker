'use client';

import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import { useModalFocus } from '@/lib/useModalFocus';
import styles from '@/features/table/feltChrome.module.css';
import { ReadyPlayersRoster, type ReadyRosterPlayer } from './WinHandModal';
import { useSession, type PrivateView, type PublicTable } from '@/lib/store';
import { formatMoneyAmount } from '@/lib/currency';
import { Button, Modal, RangeField, Select } from '@/components/ui';
import { NextHandCountdown } from '@/components/NextHandCountdown';
import { formatTurnSeconds, useIsLandscapePhone, useIsNarrow, useTurnRemainingMs } from '@/lib/tableLayout';
import { formatShortcutKey, isTypingTarget, useKeyboardShortcuts } from '@/lib/keyboardShortcuts';
import type { PlayHotkeyHandlers } from '@/lib/useTableHotkeys';

function waitingCopy(opts: {
  spectating: boolean;
  street: string | undefined;
  isTurn: boolean;
  connection?: string;
  isTournament?: boolean;
  contestOver?: boolean;
  youWonHand?: boolean;
  autoDeal?: boolean;
}): string {
  if (opts.connection && opts.connection !== 'open') {
    return opts.connection === 'connecting' ? 'Reconnecting…' : 'Disconnected — actions paused';
  }
  if (opts.spectating) return 'Spectating — you are not seated';
  if (opts.contestOver) return 'Contest complete';
  if (opts.youWonHand) return 'You won the game — start a new game when ready';
  if (opts.street === 'waiting') {
    return 'Waiting for players…';
  }
  if (opts.street === 'payout' || opts.street === 'showdown') {
    return opts.autoDeal ? 'Hand complete' : 'Hand complete — start next when ready';
  }
  if (!opts.isTurn) return 'Waiting for your turn…';
  return '—';
}

/** Between-hand / utility controls shown inside the Actions dock when not to act. */
export type ActionTableTools = {
  canReady?: boolean;
  readyLabel?: string;
  isReady?: boolean;
  readyCount?: number;
  readyTotal?: number;
  /** Eligible players for next hand — avatar strip in the Actions dock. */
  readyPlayers?: ReadyRosterPlayer[];
  readyHeading?: string;
  onReady?: () => void;
  /** Auto-deal (public) tables: epoch ms of the next deal. */
  nextHandAt?: number | null;
  /** Offline / alternate primary start (e.g. “Next hand”). */
  startLabel?: string;
  onStart?: () => void;
  canSitOut?: boolean;
  canCancelSitOut?: boolean;
  sitOutLabel?: string;
  sitOutTitle?: string;
  onSitOut?: () => void;
  canSitIn?: boolean;
  sitInLabel?: string;
  onSitIn?: () => void;
  canTopUp?: boolean;
  topUpLabel?: string;
  onTopUp?: () => void;
  needChips?: boolean;
  onNeedChips?: () => void;
  /** Offline: human won the current hand (between-hand dock copy). */
  youWonHand?: boolean;
  canSitAndPlay?: boolean;
  onSitAndPlay?: () => void;
  canAddBot?: boolean;
  onAddBot?: () => void;
  onFillBots?: () => void;
  canRemoveBots?: boolean;
  onRemoveBots?: () => void;
  /** Bot display-name packs from site config. */
  botGroups?: { id: string; name: string }[];
  botGroupId?: string | null;
  onBotGroupChange?: (id: string) => void;
};

function hasTableTools(t: ActionTableTools | undefined): boolean {
  if (!t) return false;
  return Boolean(
    t.canReady ||
      t.nextHandAt != null ||
      t.onStart ||
      t.canSitOut ||
      t.canCancelSitOut ||
      t.canSitIn ||
      t.canTopUp ||
      t.needChips ||
      t.canSitAndPlay ||
      t.canAddBot ||
      t.canRemoveBots,
  );
}

function TableToolsPanel({
  tools,
  bare,
  copy,
}: {
  tools: ActionTableTools;
  bare: boolean;
  copy: string;
}) {
  const shell = bare
    ? 'flex w-full min-h-0 flex-1 flex-col justify-center gap-2 px-4 py-3'
    : 'hud-panel flex min-h-[180px] flex-col gap-2 px-3 py-3';

  const primaryLabel = tools.canReady
    ? (tools.readyLabel ?? 'Play Next Hand')
    : tools.onStart
      ? (tools.startLabel ?? 'Next hand')
      : tools.canSitIn
        ? (tools.sitInLabel ?? 'Sit in')
        : tools.canSitAndPlay
          ? 'Sit and play'
          : tools.canTopUp
            ? (tools.topUpLabel ?? 'Top up')
            : tools.needChips
              ? 'Need chips'
              : null;

  const primaryOnClick = tools.canReady
    ? tools.onReady
    : tools.onStart
      ? tools.onStart
      : tools.canSitIn
        ? tools.onSitIn
        : tools.canSitAndPlay
          ? tools.onSitAndPlay
          : tools.canTopUp
            ? tools.onTopUp
            : tools.needChips
              ? tools.onNeedChips
              : undefined;

  const primaryIsReady = tools.canReady && tools.isReady;
  const showReadyCount =
    tools.canReady &&
    tools.readyCount != null &&
    tools.readyTotal != null &&
    tools.readyTotal > 0 &&
    !(tools.readyPlayers && tools.readyPlayers.length > 0);

  const primaryIsTopUp = !tools.canReady && !tools.onStart && !tools.canSitIn && !tools.canSitAndPlay && tools.canTopUp;
  const primaryIsNeedChips =
    !tools.canReady &&
    !tools.onStart &&
    !tools.canSitIn &&
    !tools.canSitAndPlay &&
    !tools.canTopUp &&
    tools.needChips;

  const showSecondaryTopUp = tools.canTopUp && tools.onTopUp && !primaryIsTopUp;
  const showSecondaryNeedChips =
    tools.needChips && tools.onNeedChips && !tools.canTopUp && !primaryIsNeedChips;

  const hostRow =
    tools.canAddBot || tools.canRemoveBots || showSecondaryTopUp || showSecondaryNeedChips;

  return (
    <div className={shell} role="status" aria-live="polite">
      <p className={`px-1 text-center text-xs font-medium leading-snug ${bare ? 'text-on-chrome/85' : 'text-sidebar/75'}`}>
        {copy}
      </p>
      {tools.nextHandAt != null ? <NextHandCountdown at={tools.nextHandAt} /> : null}
      {tools.readyPlayers && tools.readyPlayers.length > 0 ? (
        <ReadyPlayersRoster
          players={tools.readyPlayers}
          readyCount={tools.readyCount}
          readyTotal={tools.readyTotal}
          heading={tools.readyHeading ?? 'Ready'}
          compact
        />
      ) : null}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {primaryLabel && primaryOnClick ? (
          <Button
            type="button"
            onClick={primaryOnClick}
            variant={primaryIsReady ? 'ghost' : 'primary'}
            className="min-h-10 px-5 text-xs font-display font-bold uppercase tracking-wide"
          >
            {primaryLabel}
            {showReadyCount ? (
              <span className="ml-1.5 font-mono font-semibold tabular-nums opacity-80">
                {tools.readyCount}/{tools.readyTotal}
              </span>
            ) : null}
          </Button>
        ) : null}
        {(tools.canSitOut || tools.canCancelSitOut) && tools.onSitOut ? (
          <Button
            type="button"
            variant="soft"
            onClick={tools.onSitOut}
            title={tools.sitOutTitle}
            className={
              tools.canCancelSitOut
                ? 'min-h-10 px-3 text-[11px]'
                : 'min-h-10 border-amber-600/30 px-3 text-[11px] text-amber-900 hover:bg-amber-500/10'
            }
          >
            {tools.sitOutLabel ?? 'Sit out'}
          </Button>
        ) : null}
        {/* Sit in as secondary when primary is ready/start */}
        {tools.canSitIn && tools.onSitIn && (tools.canReady || tools.onStart) ? (
          <Button
            type="button"
            variant="soft"
            onClick={tools.onSitIn}
            className="min-h-10 px-3 text-[11px]"
          >
            {tools.sitInLabel ?? 'Sit in'}
          </Button>
        ) : null}
      </div>
      {hostRow ? (
        <div className="flex flex-col items-center gap-1.5">
          {tools.canAddBot && tools.botGroups && tools.botGroups.length > 0 && tools.onBotGroupChange ? (
            <div className="flex items-center gap-1.5 text-[10px] font-display font-semibold uppercase tracking-wide text-muted">
              <span className="sr-only sm:not-sr-only" aria-hidden>
                Bots
              </span>
              <Select
                size="xs"
                value={tools.botGroupId ?? tools.botGroups[0]!.id}
                onChange={(id) => tools.onBotGroupChange?.(id)}
                options={tools.botGroups.map((g) => ({ value: g.id, label: g.name }))}
                className="w-auto max-w-[10rem] normal-case tracking-normal"
                aria-label="Bot name pack"
              />
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-center gap-1">
          {tools.canAddBot && tools.onAddBot ? (
            <Button type="button" variant="soft" onClick={tools.onAddBot} className="px-2.5 py-1 text-[10px]">
              + Bot
            </Button>
          ) : null}
          {tools.canAddBot && tools.onFillBots ? (
            <Button
              type="button"
              variant="soft"
              onClick={tools.onFillBots}
              className="px-2 py-1 text-[10px] text-muted"
            >
              Fill
            </Button>
          ) : null}
          {tools.canRemoveBots && tools.onRemoveBots ? (
            <Button
              type="button"
              variant="ghost"
              onClick={tools.onRemoveBots}
              className="rounded px-2 py-1 text-[10px] font-display font-semibold uppercase tracking-wide text-muted hover:text-danger"
            >
              − Bots
            </Button>
          ) : null}
          {showSecondaryTopUp ? (
            <Button
              type="button"
              variant="soft"
              onClick={tools.onTopUp}
              className="px-2.5 py-1 text-[10px]"
            >
              {tools.topUpLabel ?? 'Top up'}
            </Button>
          ) : null}
          {showSecondaryNeedChips ? (
            <Button
              type="button"
              variant="dangerQuiet"
              onClick={tools.onNeedChips}
              className="px-2.5 py-1 text-[10px] font-display font-semibold uppercase tracking-wide"
            >
              Need chips
            </Button>
          ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ActionControls({
  onAction,
  spectating = false,
  bare = false,
  connection = 'open',
  table: tableProp,
  private: privateProp,
  userId: userIdProp,
  onViewContest,
  tableTools,
  playHotkeysRef,
}: {
  onAction: (action: string, amount?: number) => void;
  spectating?: boolean;
  /** Skip outer hud-panel chrome (when nested in FloatingActionDock). */
  bare?: boolean;
  /** Socket connection state — blocks commits unless `open`. */
  connection?: 'idle' | 'connecting' | 'open' | 'closed';
  /** Optional overrides (offline / tests); defaults to zustand session. */
  table?: PublicTable | null;
  private?: PrivateView | null;
  userId?: string | null;
  /** Contest finished — open results page. */
  onViewContest?: () => void;
  /** Between-hand / sit / host controls for the Actions dock idle state. */
  tableTools?: ActionTableTools;
  /** Filled each render for remappable table hotkeys. */
  playHotkeysRef?:
    | RefObject<PlayHotkeyHandlers | null>
    | MutableRefObject<PlayHotkeyHandlers | null>;
}) {
  const tableFromStore = useSession((s) => s.table);
  const privFromStore = useSession((s) => s.private);
  const userIdFromStore = useSession((s) => s.userId);
  const table = tableProp !== undefined ? tableProp : tableFromStore;
  const priv = privateProp !== undefined ? privateProp : privFromStore;
  const userId = userIdProp !== undefined ? userIdProp : userIdFromStore;
  const narrow = useIsNarrow();
  const landscape = useIsLandscapePhone();
  const shortcuts = useKeyboardShortcuts();

  const connectionOpen = connection === 'open';
  const mySeat = table?.players.find((p) => p.userId === userId)?.seat;
  const myStack = table?.players.find((p) => p.userId === userId)?.stack ?? 0;
  const isTournament = Boolean(table?.tournament);
  const contestOver = Boolean(table?.tournament?.frozen);
  const isTurn = connectionOpen && table?.toAct === mySeat && !!priv && !contestOver;
  const turnEndsAt = isTurn ? table?.turnEndsAt : null;
  const turnTotalMs = table?.config.turnTimeMs ?? 20_000;
  const remainingMs = useTurnRemainingMs(turnEndsAt);

  const legal = priv?.legal;
  const min = legal?.minRaiseTo ?? 0;
  const max = legal?.maxRaiseTo ?? 0;
  const callAmount = legal?.callAmount ?? 0;
  const bb = table?.config.bigBlind ?? 10;
  const pot = table?.pot ?? 0;

  const [betAmount, setBetAmount] = useState(min);
  const [raiseSheet, setRaiseSheet] = useState(false);
  const [confirm, setConfirm] = useState<null | { action: string; amount?: number; label: string }>(
    null,
  );
  const confirmBoxRef = useRef<HTMLDivElement>(null);
  const confirmCancelRef = useRef<HTMLButtonElement>(null);
  const dismissConfirm = useCallback(() => setConfirm(null), []);
  useModalFocus({
    open: confirm != null,
    containerRef: confirmBoxRef,
    initialFocusRef: confirmCancelRef,
    onClose: dismissConfirm,
  });

  useEffect(() => {
    setBetAmount(min);
    setConfirm(null);
    setRaiseSheet(false);
  }, [min, table?.actionSeq]);

  const snap = useCallback((v: number) => Math.round(v / bb) * bb, [bb]);

  const clampBet = useCallback(
    (raw: number) => {
      if (max <= min) return min;
      return snap(Math.min(max, Math.max(min, raw)));
    },
    [max, min, snap],
  );

  const setBet = useCallback((raw: number) => setBetAmount(clampBet(raw)), [clampBet]);

  const canBet = Boolean(legal?.types.includes('bet') || legal?.types.includes('raise'));
  const betLabel = legal?.types.includes('bet') ? 'Bet' : 'Raise';
  const betAction = legal?.types.includes('bet') ? 'bet' : 'raise';
  const amount = clampBet(betAmount);
  const sliderMax = Math.max(min, max);
  const halfPot = snap(Math.min(max, Math.max(min, Math.floor(pot / 2) + (table?.currentBet ?? 0))));
  const potBet = snap(Math.min(max, Math.max(min, pot + (table?.currentBet ?? 0))));

  const needsConfirm = useCallback(
    (action: string, amt?: number) => {
      if (action === 'allin') return true;
      if (action === 'fold' && callAmount > 0 && callAmount >= myStack * 0.4) return true;
      if ((action === 'bet' || action === 'raise') && amt != null && myStack > 0 && amt >= myStack * 0.5) {
        return true;
      }
      return false;
    },
    [callAmount, myStack],
  );

  const commit = useCallback(
    (action: string, amt?: number, label?: string) => {
      if (!connectionOpen) return;
      if (needsConfirm(action, amt)) {
        setConfirm({
          action,
          amount: amt,
          label: label ?? action,
        });
        return;
      }
      onAction(action, amt);
    },
    [connectionOpen, needsConfirm, onAction],
  );

  const submitBet = useCallback(
    (raw: number) => {
      const v = clampBet(raw);
      commit(betAction, v, `${betLabel} ${formatMoneyAmount(v)}`);
    },
    [betAction, betLabel, clampBet, commit],
  );

  const confirmPending = useCallback(() => {
    if (!confirm) return;
    onAction(confirm.action, confirm.amount);
    setConfirm(null);
  }, [confirm, onAction]);

  useEffect(() => {
    if (!confirm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      confirmPending();
    };
    // Capture so Enter confirms even when Cancel has initial focus.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [confirm, confirmPending]);

  useEffect(() => {
    if (!playHotkeysRef) return;
    const types = legal?.types ?? [];
    const active = Boolean(isTurn && legal && types.length > 0 && !contestOver);
    const noop = () => undefined;
    playHotkeysRef.current = {
      confirmOpen: confirm != null,
      fold: active && types.includes('fold') ? () => commit('fold', undefined, 'Fold') : noop,
      call: active && types.includes('call') ? () => commit('call') : noop,
      check: active && types.includes('check') ? () => commit('check') : noop,
      betRaise: active && canBet ? () => submitBet(amount) : noop,
      allIn: active && types.includes('allin') ? () => commit('allin', undefined, 'All-in') : noop,
    };
  }, [
    amount,
    canBet,
    commit,
    confirm,
    contestOver,
    isTurn,
    legal,
    playHotkeysRef,
    submitBet,
  ]);

  const shortcutHint =
    !narrow && legal && legal.types.length > 0
      ? [
          legal.types.includes('fold') ? `${formatShortcutKey(shortcuts.fold)} fold` : null,
          legal.types.includes('check') ? `${formatShortcutKey(shortcuts.check)} check` : null,
          legal.types.includes('call') ? `${formatShortcutKey(shortcuts.call)} call` : null,
          canBet ? `${formatShortcutKey(shortcuts.betRaise)} ${betLabel.toLowerCase()}` : null,
          legal.types.includes('allin') ? `${formatShortcutKey(shortcuts.allIn)} all-in` : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : '';

  const shell = bare
    ? 'flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden text-primary'
    : 'hud-panel mx-auto w-full max-w-xl overflow-hidden p-0';

  if (contestOver) {
    return (
      <div
        className={
          bare
            ? 'flex h-full min-h-0 flex-1 flex-row flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-3 text-center'
            : 'hud-panel flex min-h-[180px] flex-col items-center justify-center gap-2.5 px-3 py-3 text-center'
        }
        role="status"
        aria-live="polite"
      >
        <p className={`font-display text-xs font-bold uppercase tracking-[0.16em] ${bare ? 'text-on-chrome' : 'text-sidebar'}`}>
          Contest complete
        </p>
        <p className={`max-w-[16rem] text-[11px] leading-snug sm:text-xs ${bare ? 'text-on-chrome/75' : 'text-muted'}`}>
          Results and placements are on the contest page.
        </p>
        {onViewContest ? (
          <Button
            type="button"
            onClick={onViewContest}
            className={`min-h-10 px-4 text-xs font-display font-bold uppercase tracking-wide ${bare ? '' : 'w-full max-w-[16rem]'}`}
          >
            View contest results
          </Button>
        ) : null}
      </div>
    );
  }

  if (!isTurn || !legal || legal.types.length === 0) {
    const copy = waitingCopy({
      spectating,
      street: table?.street,
      isTurn: false,
      connection,
      isTournament,
      contestOver,
      youWonHand: tableTools?.youWonHand,
      autoDeal: table?.autoDeal === true,
    });
    // Between-hand / sit tools beat the spinner when connection is live and tools exist.
    if (connectionOpen && hasTableTools(tableTools) && tableTools) {
      return <TableToolsPanel tools={tableTools} bare={bare} copy={copy} />;
    }
    return (
      <div
        className={
          bare
            ? 'flex h-full min-h-0 flex-1 flex-row items-center justify-center gap-2.5 px-4 py-3 text-center'
            : 'hud-panel flex min-h-[180px] flex-col items-center justify-center gap-1.5 px-3 py-3 text-center'
        }
        role="status"
        aria-live="polite"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- public animated SVG loader */}
        <img
          src="/poker-chip-shuffle.svg"
          alt=""
          width={64}
          height={64}
          className={`shrink-0 object-contain ${bare ? 'h-8 w-8' : 'h-10 w-10 sm:h-11 sm:w-11'}`}
          aria-hidden
          decoding="async"
        />
        <p className={`text-xs font-medium leading-snug tracking-wide sm:text-sm ${bare ? 'text-on-chrome/85' : 'max-w-[16rem] text-muted'}`}>
          {copy}
        </p>
      </div>
    );
  }

  if (confirm) {
    return (
      <div
        ref={confirmBoxRef}
        className={shell}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="action-confirm-title"
        tabIndex={-1}
      >
        <div className="flex h-full min-h-0 flex-1 flex-col justify-center space-y-3 p-3 sm:p-4">
          <p id="action-confirm-title" className={`text-center text-sm font-medium ${bare ? 'text-on-chrome' : 'text-primary'}`}>
            Confirm <span className="font-bold text-sidebar">{confirm.label}</span>?
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              ref={confirmCancelRef}
              type="button"
              variant="ghost"
              className="min-h-11"
              onClick={dismissConfirm}
            >
              Cancel
            </Button>
            <Button type="button" className="min-h-11" onClick={confirmPending}>
              Confirm
            </Button>
          </div>
          <p className={`text-center text-[10px] ${bare ? 'text-on-chrome/60' : 'text-muted'}`}>Enter confirm · Esc cancel</p>
        </div>
      </div>
    );
  }

  const secsLeft = remainingMs > 0 ? formatTurnSeconds(remainingMs) : null;
  const timerPct =
    turnEndsAt && remainingMs > 0 && turnTotalMs > 0
      ? Math.min(100, Math.max(0, (remainingMs / turnTotalMs) * 100))
      : 0;
  const callLine = legal.types.includes('call')
    ? `${formatMoneyAmount(callAmount)} to call`
    : legal.types.includes('check')
      ? 'Check is free'
      : null;
  const clockLine = [secsLeft ? `${secsLeft}s left` : null, callLine].filter(Boolean).join(' · ');
  const shortClock = [secsLeft ? `${secsLeft}s` : null, callLine].filter(Boolean).join(' · ');

  const sizes = [
    ['Min', min],
    ['½ Pot', halfPot],
    ['Pot', potBet],
    ['Max', max],
  ] as const;

  const kbd = (id: 'fold' | 'call' | 'check' | 'betRaise' | 'allIn', onGold = false) =>
    narrow ? null : (
      <span
        className={
          onGold
            ? 'ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded border border-black/20 bg-black/10 px-1 text-[10px] font-bold'
            : 'ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded border border-white/30 px-1 text-[10px] font-bold text-white/80'
        }
      >
        {formatShortcutKey(shortcuts[id])}
      </span>
    );

  const presetButtons = (fill: boolean, paper = false) => (
    <div
      className={
        paper
          ? 'flex gap-1 rounded-[11px] bg-primary/[0.05] p-1 ring-1 ring-inset ring-primary/10'
          : 'flex gap-1 rounded-[11px] bg-white/[0.07] p-1 ring-1 ring-inset ring-white/10'
      }
      role="group"
      aria-label="Bet sizing"
    >
      {sizes.map(([label, val]) => {
        const on = amount === val;
        return (
          <Button variant="unstyled"
            key={label}
            type="button"
            aria-pressed={on}
            onClick={() => setBet(val)}
            className={`${fill ? 'flex-1' : ''} inline-flex h-8 min-w-0 items-center justify-center whitespace-nowrap rounded-[8px] px-2.5 text-xs font-bold transition ${
              on
                ? `border border-brass/50 bg-brass text-[rgb(var(--accent-ink))] shadow-[0_1px_6px_rgb(0_0_0/0.28)]`
                : paper
                  ? 'border border-line bg-raised text-primary hover:bg-primary/10'
                  : 'border border-transparent text-white/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            {label}
          </Button>
        );
      })}
    </div>
  );

  const slider = (paper = false) => (
    <RangeField
      min={min}
      max={sliderMax}
      step={bb}
      value={amount}
      disabled={sliderMax <= min}
      onChange={(e) => setBet(Number(e.target.value))}
      className={paper ? 'bet-slider bet-slider-paper w-full' : `bet-slider w-full ${styles.slider}`}
      aria-label={`${betLabel} amount`}
    />
  );

  const foldBtn = legal.types.includes('fold') ? (
    <Button
      type="button"
      variant="ghost"
      className="fold min-h-11 flex-1 whitespace-nowrap px-4"
      onClick={() => commit('fold', undefined, 'Fold')}
    >
      Fold
      {kbd('fold')}
    </Button>
  ) : null;

  const midBtn = legal.types.includes('check') ? (
    <Button type="button" variant="ghost" className="min-h-11 flex-1 whitespace-nowrap px-4" onClick={() => commit('check')}>
      Check
      {kbd('check')}
    </Button>
  ) : legal.types.includes('call') ? (
    <Button type="button" variant="ghost" className="min-h-11 flex-1 whitespace-nowrap px-4" onClick={() => commit('call')}>
      Call {formatMoneyAmount(callAmount)}
      {kbd('call')}
    </Button>
  ) : null;

  const raiseBtn = canBet ? (
    <Button
      type="button"
      className="min-h-11 flex-[1.4] whitespace-nowrap px-4 shadow-[0_4px_14px_rgb(var(--brass)/0.3)]"
      onClick={() => (narrow && !landscape ? setRaiseSheet(true) : submitBet(amount))}
    >
      {betLabel} {formatMoneyAmount(amount)}
      {narrow && !landscape ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="m18 15-6-6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        kbd('betRaise', true)
      )}
    </Button>
  ) : null;

  const allInBtn = legal.types.includes('allin') ? (
    <Button
      type="button"
      variant="danger"
      className="min-h-11 flex-1 whitespace-nowrap px-4"
      onClick={() => commit('allin', undefined, 'All-in')}
    >
      All-in
      {kbd('allIn')}
    </Button>
  ) : null;

  const raiseSheetNode =
    raiseSheet && canBet ? (
      <Modal
        open={raiseSheet}
        onClose={() => setRaiseSheet(false)}
        label="Raise"
        size="lg"
        zClass="z-[70]"
        overlayClassName="bg-black/60"
        panelClassName={`${styles.dock} border border-white/15 bg-chrome text-on-chrome shadow-[0_-16px_40px_rgb(0_0_0/0.55)] [--on-chrome:255_255_255]`}
        contentClassName="px-4 pb-4 pt-1"
      >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-on-chrome">Raise</h2>
              <p className="text-sm text-white/65">
                Pot {formatMoneyAmount(pot)}
                {callAmount > 0 ? ` · ${formatMoneyAmount(callAmount)} to call` : ''}
              </p>
            </div>
            <Button variant="unstyled"
              type="button"
              className="btn-ghost h-10 w-10 px-0"
              aria-label="Close"
              onClick={() => setRaiseSheet(false)}
            >
              ×
            </Button>
          </div>
          <p className="text-center text-xs font-semibold uppercase tracking-wide text-white/60">Raise to</p>
          <p className="text-center font-display text-4xl font-bold tabular-nums text-on-chrome">
            {formatMoneyAmount(amount)}
          </p>
          <div className="my-3">{slider(true)}</div>
          <div className="mb-3 flex justify-between text-xs text-white/65">
            <span>Min {formatMoneyAmount(min)}</span>
            <span>Max {formatMoneyAmount(max)}</span>
          </div>
          <div className="mb-4">{presetButtons(true, false)}</div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" className="min-h-11 flex-1" onClick={() => setRaiseSheet(false)}>
              Cancel
            </Button>
            {legal.types.includes('allin') ? (
              <Button
                type="button"
                variant="danger"
                className="min-h-11 flex-1"
                onClick={() => commit('allin', undefined, 'All-in')}
              >
                All-in
              </Button>
            ) : null}
          </div>
          <Button type="button" className="mt-2 min-h-11 w-full" onClick={() => submitBet(amount)}>
            {betLabel} to {formatMoneyAmount(amount)}
          </Button>
      </Modal>
    ) : null;

  /* Landscape phone: stacked actions in the side column. */
  if (narrow && landscape) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-2 p-3 text-on-chrome" role="group" aria-label="Table actions">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-brass" />
          <span className="font-display text-base font-bold">Your turn</span>
          {secsLeft ? <span className="ml-auto text-xs text-white/75">{secsLeft}s</span> : null}
        </div>
        {secsLeft ? (
          <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
            <div
              className={`h-full rounded-full transition-[width] duration-100 ${timerPct <= 25 ? 'bg-red-400' : 'bg-brass'}`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
        ) : null}
        {canBet ? presetButtons(true) : null}
        <div className="min-h-2 flex-1" />
        <div className="flex flex-col gap-2">
          {raiseBtn}
          {midBtn}
          {foldBtn}
          {!canBet ? allInBtn : null}
        </div>
      </div>
    );
  }

  /* Portrait: compact bar. Raise opens the sizing sheet. */
  if (narrow) {
    return (
      <div className="flex flex-col gap-2 px-3.5 py-3 text-on-chrome" role="group" aria-label="Table actions">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${timerPct > 0 && timerPct <= 25 ? 'bg-red-400' : 'bg-brass'}`}
          />
          <span className="font-display text-[17px] font-bold">Your turn</span>
          {secsLeft ? (
            <div className="h-1.5 min-w-[3rem] flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className={`h-full rounded-full transition-[width] duration-100 ${timerPct <= 25 ? 'bg-red-400' : 'bg-brass'}`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          ) : (
            <span className="flex-1" />
          )}
          {shortClock ? <span className="whitespace-nowrap text-xs text-white/75">{shortClock}</span> : null}
        </div>
        {canBet ? presetButtons(true) : null}
        <div className="flex gap-2">
          {foldBtn}
          {midBtn}
          {raiseBtn ?? allInBtn}
        </div>
        {raiseSheetNode}
      </div>
    );
  }

  /*
   * Desktop / tablet float bar: single full-width action row (Your turn +
   * timer · Min/½ Pot/Pot/Max · amount · Fold F / Call C / Raise R / All-in A),
   * with the compact range slider tucked neatly underneath when sizing.
   */
  return (
    <div className="flex flex-col gap-2 px-4 py-3 text-on-chrome" role="group" aria-label="Table actions">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 lg:flex-nowrap">
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full shadow-[0_0_0_4px_rgb(255_255_255/0.08)] ${
              timerPct > 0 && timerPct <= 25 ? 'bg-red-400' : 'bg-brass'
            }`}
          />
          <span className="whitespace-nowrap font-display text-base font-bold leading-none">
            Your turn
          </span>
          {secsLeft ? (
            <div
              className="h-1.5 w-14 overflow-hidden rounded-full bg-white/15"
              role="progressbar"
              aria-label="Time remaining"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(timerPct)}
            >
              <div
                className={`h-full rounded-full transition-[width] duration-100 ${timerPct <= 25 ? 'bg-red-400' : 'bg-brass'}`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          ) : null}
          {clockLine ? (
            <span className="whitespace-nowrap text-xs font-medium text-white/65">{clockLine}</span>
          ) : null}
        </div>

        {canBet ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="min-w-0 flex-1">{presetButtons(true)}</div>
            <span className="shrink-0 rounded-full border border-brass/40 bg-brass/15 px-3 py-1 font-display text-sm font-bold tabular-nums text-brass-light">
              {formatMoneyAmount(amount)}
            </span>
          </div>
        ) : null}

        <div className={`flex shrink-0 items-center gap-2 ${canBet ? '' : 'ml-auto'}`}>
          {foldBtn}
          {midBtn}
          {raiseBtn}
          {allInBtn}
        </div>
      </div>

      {canBet ? (
        <div className="flex items-center gap-2.5">
          <span className="shrink-0 text-[11px] font-semibold tabular-nums text-white/50">
            {formatMoneyAmount(min)}
          </span>
          <div className="min-w-0 flex-1">{slider()}</div>
          <span className="shrink-0 text-[11px] font-semibold tabular-nums text-white/50">
            {formatMoneyAmount(max)}
          </span>
        </div>
      ) : null}
      {shortcutHint ? <span className="sr-only">{shortcutHint}</span> : null}
    </div>
  );
}
