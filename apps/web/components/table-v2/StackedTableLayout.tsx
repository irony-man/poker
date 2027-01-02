'use client';
import { Button } from '@/components/ui';

import { ChipDisc, ChipStack } from '../ChipStack';
import { CommunityBoard } from '../CommunityBoard';
import { HoleCardFan } from '../PlayingCard';
import { PlayerAvatar } from '../PlayerAvatar';
import { SeatTurnRing } from '../TurnTimer';
import { formatMoneyAmount } from '@/lib/currency';
import { computeHeroHandName } from '@/lib/heroHudOdds';
import type { PrivateView, PublicPlayer, PublicTable } from '@/lib/store';

function ovalSeatCoords(count: number): Array<{ x: number; y: number }> {
  if (count <= 0) return [];
  if (count === 1) return [{ x: 50, y: 12 }];
  if (count === 2)
    return [
      { x: 22, y: 20 },
      { x: 78, y: 20 },
    ];
  if (count === 3)
    return [
      { x: 16, y: 36 },
      { x: 50, y: 11 },
      { x: 84, y: 36 },
    ];
  if (count === 4)
    return [
      { x: 15, y: 34 },
      { x: 38, y: 11 },
      { x: 62, y: 11 },
      { x: 85, y: 34 },
    ];
  if (count === 5)
    return [
      { x: 15, y: 74 },
      { x: 15, y: 34 },
      { x: 50, y: 11 },
      { x: 85, y: 34 },
      { x: 85, y: 74 },
    ];
  // 6–8 opponents: arc around the upper & side perimeter of the oval
  const coords: Array<{ x: number; y: number }> = [];
  const startDeg = 155;
  const endDeg = 385;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const rad = ((startDeg + t * (endDeg - startDeg)) * Math.PI) / 180;
    const x = 50 + Math.cos(rad) * 37;
    const y = 47 + Math.sin(rad) * 36;
    coords.push({ x, y });
  }
  return coords;
}

