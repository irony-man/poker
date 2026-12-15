'use client';
import { Button } from '@/components/ui';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChipStack } from './ChipStack';
import { HoleCardFan, PlayingCard, type CardSize } from './PlayingCard';
import { PlayerAvatar } from './PlayerAvatar';
import {
  canOpenSeatFriendMenu,
  FriendableSeatHit,
  SeatFriendMenu,
} from './SeatFriendMenu';
import { formatMoneyAmount } from '@/lib/currency';
import { isSeatActionLabel } from '@/lib/seatAction';
import { SeatTurnRing } from './TurnTimer';
import { useSession, type PublicPlayer } from '@/lib/store';

function SeatActionPopup({
  label,
  burstKey,
  /** Extra clearance (rem) when hole cards float above the name/avatar stack. */
  liftRem = 0,
}: {
  label: string;
  burstKey: number;
  liftRem?: number;
}) {
  return (
    <div
      key={burstKey}
      className={
        liftRem > 0
          ? 'pointer-events-none absolute left-1/2 z-40 -translate-x-1/2'
          : 'pointer-events-none absolute left-1/2 top-0 z-40 -translate-x-1/2 -translate-y-[115%]'
      }
      style={
        liftRem > 0
          ? { bottom: `calc(100% + ${liftRem}rem)` }
          : undefined
      }
    >
      <span className="inline-block whitespace-nowrap rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-[0_4px_12px_rgba(0,0,0,0.45)]">
        {label}
      </span>
    </div>
  );
}

/** Seat-corner control so win chrome (+amount / hand name) does not push Kick outside the felt clip. */
function SeatKickButton({
  onKick,
  compact,
}: {
  onKick: () => void;
  compact?: boolean;
}) {
  return (
    <Button variant="unstyled"
      type="button"
      onClick={onKick}
      aria-label="Kick player"
      className={
        compact
          ? 'absolute -right-1 -top-1 z-30 flex h-6 min-w-6 items-center justify-center rounded-full bg-black/80 px-1 text-[11px] font-bold leading-none text-white hover:bg-red-950/90 hover:text-red-300'
          : 'absolute -right-1.5 -top-1.5 z-30 min-h-6 rounded bg-black/80 px-1.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white shadow hover:bg-red-950/90 hover:text-red-300'
      }
    >
      {compact ? '×' : 'Kick'}
    </Button>
  );
}