function OpponentSeat({
  player,
  isToAct,
  isDealer,
  onSit,
  focused,
  onFocus,
  winPct,
  showCards,
  pos,
  turnEndsAt,
  turnTotalMs,
  onRemoveBot,
}: {
  player: PublicPlayer;
  isToAct: boolean;
  turnEndsAt?: number | null;
  turnTotalMs: number;
  isDealer: boolean;
  onSit?: () => void;
  focused?: boolean;
  onFocus?: () => void;
  winPct?: number | null;
  showCards?: boolean;
  pos: { x: number; y: number };
  onRemoveBot?: () => void;
}) {
  const empty = player.status === 'empty';
  const folded = player.status === 'folded';
  const sittingOut = player.status === 'sittingOut';

  const posStyle = {
    left: `${pos.x}%`,
    top: `${pos.y}%`,
  };

  if (empty) {
    return (
      <Button variant="unstyled"
        type="button"
        disabled={!onSit}
        onClick={onSit}
        style={posStyle}
        className="absolute z-10 flex w-[76px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 disabled:opacity-50"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-white/40 bg-black/25 text-[9px] font-semibold uppercase tracking-wide text-white/80">
          Sit
        </span>
        <span className="rounded-md bg-black/50 px-1.5 py-0.5 text-[9px] font-medium text-on-chrome/85">
          Open
        </span>
      </Button>
    );
  }

  const body = (
    <>
      <div className="relative mx-auto mb-1.5 w-10">
        <SeatTurnRing
          endsAt={turnEndsAt}
          totalMs={turnTotalMs}
          active={isToAct}
          size={40}
          showSeconds={false}
        />
        <div
          className={`overflow-hidden rounded-full ${
            isToAct && !turnEndsAt ? 'ring-2 ring-[#e8c15a] ring-offset-2 ring-offset-transparent' : ''
          } ${focused ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-transparent' : ''} ${
            folded || sittingOut ? 'opacity-55' : ''
          }`}
        >
          <PlayerAvatar
            avatarId={player.avatarId}
            avatarUrl={player.avatarUrl}
            userId={player.userId}
            size={40}
            title={player.name ?? 'Player'}
          />
        </div>
        {onRemoveBot && !onFocus ? (
          <button
            type="button"
            className="seat-avatar-remove"
            aria-label={`Remove ${player.name ?? 'bot'}`}
            onClick={onRemoveBot}
          >
            ×
          </button>
        ) : null}
        {isDealer ? (
          <span className="absolute -bottom-0.5 -right-0.5 z-[3] flex h-4 w-4 items-center justify-center rounded-full bg-white text-[8px] font-black text-black shadow">
            D
          </span>
        ) : null}
      </div>
      <div
        className={`flex max-w-[82px] flex-col items-center rounded-lg border px-1.5 py-0.5 text-center shadow-sm ${
          folded || sittingOut
            ? 'border-white/10 bg-[#101830]/75 opacity-65'
            : 'border-white/15 bg-[#101830]/90'
        }`}
      >
        <span className="max-w-[72px] truncate text-[10px] font-semibold leading-tight text-white">
          {player.name ?? 'Player'}
        </span>
        <span className="text-[10px] font-semibold tabular-nums leading-tight text-[#e8c15a]">
          {formatMoneyAmount(player.stack)}
        </span>
      </div>
      {showCards && player.holeCards ? (
        <div className="mt-0.5 scale-90">
          <HoleCardFan cards={player.holeCards} compact />
        </div>
      ) : null}
      {player.bet > 0 ? (
        <span className="mt-0.5">
          <ChipDisc amount={player.bet} size={18} showValue />
        </span>
      ) : folded ? (
        <span className="mt-0.5 rounded-full bg-white/15 px-1.5 py-0.2 text-[8px] font-semibold uppercase tracking-wide text-white/75">
          Fold
        </span>
      ) : null}
    </>
  );

  if (onFocus) {
    return (
      <div
        style={posStyle}
        className="absolute z-10 flex w-[84px] -translate-x-1/2 -translate-y-1/2 flex-col items-center"
      >
        <div className="relative flex w-full flex-col items-center">
          <Button
            variant="unstyled"
            type="button"
            onClick={onFocus}
            className="flex w-full flex-col items-center"
          >
            {body}
          </Button>
          {onRemoveBot ? (
            <div className="pointer-events-none absolute left-1/2 top-0 w-10 -translate-x-1/2">
              <button
                type="button"
                className="seat-avatar-remove pointer-events-auto"
                aria-label={`Remove ${player.name ?? 'bot'}`}
                onClick={onRemoveBot}
              >
                ×
              </button>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      style={posStyle}
      className="absolute z-10 flex w-[84px] -translate-x-1/2 -translate-y-1/2 flex-col items-center"
    >
      {body}
    </div>
  );
}

export function StackedTableLayout({
  table,
  priv,
  userId,
  spectating,
  potTotal,
  highlightMode,
  winningCards,
  onSit,
  canSit,
  focusedSeat,
  onFocusSeat,
  winPctBySeat,
  perspective = '2d',
  turnTotalMs,
  canManageBots = false,
  onRemoveBot,
}: {
  table: PublicTable;
  priv: PrivateView | null;
  userId: string | null;
  spectating: boolean;
  potTotal: number;
  highlightMode: boolean;
  winningCards?: Set<string>;
  onSit?: (seat: number) => void;
  canSit?: boolean;
  focusedSeat?: number | null;
  onFocusSeat?: (seat: number) => void;
  winPctBySeat?: Map<number, number>;
  /** When `3d`, the parent `Table3dStage` draws the tilted oval — skip the flat felt. */
  perspective?: '2d' | '3d';
  /** Full length of the current turn; defaults to the table's turn time. */
  turnTotalMs?: number;
  canManageBots?: boolean;
  onRemoveBot?: (seat: number) => void;
}) {
  const timerTotal = turnTotalMs ?? table.config.turnTimeMs;
  const mySeat = table.players.find((p) => p.userId === userId)?.seat;
  const hero = mySeat !== undefined ? table.players[mySeat] : undefined;
  const opponents = table.players.filter((p) => p.seat !== mySeat);
  const coords = ovalSeatCoords(opponents.length);
  const hole = priv?.holeCards ?? null;
  const inHand =
    table.street !== 'waiting' &&
    table.street !== 'payout' &&
    table.street !== 'showdown';
  const handName = hole && inHand ? computeHeroHandName(hole, table.community) : null;
  const showHeroHud = !spectating && mySeat !== undefined;
  const potAmount = Math.max(potTotal, table.pot);
  const sidePotCount = table.sidePots?.length ?? 0;

  const focusPlayer =
    spectating && focusedSeat != null
      ? table.players.find((p) => p.seat === focusedSeat)
      : undefined;
  const focusHole = focusPlayer?.holeCards ?? null;
  const focusHandName =
    focusHole != null ? computeHeroHandName(focusHole, table.community) : null;
  const focusWinPct =
    focusedSeat != null && winPctBySeat?.has(focusedSeat)
      ? winPctBySeat.get(focusedSeat)!
      : null;

  const streetLabel =
    table.street === 'flop' || table.street === 'turn' || table.street === 'river'
      ? table.street.toUpperCase()
      : null;

  const showFlatFelt = perspective !== '3d';

  return (
    <div className="absolute inset-0 flex min-h-0 flex-col overflow-hidden px-2 pb-2 pt-1.5">
      {/* Upper oval felt stage with opponents arranged around the perimeter */}
      <div className="relative min-h-0 flex-1">
        {showFlatFelt ? (
          <>
            <div className="felt-surface shadow-felt absolute inset-x-5 inset-y-4 rounded-[48%] border-[4px] border-white/10" />
            <div className="pointer-events-none absolute inset-x-7 inset-y-6 rounded-[48%] border border-white/10" />
          </>
        ) : null}

        {opponents.map((p, idx) => (
          <OpponentSeat
            key={p.seat}
            player={p}
            pos={coords[idx] ?? { x: 50, y: 12 }}
            isToAct={table.toAct === p.seat}
            turnEndsAt={table.toAct === p.seat ? table.turnEndsAt : null}
            turnTotalMs={timerTotal}
            isDealer={table.dealerButton === p.seat}
            onSit={
              canSit && p.status === 'empty' && onSit ? () => onSit(p.seat) : undefined
            }
            focused={spectating && focusedSeat === p.seat}
            onFocus={
              spectating && p.status !== 'empty' && onFocusSeat
                ? () => onFocusSeat(p.seat)
                : undefined
            }
            winPct={
              p.holeCards && winPctBySeat?.has(p.seat) ? winPctBySeat.get(p.seat)! : null
            }
            showCards={Boolean(p.holeCards)}
            onRemoveBot={
              canManageBots && onRemoveBot && p.userId?.startsWith('bot:')
                ? () => onRemoveBot(p.seat)
                : undefined
            }
          />
        ))}

        {/* Centered pot + community board inside the oval */}
        <div className="absolute left-1/2 top-[51%] z-[5] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5">
          <div className="flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-0.5 text-xs font-bold tabular-nums text-white shadow">
            <ChipStack amount={Math.max(potAmount, 1)} size="sm" label={false} />
            <span>Pot {formatMoneyAmount(potAmount)}</span>
            {hero && hero.bet > 0 ? (
              <ChipDisc amount={hero.bet} size={18} showValue />
            ) : null}
          </div>
          <CommunityBoard
            cards={table.community}
            handId={table.handId}
            cardSize="sm"
            compact
            fillSlots={5}
            highlightMode={highlightMode}
            winningCards={winningCards}
            street={table.street}
          />
          {streetLabel ? (
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/70">
              {streetLabel}
            </span>
          ) : null}
          {sidePotCount > 1 ? (
            <span className="rounded bg-black/45 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-on-chrome/85">
              {sidePotCount} pots
            </span>
          ) : null}
        </div>
      </div>

      {/* Bottom Hero HUD (cards + avatar/stack pill) */}
      {showHeroHud ? (
        <div className="mt-1 flex shrink-0 items-center justify-center gap-4 px-2 pb-1">
          <div className="flex flex-col items-center">
            {handName ? (
              <p className="mb-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                {handName}
              </p>
            ) : hero?.status === 'folded' ? (
              <p className="mb-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white/75">
                Folded
              </p>
            ) : null}
            {hole ? (
              <HoleCardFan
                cards={hole}
                large
                handId={table.handId}
                winningCards={highlightMode ? winningCards : null}
              />
            ) : (
              <div className="h-[5.5rem]" />
            )}
          </div>
          {hero ? (
            <div className="flex flex-col items-center pt-1.5">
              <div className="relative mb-2">
                <SeatTurnRing
                  endsAt={table.turnEndsAt}
                  totalMs={timerTotal}
                  active={table.toAct === hero.seat}
                  size={44}
                />
                <div
                  className={`overflow-hidden rounded-full ${
                    table.toAct === hero.seat && !table.turnEndsAt
                      ? 'ring-2 ring-[#e8c15a] ring-offset-2 ring-offset-transparent'
                      : ''
                  }`}
                >
                  <PlayerAvatar
                    avatarId={hero.avatarId}
                    avatarUrl={hero.avatarUrl}
                    userId={hero.userId}
                    size={44}
                    title={hero.name ?? 'You'}
                  />
                </div>
              </div>
              <div className="flex flex-col items-center rounded-lg border border-[#e8c15a]/60 bg-[#101830]/95 px-2.5 py-1 text-center shadow">
                <span className="max-w-[96px] truncate text-[11px] font-semibold leading-tight text-white">
                  {hero.name ?? 'You'} (you)
                </span>
                <span className="text-[11px] font-bold tabular-nums leading-tight text-[#e8c15a]">
                  {formatMoneyAmount(hero.stack)}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      ) : spectating ? (
        <div className="mt-1 flex shrink-0 flex-col items-center pb-1">
          {focusPlayer ? (
            <>
              <p className="mb-0.5 max-w-full truncate text-xs font-semibold text-white">
                {focusPlayer.name ?? `Seat ${focusPlayer.seat}`}
                {focusWinPct != null ? (
                  <span className="ml-2 tabular-nums text-amber-200">{focusWinPct}%</span>
                ) : null}
              </p>
              {focusHandName ? (
                <p className="table-label-on-felt mb-1 text-xs font-medium uppercase tracking-wide text-on-chrome/85">
                  {focusHandName}
                </p>
              ) : null}
              {focusHole ? (
                <HoleCardFan
                  cards={focusHole}
                  large
                  handId={table.handId}
                  winningCards={highlightMode ? winningCards : null}
                />
              ) : (
                <p className="mb-2 text-[11px] text-on-chrome/75">Hand not shown</p>
              )}
            </>
          ) : (
            <p className="text-[11px] text-on-chrome/75">Tap a player to focus</p>
          )}
        </div>
      ) : (
        <div className="h-2 shrink-0" />
      )}
    </div>
  );
}