export function SeatView({
  player,
  isToAct,
  isSelf,
  isWinner,
  winAmount,
  handName,
  handId,
  myCards,
  winningCards,
  turnEndsAt,
  turnTotalMs,
  onSit,
  onAddBot,
  onRemoveBot,
  onKick,
  canManageBots,
  spectating,
  angle,
  compact = false,
  landscape = false,
  isDealer = false,
  showReady = false,
  canKick = false,
  winPct,
  focused = false,
  onFocus,
  botGroups,
  selectedBotGroupId,
}: {
  player: PublicPlayer;
  isToAct: boolean;
  isSelf: boolean;
  isWinner?: boolean;
  winAmount?: number;
  handName?: string | null;
  handId?: string | null;
  myCards: [string, string] | null;
  winningCards?: Set<string> | null;
  turnEndsAt?: number | null;
  turnTotalMs?: number;
  onSit?: () => void;
  onAddBot?: (botGroupId?: string) => void;
  onRemoveBot?: () => void;
  onKick?: () => void;
  canManageBots?: boolean;
  spectating?: boolean;
  angle: number;
  /** Portrait / narrow: push seats to rim, shrink cards & chrome. */
  compact?: boolean;
  /** Rotated phone — reference-style stacked cards → stack → name. */
  landscape?: boolean;
  isDealer?: boolean;
  showReady?: boolean;
  canKick?: boolean;
  /** Equity % among revealed hands (spectator / showdown). */
  winPct?: number | null;
  focused?: boolean;
  onFocus?: () => void;
  botGroups?: { id: string; name: string }[];
  selectedBotGroupId?: string | null;
}) {
  const rad = (angle * Math.PI) / 180;
  const rx = landscape ? 41 : compact ? 42 : 43;
  const ry = landscape ? 34 : compact ? 40 : 37;
  const x = 50 + Math.cos(rad) * rx;
  const y = Math.min(86, Math.max(14, 50 + Math.sin(rad) * ry));
  const isBot = !!player.userId?.startsWith('bot:');
  const sessionToken = useSession((s) => s.sessionToken);
  const actionBurst = useSession((s) => s.actionBurst);
  const [friendMenuOpen, setFriendMenuOpen] = useState(false);
  const [botPickerOpen, setBotPickerOpen] = useState(false);
  const [foldAnimKey, setFoldAnimKey] = useState(0);
  const prevStatusRef = useRef(player.status);

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = player.status;
    if (player.status === 'folded' && prev !== 'folded' && prev !== 'empty') {
      setFoldAnimKey((k) => k + 1);
      const t = window.setTimeout(() => setFoldAnimKey(0), 520);
      return () => window.clearTimeout(t);
    }
  }, [player.status]);

  /** Show Call/Fold/etc float on this seat only while the burst is live. */
  const showAction =
    actionBurst != null &&
    actionBurst.seat === player.seat &&
    isSeatActionLabel(actionBurst.label);

  const isBottomHero = isSelf && !landscape && !compact && Math.abs(angle - 90) < 25;
  const betX = 50 + Math.cos(rad) * (landscape ? 22 : compact ? 24 : 25) + (isBottomHero ? 8 : 0);
  const betY = 50 + Math.sin(rad) * (landscape ? 18 : compact ? 20 : 19) - (isBottomHero ? 2 : 0);

  const canFriend = canOpenSeatFriendMenu({
    sessionToken,
    isSelf,
    isBot,
    userId: player.userId,
  });
  const toggleFriendMenu = useCallback(() => {
    setFriendMenuOpen((v) => !v);
  }, []);
  const closeFriendMenu = useCallback(() => setFriendMenuOpen(false), []);

  if (player.status === 'empty') {
    if (spectating || !onSit) {
      return (
        <div
          style={{ left: `${x}%`, top: `${y}%` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 min-h-6 rounded-md border border-dashed border-white/50 bg-black/45 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide table-label-on-felt"
        >
          Empty
        </div>
      );
    }
    return (
      <div
        style={{ left: `${x}%`, top: `${y}%` }}
        className={`absolute -translate-x-1/2 -translate-y-1/2 flex gap-0.5 ${compact ? 'scale-90' : ''}`}
      >
        <Button variant="unstyled"
          type="button"
          onClick={onSit}
          className={`min-h-6 rounded border border-dashed border-white/60 bg-black/50 font-bold uppercase tracking-wide text-white hover:border-white ${
            compact ? 'px-2 py-1 text-[11px]' : 'rounded-md px-2.5 py-1 text-[11px]'
          }`}
        >
          Sit
        </Button>
        {canManageBots && onAddBot && (
          <div className="relative">
            <Button variant="unstyled"
              type="button"
              onClick={() => {
                if (botGroups && botGroups.length > 1) {
                  setBotPickerOpen((v) => !v);
                } else {
                  onAddBot(selectedBotGroupId ?? botGroups?.[0]?.id);
                }
              }}
              className={`min-h-6 rounded border border-dashed border-white/60 bg-black/50 font-bold uppercase tracking-wide text-white hover:border-white ${
                compact ? 'px-2 py-1 text-[11px]' : 'rounded-md px-2.5 py-1 text-[11px]'
              }`}
            >
              Bot
            </Button>
            {botPickerOpen && botGroups && botGroups.length > 1 ? (
              <div className="absolute left-1/2 top-full z-40 mt-1.5 w-40 -translate-x-1/2 overflow-hidden rounded-xl border border-white/20 bg-chrome/95 p-1 text-on-chrome shadow-xl backdrop-blur">
                <div className="px-2 py-1 text-[10px] font-display font-bold uppercase tracking-wider text-brass">
                  Pick bot group
                </div>
                <div className="max-h-44 space-y-0.5 overflow-y-auto">
                  {botGroups.map((g) => (
                    <Button
                      variant="unstyled"
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setBotPickerOpen(false);
                        onAddBot(g.id);
                      }}
                      className={`block w-full truncate rounded-lg px-2 py-1.5 text-left text-xs font-semibold transition hover:bg-white/15 ${
                        g.id === selectedBotGroupId ? 'bg-white/10 text-brass' : 'text-on-chrome'
                      }`}
                    >
                      {g.name}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    );
  }

  const showCards = isSelf && myCards ? myCards : player.holeCards;
  /** Landscape shows opponent backs; portrait shows opponent backs so folds stay readable. */
  const faceDown = !showCards && player.hasCards;
  const dealKey = handId ?? 'idle';
  const folded = player.status === 'folded';
  const sittingOut = player.status === 'sittingOut';
  const cardSize: CardSize = landscape ? 'peek' : compact ? 'sm' : 'sm';
  const avatarSize = compact ? (isSelf ? 56 : 48) : isSelf ? 112 : 104;
  const rawName = player.name ?? 'Seat';
  const displayName = isSelf ? `${rawName.slice(0, 12)} (you)` : rawName.slice(0, landscape ? 10 : compact ? 9 : 12);
  const plateClass = `rounded-xl border px-2 py-1 text-center [--on-chrome:255_255_255] ${
    isSelf || isWinner ? 'border-brass bg-chrome/92' : 'border-white/15 bg-chrome/80'
  }`;
  const showKick = canKick && !!onKick;
  const hasHoleCards = !folded && !!(faceDown || showCards);
  /** Compact self seats float hole cards above the chrome; lift badge clear of them. */
  const actionLiftRem = hasHoleCards && compact && isSelf ? 4.75 : 0;
  const seatAria = [
    player.name?.trim() || `Seat ${player.seat + 1}`,
    formatMoneyAmount(player.stack),
    isSelf ? 'you' : null,
    folded ? 'folded' : sittingOut ? 'sitting out' : player.status === 'allin' ? 'all-in' : null,
    isToAct ? 'to act' : null,
    isDealer ? 'dealer' : null,
    isWinner ? 'winner' : null,
    handName ?? null,
    winPct != null ? `${winPct}%` : null,
    focused ? 'focused' : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <>
      {foldAnimKey > 0 && (
        <div
          key={`fold-${foldAnimKey}`}
          style={
            {
              left: `${x}%`,
              top: `${y}%`,
              '--fold-dx': `${(50 - x) * 4.5}px`,
              '--fold-dy': `${(44 - y) * 3.5}px`,
            } as CSSProperties
          }
          className="animate-card-fold pointer-events-none absolute z-30 flex -space-x-3"
          aria-hidden
        >
          <div className="-rotate-6">
            <PlayingCard faceDown size="peek" />
          </div>
          <div className="rotate-6">
            <PlayingCard faceDown size="peek" />
          </div>
        </div>
      )}

      {player.bet > 0 && (
        <div
          style={{ left: `${betX}%`, top: `${betY}%` }}
          className="absolute z-[12] -translate-x-1/2 -translate-y-1/2"
        >
          <ChipStack amount={player.bet} size="sm" compact />
        </div>
      )}

      <div
        style={{ left: `${x}%`, top: `${y}%` }}
        role="group"
        aria-label={seatAria}
        onClick={onFocus}
        onKeyDown={
          onFocus
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onFocus();
                }
              }
            : undefined
        }
        tabIndex={onFocus ? 0 : undefined}
        className={`absolute -translate-x-1/2 -translate-y-1/2 ${
          isToAct || isWinner || showAction || friendMenuOpen || focused ? 'z-20' : 'z-10'
        } ${onFocus ? 'cursor-pointer' : ''} ${
          focused ? 'rounded-lg ring-2 ring-amber-300/90 ring-offset-2 ring-offset-transparent' : ''
        }`}
      >
        {showAction && actionBurst && (
          <SeatActionPopup
            label={actionBurst.label}
            burstKey={actionBurst.at}
            liftRem={actionLiftRem}
          />
        )}
        <div className={folded || sittingOut ? 'opacity-55' : undefined}>
        {/* —— Landscape reference: cards → red $ → name; D on dealer —— */}
        {landscape ? (
          <div
            className={`relative flex flex-col items-center ${
              isSelf && showCards ? 'w-[4.25rem]' : 'w-[3.6rem]'
            }`}
          >
            {isDealer && (
              <span className="table-chrome-disc table-chrome-disc-ring absolute -right-1 top-0 z-20 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black shadow ring-1">
                D
              </span>
            )}

            {folded && (
              <div className="mb-0.5 font-display text-[12px] font-semibold tracking-wide text-white drop-shadow">
                Fold
              </div>
            )}

            {(faceDown || showCards) && !folded && (
              isSelf && showCards ? (
                <div
                  className={`relative mb-1 ${
                    isToAct ? 'rounded-full p-1 ring-1 ring-dashed ring-white/45' : ''
                  }`}
                >
                  <HoleCardFan
                    cards={showCards}
                    handId={dealKey}
                    winningCards={winningCards}
                    compact
                  />
                </div>
              ) : (
                <div className="relative z-[1] mb-1 flex drop-shadow-md">
                  {faceDown ? (
                    <>
                      <div className="-mr-2.5 origin-bottom -rotate-[8deg]">
                        <PlayingCard
                          key={`${dealKey}-${player.seat}-back-0`}
                          faceDown
                          size="sm"
                          dealDelay={0}
                        />
                      </div>
                      <div className="origin-bottom rotate-[8deg]">
                        <PlayingCard
                          key={`${dealKey}-${player.seat}-back-1`}
                          faceDown
                          size="sm"
                          dealDelay={0.08}
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="-mr-2.5 origin-bottom -rotate-[8deg]">
                        <PlayingCard
                          key={`${dealKey}-${player.seat}-${showCards![0]}`}
                          code={showCards![0]}
                          size="sm"
                          dealDelay={0}
                          highlight={!!winningCards?.has(showCards![0]!)}
                          dimmed={!!winningCards && !winningCards.has(showCards![0]!)}
                        />
                      </div>
                      <div className="origin-bottom rotate-[8deg]">
                        <PlayingCard
                          key={`${dealKey}-${player.seat}-${showCards![1]}`}
                          code={showCards![1]}
                          size="sm"
                          dealDelay={0.08}
                          highlight={!!winningCards?.has(showCards![1]!)}
                          dimmed={!!winningCards && !winningCards.has(showCards![1]!)}
                        />
                      </div>
                    </>
                  )}
                </div>
              )
            )}

            <div className={`relative z-[1] w-full ${plateClass}`}>
              {showKick && onKick && <SeatKickButton onKick={onKick} compact />}
              {isToAct && (
                <div className="pointer-events-none absolute -inset-1 z-0">
                  <SeatTurnRing endsAt={turnEndsAt} totalMs={turnTotalMs ?? 20000} active size={44} />
                </div>
              )}
              <div className="overflow-hidden rounded">
                <FriendableSeatHit
                  enabled={canFriend}
                  label={player.name ?? displayName}
                  open={friendMenuOpen}
                  onToggle={toggleFriendMenu}
                  className="block w-full rounded-none"
                >
                  <div className="truncate px-1 py-0.5 text-center text-[11px] font-bold leading-none text-on-chrome">
                    {displayName}
                  </div>
                </FriendableSeatHit>
                <div className="px-1 py-0.5 text-center text-[11px] font-extrabold tabular-nums leading-none text-brass">
                  {formatMoneyAmount(player.stack)}
                </div>
              </div>
              {canFriend && player.userId ? (
                <SeatFriendMenu
                  targetUserId={player.userId}
                  name={player.name ?? displayName}
                  open={friendMenuOpen}
                  onClose={closeFriendMenu}
                />
              ) : null}
            </div>

            {player.status === 'allin' && !folded && (
              <div className="table-label-on-felt mt-0.5 text-[11px] font-bold uppercase tracking-wider">
                All-in
              </div>
            )}
            {sittingOut && (
              <div className="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-200 drop-shadow">
                Out
              </div>
            )}
            {!sittingOut && player.pendingSitOut && (
              <div className="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-200 drop-shadow">
                Out next
              </div>
            )}
            {showReady && !sittingOut && !player.pendingSitOut && (
              <div className="table-label-on-felt mt-0.5 text-[11px] font-bold uppercase tracking-wider">
                Ready
              </div>
            )}
          </div>
        ) : (
          <div
            className={`relative flex flex-col items-center ${
              compact ? 'w-[3.6rem] px-0 pb-0 pt-0' : 'px-2.5 pb-2 pt-1.5'
            }`}
          >
            {compact && isSelf && (faceDown || showCards) && (
              <div className="pointer-events-none absolute bottom-[calc(100%-0.85rem)] left-1/2 z-0 -translate-x-1/2">
                {faceDown ? (
                  <div className="flex items-end drop-shadow-[0_4px_12px_rgba(0,0,0,0.55)]">
                    <div className="relative z-[1] -mr-2 origin-bottom -rotate-[8deg]">
                      <PlayingCard
                        key={`${dealKey}-${player.seat}-back-0`}
                        faceDown
                        size="peek"
                        dealDelay={0}
                      />
                    </div>
                    <div className="relative z-[2] origin-bottom rotate-[8deg]">
                      <PlayingCard
                        key={`${dealKey}-${player.seat}-back-1`}
                        faceDown
                        size="peek"
                        dealDelay={0.08}
                      />
                    </div>
                  </div>
                ) : showCards ? (
                  <HoleCardFan
                    cards={showCards}
                    handId={dealKey}
                    winningCards={winningCards}
                    compact
                  />
                ) : null}
              </div>
            )}

            { (faceDown || showCards) && !(compact && isSelf) && (
              isSelf && showCards ? (
                <HoleCardFan
                  cards={showCards}
                  handId={dealKey}
                  winningCards={winningCards}
                />
              ) : (
                <div className="relative z-[1] mb-0.5 flex gap-0.5 drop-shadow-md">
                  {faceDown ? (
                    <>
                      <PlayingCard key={`${dealKey}-${player.seat}-back-0`} faceDown size={cardSize} dealDelay={0} />
                      <PlayingCard key={`${dealKey}-${player.seat}-back-1`} faceDown size={cardSize} dealDelay={0.08} />
                    </>
                  ) : showCards ? (
                    <>
                      <PlayingCard
                        key={`${dealKey}-${player.seat}-${showCards[0]}`}
                        code={showCards[0]}
                        size={cardSize}
                        dealDelay={0}
                        highlight={!!winningCards?.has(showCards[0]!)}
                        dimmed={!!winningCards && !winningCards.has(showCards[0]!)}
                      />
                      <PlayingCard
                        key={`${dealKey}-${player.seat}-${showCards[1]}`}
                        code={showCards[1]}
                        size={cardSize}
                        dealDelay={0.08}
                        highlight={!!winningCards?.has(showCards[1]!)}
                        dimmed={!!winningCards && !winningCards.has(showCards[1]!)}
                      />
                    </>
                  ) : null}
                </div>
              )
            )}

            {handName && !compact && (
              <div
                className={`relative z-[1] mb-0.5 rounded px-1.5 py-0.5 text-[11px] font-bold tracking-wide ${
                  isWinner ? 'table-stack-winner' : 'bg-black/70 text-white'
                }`}
              >
                {handName}
              </div>
            )}

            {compact ? (
              <div className="relative z-[1] flex w-full flex-col items-center">
                <div className="relative mb-0.5 shrink-0">
                  {isToAct && (
                    <div className="pointer-events-none absolute -inset-1">
                      <SeatTurnRing
                        endsAt={turnEndsAt}
                        totalMs={turnTotalMs ?? 20000}
                        active
                        size={isSelf ? 36 : 32}
                      />
                    </div>
                  )}
                  <FriendableSeatHit
                    enabled={canFriend}
                    label={player.name ?? displayName}
                    open={friendMenuOpen}
                    onToggle={toggleFriendMenu}
                  >
                    <PlayerAvatar
                      avatarId={player.avatarId}
                      avatarUrl={player.avatarUrl}
                      userId={player.userId}
                      size={avatarSize}
                      className="relative z-[1]"
                    />
                  </FriendableSeatHit>
                </div>
                <div className="relative w-full">
                  {showKick && onKick && <SeatKickButton onKick={onKick} compact />}
                  <div className={`flex w-full min-w-[4.5rem] flex-col ${plateClass}`}>
                    <FriendableSeatHit
                      enabled={canFriend}
                      label={player.name ?? displayName}
                      open={friendMenuOpen}
                      onToggle={toggleFriendMenu}
                      className="block w-full rounded-none"
                    >
                      <span className="block truncate text-center text-[11px] font-bold leading-tight text-on-chrome">
                        {displayName}
                      </span>
                    </FriendableSeatHit>
                    <span className="text-center text-[11px] font-bold tabular-nums leading-tight text-brass">
                      {formatMoneyAmount(player.stack)}
                    </span>
                  </div>
                  {canFriend && player.userId ? (
                    <SeatFriendMenu
                      targetUserId={player.userId}
                      name={player.name ?? displayName}
                      open={friendMenuOpen}
                      onClose={closeFriendMenu}
                    />
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="relative z-[1] flex flex-col items-center gap-1">
                <div
                  className={`relative shrink-0 rounded-full ${isToAct ? 'avatar-turn-glow' : ''} ${isSelf && !isToAct ? 'ring-2 ring-brass' : ''}`}
                >
                  {isToAct && (
                    <div className="pointer-events-none absolute -inset-1.5">
                      <SeatTurnRing
                        endsAt={turnEndsAt}
                        totalMs={turnTotalMs ?? 20000}
                        active
                        size={isSelf ? 64 : 56}
                      />
                    </div>
                  )}
                  <FriendableSeatHit
                    enabled={canFriend}
                    label={player.name ?? displayName}
                    open={friendMenuOpen}
                    onToggle={toggleFriendMenu}
                  >
                    <PlayerAvatar
                      avatarId={player.avatarId}
                      avatarUrl={player.avatarUrl}
                      userId={player.userId}
                      size={avatarSize}
                      ring={isSelf || isToAct ? 'gold' : 'white'}
                      className="relative z-[1]"
                    />
                  </FriendableSeatHit>
                </div>
                <div className={`relative min-w-[6.5rem] ${plateClass}`}>
                  {showKick && onKick && <SeatKickButton onKick={onKick} />}
                  <FriendableSeatHit
                    enabled={canFriend}
                    label={player.name ?? displayName}
                    open={friendMenuOpen}
                    onToggle={toggleFriendMenu}
                    className="block rounded-none"
                  >
                    <span className="block truncate text-center text-[12px] font-bold leading-tight text-on-chrome">
                      {displayName}
                    </span>
                  </FriendableSeatHit>
                  <span className="block text-center text-[13px] font-bold tabular-nums leading-tight text-brass">
                    {formatMoneyAmount(player.stack)}
                  </span>
                  {canFriend && player.userId ? (
                    <SeatFriendMenu
                      targetUserId={player.userId}
                      name={player.name ?? displayName}
                      open={friendMenuOpen}
                      onClose={closeFriendMenu}
                    />
                  ) : null}
                </div>
              </div>
            )}

            {handName && compact && (
              <div
                className={`relative z-[1] mt-0.5 max-w-full truncate rounded px-1 py-0.5 text-[11px] font-bold tracking-wide ${
                  isWinner ? 'table-stack-winner' : 'bg-black/70 text-white'
                }`}
              >
                {handName}
                {winPct != null ? (
                  <span className="ml-1 tabular-nums text-amber-200">{winPct}%</span>
                ) : null}
              </div>
            )}
            {!handName && winPct != null && compact && (
              <div className="relative z-[1] mt-0.5 rounded bg-black/70 px-1 py-0.5 text-[11px] font-bold tabular-nums text-amber-200">
                {winPct}%
              </div>
            )}

            {player.status === 'allin' && (
              <div className="table-label-on-felt relative z-[1] mt-0.5 text-[11px] font-bold uppercase tracking-[0.14em]">
                All-in
              </div>
            )}
            {folded && (
              <span className="relative z-[1] mt-0.5 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold text-white">
                Fold
              </span>
            )}
            {sittingOut && (
              <div className="relative z-[1] mt-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-200">
                Sitting out
              </div>
            )}
            {!sittingOut && player.pendingSitOut && (
              <div className="relative z-[1] mt-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-200">
                Out next
              </div>
            )}
            {showReady && !sittingOut && !player.pendingSitOut && (
              <div className="table-label-on-felt relative z-[1] mt-0.5 text-[11px] font-bold uppercase tracking-[0.14em]">
                Ready
              </div>
            )}
          </div>
        )}

        {isWinner && winAmount != null && winAmount > 0 && (
          <div className="table-label-on-felt mt-0.5 text-center text-[11px] font-extrabold drop-shadow">
            +{formatMoneyAmount(winAmount)}
          </div>
        )}
        {isBot && canManageBots && onRemoveBot && !compact && (
          <Button variant="unstyled"
            type="button"
            onClick={onRemoveBot}
            className="mt-0.5 min-h-6 text-[11px] text-white/80 hover:text-red-300"
          >
            Remove
          </Button>
        )}
        {isBot && canManageBots && onRemoveBot && compact && !landscape && (
          <Button variant="unstyled"
            type="button"
            onClick={onRemoveBot}
            aria-label="Remove bot"
            className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-[11px] text-white hover:text-red-300"
          >
            ×
          </Button>
        )}
        </div>
      </div>
    </>
  );
}
