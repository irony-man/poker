'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CONTEST_COMPLETION_WHUFFIES, type ContestHandSummary, type ContestPlacement, type ContestView } from '@poker/protocol';
import { ChipsImage, CurrencyIcon, MoneyAmount } from '@/components/CurrencyIcon';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button, RangeField, Table, Tabs, TextField } from '@/components/ui';
import { RatingDelta } from '@/features/profile/RatingPanel';
import { parsePlayedHand } from '@/features/progress/playedHand';
import { SharedHandRow } from '@/features/progress/SharedHandRow';
import { clearStayOnContest } from '@/lib/contestStay';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyAmount, formatMoneyLabel } from '@/lib/currency';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { canNativeShare, shareOrCopy } from '@/lib/share';
import {
  contestDuration,
  contestEliminations,
  contestStackSeries,
  type Elimination,
  type HandStacks,
} from './contestDerived';

type ResultTab = 'overview' | 'standings' | 'hands' | 'graph';
type GraphFilter = 'all' | 'me' | 'top';

const PANEL = 'rounded-2xl border border-line bg-panel p-4 sm:p-5';
const PAGE_SIZE = 8;
const STROKES = ['text-primary', 'text-brass', 'text-positive', 'text-danger', 'text-muted', 'text-sidebar'];

function parseContestHand(hand: ContestHandSummary, contestId: string, userId: string | null) {
  const startedMs = hand.startedAt ?? hand.endedAt ?? 0;
  return parsePlayedHand(
    {
      id: hand.id,
      tableId: '',
      handId: hand.id,
      contestId,
      source: 'online',
      startedAt: new Date(startedMs).toISOString(),
      endedAt: hand.endedAt != null ? new Date(hand.endedAt).toISOString() : null,
      resultJson: hand.resultJson ?? {},
    },
    userId ?? '',
  );
}

function formatWhen(ms: number | null): string | null {
  if (ms == null) return null;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function ordinal(place: number): string {
  const mod100 = place % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${place}th`;
  switch (place % 10) {
    case 1:
      return `${place}st`;
    case 2:
      return `${place}nd`;
    case 3:
      return `${place}rd`;
    default:
      return `${place}th`;
  }
}

function whuffiesFor(contest: ContestView, place: ContestPlacement): number {
  if (contest.status !== 'completed') return 0;
  if (place.prizeWhuffies != null) return place.prizeWhuffies;
  const entrant = contest.entrants.find((row) => row.userId === place.userId);
  if (entrant?.isBot) return 0;
  return CONTEST_COMPLETION_WHUFFIES;
}

function lastStacks(series: HandStacks[]): Map<string, number> {
  const stacks = new Map<string, number>();
  for (const row of series) {
    for (const player of row.players) stacks.set(player.userId, player.stack);
  }
  return stacks;
}

function netChips(contest: ContestView, place: ContestPlacement, finals: Map<string, number>): number | null {
  const prize = place.prizeChips ?? 0;
  if (place.place === 1 && prize > 0) return prize - contest.entryFee;
  if (place.place !== 1 && contest.entryFee > 0) return -contest.entryFee;
  const finalStack = finals.get(place.userId);
  if (finalStack == null) return null;
  return finalStack - contest.startingStack;
}

function ChipDelta({ amount }: { amount: number | null }) {
  if (amount == null) return <span className="text-sm text-muted">—</span>;
  if (amount === 0) return <span className="text-sm font-bold tabular-nums text-muted">0</span>;
  const up = amount > 0;
  return (
    <MoneyAmount
      amount={Math.abs(amount)}
      prefix={up ? '+' : '−'}
      showChips
      chipsClassName="!h-4 !w-auto sm:!h-4"
      className={`text-sm font-bold ${up ? 'text-positive' : 'text-danger'}`}
    />
  );
}

export function ContestResults({
  contest,
  hands,
  userId,
  signedIn,
}: {
  contest: ContestView;
  hands: ContestHandSummary[];
  userId: string | null;
  signedIn: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const entrant = signedIn && contest.entrants.some((row) => row.userId === userId);

  function copyLink() {
    void shareOrCopy({
      url: window.location.href,
      title: contest.name,
      text: `${contest.name} results on POKR`,
    }).then((result) => {
      if (result !== 'copied') return;
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  }

  if (contest.status === 'running') {
    return (
      <div className="flex flex-col gap-4">
        <ShareRow copied={copied} onCopy={copyLink} />
        <LiveBoard contest={contest} userId={userId} />
      </div>
    );
  }

  if (contest.status === 'cancelled') {
    return (
      <div className="flex flex-col gap-4">
        <ShareRow copied={copied} onCopy={copyLink} />
        <Cancelled contest={contest} />
      </div>
    );
  }

  return (
    <Finished
      contest={contest}
      hands={hands}
      userId={userId}
      signedIn={signedIn}
      spectator={Boolean(signedIn && !entrant)}
      copied={copied}
      onCopy={copyLink}
    />
  );
}

function ShareRow({ copied, onCopy }: { copied: boolean; onCopy: () => void }) {
  const native = canNativeShare();
  return (
    <div className="flex justify-end">
      <Button type="button" onClick={onCopy}>
        <ShellIcon name={native ? 'share' : 'link'} size={16} />
        {copied ? 'Link copied' : native ? 'Share results' : 'Copy result link'}
      </Button>
    </div>
  );
}

function Finished({
  contest,
  hands,
  userId,
  signedIn,
  spectator,
  copied,
  onCopy,
}: {
  contest: ContestView;
  hands: ContestHandSummary[];
  userId: string | null;
  signedIn: boolean;
  spectator: boolean;
  copied: boolean;
  onCopy: () => void;
}) {
  const [tab, setTab] = useState<ResultTab>('overview');
  const [handQuery, setHandQuery] = useState('');
  const [handPage, setHandPage] = useState(0);
  const series = useMemo(() => contestStackSeries(hands), [hands]);
  const eliminations = useMemo(() => contestEliminations(hands), [hands]);
  const graphReady = series.length > 1;
  const active: ResultTab = tab === 'graph' && !graphReady ? 'overview' : tab;
  const places = [...contest.placements].sort((a, b) => a.place - b.place);
  const noHands = contest.handsPlayed === 0 && hands.length === 0;

  function openHand(handNumber: number) {
    setHandQuery(String(handNumber));
    setHandPage(0);
    setTab('hands');
  }

  const tabs: { id: ResultTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'standings', label: 'Standings' },
    { id: 'hands', label: `Hands · ${contest.handsPlayed}` },
  ];
  if (graphReady) tabs.push({ id: 'graph', label: 'Chip graph' });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusLine contest={contest} />
        <Button type="button" onClick={onCopy}>
          <ShellIcon name={canNativeShare() ? 'share' : 'link'} size={16} />
          {copied ? 'Link copied' : canNativeShare() ? 'Share results' : 'Copy result link'}
        </Button>
      </div>

      {spectator ? (
        <p className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-primary">
          You did not play this contest.
        </p>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Tabs
            label="Contest results sections"
            variant="underline"
            idPrefix="contest-results-tab"
            selected={active}
            onSelect={setTab}
            options={tabs}
          />

          {active === 'overview' ? (
            <Overview
              contest={contest}
              hands={hands}
              places={places}
              series={series}
              eliminations={eliminations}
              userId={userId}
              signedIn={signedIn}
              noHands={noHands}
              onHand={openHand}
            />
          ) : null}

          {active === 'standings' ? (
            <div className="flex flex-col gap-4">
              <StandingsTable contest={contest} places={places} series={series} eliminations={eliminations} userId={userId} />
              <EliminationList contest={contest} eliminations={eliminations} hands={hands} onHand={openHand} />
              <PrizeNote contest={contest} />
            </div>
          ) : null}

          {active === 'hands' ? (
            <HandsTab
              contest={contest}
              hands={hands}
              userId={userId}
              query={handQuery}
              page={handPage}
              onQuery={(value) => {
                setHandQuery(value);
                setHandPage(0);
              }}
              onPage={setHandPage}
            />
          ) : null}

          {active === 'graph' && graphReady ? (
            <ChipGraph
              contest={contest}
              series={series}
              eliminations={eliminations}
              hands={hands}
              userId={signedIn ? userId : null}
              onHand={openHand}
              detailed
            />
          ) : null}
        </div>

        {active === 'hands' || active === 'graph' ? null : <Facts contest={contest} userId={userId} />}
      </div>
    </div>
  );
}

function StatusLine({ contest }: { contest: ContestView }) {
  const ended = formatWhen(contest.completedAt);
  const started = formatWhen(contest.startedAt);
  const players = `${contest.entrants.length}/${contest.fieldSize} players`;
  const when =
    contest.status === 'cancelled'
      ? contest.startedAt == null
        ? 'Did not start'
        : ended
          ? `Cancelled ${ended}`
          : 'Cancelled'
      : ended
        ? `Ended ${ended}`
        : started
          ? `Started ${started}`
          : null;
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${contest.status === 'cancelled' ? 'bg-danger/10 text-danger' : 'bg-positive/15 text-positive'}`}>
        {contest.status === 'cancelled' ? 'Cancelled' : 'Completed'}
      </span>
      <span className="rounded-full border border-line bg-page px-2 py-0.5 text-[11px] font-bold text-muted">
        {contest.isPrivate ? 'Private' : 'Public'}
      </span>
      <span>Code {contest.inviteCode}</span>
      <span aria-hidden>·</span>
      <span>{players}</span>
      {when ? (
        <>
          <span aria-hidden>·</span>
          <span>{when}</span>
        </>
      ) : null}
    </p>
  );
}

function Overview({
  contest,
  hands,
  places,
  series,
  eliminations,
  userId,
  signedIn,
  noHands,
  onHand,
}: {
  contest: ContestView;
  hands: ContestHandSummary[];
  places: ContestPlacement[];
  series: HandStacks[];
  eliminations: Elimination[];
  userId: string | null;
  signedIn: boolean;
  noHands: boolean;
  onHand: (handNumber: number) => void;
}) {
  const biggest = biggestPot(hands);
  return (
    <div className="flex flex-col gap-4">
      {noHands ? (
        <section className={`${PANEL} py-10 text-center`}>
          <h2 className="font-display text-xl font-bold text-primary">No hands were played</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            This contest ended with an empty hand history.
          </p>
        </section>
      ) : (
        <Podium contest={contest} places={places} series={series} eliminations={eliminations} hands={hands} />
      )}
      <KpiStrip contest={contest} />
      {!noHands ? (
        <StandingsTable contest={contest} places={places} series={series} eliminations={eliminations} userId={userId} />
      ) : places.length > 0 ? (
        <StandingsTable contest={contest} places={places} series={series} eliminations={eliminations} userId={userId} />
      ) : null}
      <EliminationList contest={contest} eliminations={eliminations} hands={hands} onHand={onHand} />
      {biggest ? (
        <section className={PANEL}>
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Biggest pot</p>
          <p className="mt-1 font-display text-2xl font-bold text-primary">{formatMoneyLabel(biggest.amount)}</p>
          <p className="mt-1 text-sm text-muted">
            Hand #{biggest.handNumber}
            {biggest.name ? ` · ${biggest.name}` : ''}
            {biggest.handName ? ` · ${biggest.handName}` : ''}
          </p>
          <Button variant="textBrass" type="button" className="mt-2" onClick={() => onHand(biggest.handNumber)}>
            See hand
          </Button>
        </section>
      ) : null}
      {series.length > 1 ? (
        <ChipGraph
          contest={contest}
          series={series}
          eliminations={eliminations}
          hands={hands}
          userId={signedIn ? userId : null}
          onHand={onHand}
        />
      ) : null}
    </div>
  );
}

function Podium({
  contest,
  places,
  series,
  eliminations,
  hands,
}: {
  contest: ContestView;
  places: ContestPlacement[];
  series: HandStacks[];
  eliminations: Elimination[];
  hands: ContestHandSummary[];
}) {
  const winner = places.find((place) => place.place === 1);
  if (!winner) {
    return places.length === 0 ? (
      <p className={`${PANEL} text-sm text-muted`}>No final places were recorded.</p>
    ) : null;
  }
  const finals = lastStacks(series);
  const net = netChips(contest, winner, finals);
  const whuffies = whuffiesFor(contest, winner);
  const blurb = winnerBlurb(contest, winner, eliminations, hands);
  if (places.length < 3) {
    return (
      <section className="rounded-2xl bg-chrome p-4 text-on-chrome [--on-chrome:255_255_255] sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-on-chrome/15">
              <ShellIcon name="trophy" size={22} />
            </div>
            <PlayerAvatar userId={winner.userId} size={48} title={winner.name} />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-brass">
                {contest.mode === 'chips' ? 'Winner · last player standing' : 'Winner · highest stack'}
              </p>
              <p className="truncate font-display text-2xl font-bold">{winner.name}</p>
              {blurb ? <p className="mt-0.5 text-sm text-on-chrome/80">{blurb}</p> : null}
            </div>
          </div>
          <div className="shrink-0 sm:text-right">
            {net != null ? (
              <MoneyAmount
                amount={Math.abs(net)}
                prefix={net > 0 ? '+' : net < 0 ? '−' : ''}
                showChips
                chipsClassName="!h-5 !w-auto sm:!h-5"
                className={`font-display text-xl font-bold ${net > 0 ? 'text-positive' : 'text-on-chrome'}`}
              />
            ) : (winner.prizeChips ?? 0) > 0 ? (
              <MoneyAmount amount={winner.prizeChips} prefix="+" showChips chipsClassName="!h-5 !w-auto sm:!h-5" className="font-display text-xl font-bold text-positive" />
            ) : null}
            {net != null ? <p className="text-xs text-on-chrome/70">Net chips</p> : null}
            {whuffies > 0 ? (
              <MoneyAmount amount={whuffies} prefix="+" showWhuffies className="mt-1 text-sm font-bold text-brass" />
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  const steps = [places[1], places[0], places[2]].filter((place): place is ContestPlacement => place != null);
  return (
    <section className="rounded-2xl bg-chrome p-4 text-on-chrome [--on-chrome:255_255_255] sm:p-5">
      <p className="text-[11px] font-bold uppercase tracking-wide text-brass">Payout ladder</p>
      <p className="mt-1 font-display text-2xl font-bold">
        {(winner.prizeChips ?? 0) > 0
          ? `${winner.name} wins ${formatMoneyLabel(winner.prizeChips)} chips`
          : winner.name}
      </p>
      {blurb ? <p className="mt-1 text-sm text-on-chrome/80">{blurb}</p> : null}
      <ol className="mt-5 flex items-end justify-center gap-2 sm:gap-4">
        {steps.map((place) => {
          const first = place.place === 1;
          const stepNet = netChips(contest, place, finals);
          return (
            <li key={place.userId} className="flex w-24 flex-col items-center sm:w-32">
              <PlayerAvatar userId={place.userId} size={first ? 48 : 36} title={place.name} />
              <p className="mt-1 w-full truncate text-center text-sm font-bold">{place.name}</p>
              {stepNet != null ? (
                <p className={`text-xs font-bold ${stepNet > 0 ? 'text-positive' : 'text-on-chrome/80'}`}>
                  {stepNet > 0 ? '+' : stepNet < 0 ? '−' : ''}
                  {formatMoneyLabel(Math.abs(stepNet))}
                </p>
              ) : null}
              <div
                className={`mt-2 flex w-full items-center justify-center rounded-t-xl font-display text-2xl font-bold ${first ? 'h-24 bg-brass text-[rgb(var(--accent-ink))]' : 'h-16 bg-panel text-primary'}`}
              >
                {place.place}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function winnerBlurb(
  contest: ContestView,
  winner: ContestPlacement,
  eliminations: Elimination[],
  hands: ContestHandSummary[],
): string {
  const parts: string[] = [];
  if ((winner.prizeChips ?? 0) > 0) {
    parts.push(`Won the ${formatMoneyLabel(winner.prizeChips)} chip pot`);
  } else if (contest.mode === 'rounds') {
    parts.push('Highest stack when the session ended');
  }
  const knockouts = eliminations.filter((row) => row.byName === winner.name);
  if (knockouts.length === 1) {
    const bust = knockouts[0]!;
    const category = handCategory(hands, bust.handNumber);
    parts.push(`Knocked out ${bust.name} on hand #${bust.handNumber}${category ? ` (${category})` : ''}`);
  } else if (knockouts.length > 1) {
    const last = knockouts[knockouts.length - 1]!;
    parts.push(`${knockouts.length} knockouts · last was ${last.name} on hand #${last.handNumber}`);
  }
  return parts.join(' · ');
}

function handCategory(hands: ContestHandSummary[], handNumber: number): string | null {
  const hand = hands.find((row) => row.handNumber === handNumber);
  return hand?.winners.find((winner) => winner.handName)?.handName ?? null;
}

function KpiStrip({ contest }: { contest: ContestView }) {
  const duration = contestDuration(contest.startedAt, contest.completedAt);
  const started = formatWhen(contest.startedAt);
  const ended = formatWhen(contest.completedAt);
  const blinds = `${contest.smallBlind}/${contest.bigBlind}`;
  const window = started && ended ? `${started} – ${ended}` : null;
  return (
    <section className={`${PANEL} grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6`}>
      <Kpi label="Total pot" value={formatMoneyLabel(contest.prizePool)} note={contest.entryFee > 0 ? 'Rake-free' : 'No chip entry'} />
      <Kpi label="Hands" value={String(contest.handsPlayed)} note={contest.handsPlayed > 0 ? `Last #${contest.handsPlayed}` : 'None played'} />
      <Kpi label="Duration" value={duration ?? '—'} note={window} />
      <Kpi label="Buy-in" value={contest.entryFee > 0 ? formatMoneyLabel(contest.entryFee) : 'Free'} note="Play chips" />
      <Kpi label="Starting stack" value={formatMoneyLabel(contest.startingStack)} note="Equal stacks" />
      <Kpi label="Blinds" value={blinds} note="Fixed" />
    </section>
  );
}

function Kpi({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-display text-xl font-bold text-primary">{value}</p>
      {note ? <p className="text-xs text-muted">{note}</p> : null}
    </div>
  );
}

function StandingsTable({
  contest,
  places,
  series,
  eliminations,
  userId,
}: {
  contest: ContestView;
  places: ContestPlacement[];
  series: HandStacks[];
  eliminations: Elimination[];
  userId: string | null;
}) {
  const finals = lastStacks(series);
  const busts = new Map(eliminations.map((row) => [row.userId, row]));
  const rated = places.some((place) => place.ratingBefore != null && place.ratingAfter != null);
  return (
    <section className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-primary">Final standings</h2>
        <p className="text-xs text-muted">
          Net chips · prize · Whuffies earned{rated ? ' · rating change' : ''}
        </p>
      </div>
      {places.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No final places were recorded.</p>
      ) : (
        <div className="mt-3 overflow-x-auto overflow-y-hidden">
          <Table framed={false} className="min-w-[36rem]" minWidth={rated ? '40rem' : undefined}>
            <thead className="text-[11px] font-bold uppercase tracking-wide text-muted">
              <tr>
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Player</th>
                <th className="py-2 pr-3">
                  <span className="inline-flex items-center gap-1">
                    <ChipsImage className="!h-3.5" />
                    Net chips
                  </span>
                </th>
                <th className="py-2 pr-3">Prize</th>
                <th className="py-2 pr-3">
                  <span className="inline-flex items-center gap-1">
                    <CurrencyIcon size={13} />
                    Whuffies
                  </span>
                </th>
                {rated ? <th className="py-2 pr-3">Rating</th> : null}
                <th className="py-2">Knocked out</th>
              </tr>
            </thead>
            <tbody>
              {places.map((place) => {
                const net = netChips(contest, place, finals);
                const whuffies = whuffiesFor(contest, place);
                const bust = busts.get(place.userId);
                const mine = place.userId === userId;
                return (
                  <tr key={place.userId} className={`border-t border-line ${mine ? 'bg-page' : ''}`}>
                    <td className="py-3 pr-3">
                      <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold ${place.place === 1 ? 'bg-chrome text-on-chrome [--on-chrome:255_255_255]' : 'border border-line bg-page text-primary'}`}>
                        {place.place}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <PlayerAvatar userId={place.userId} size={28} title={place.name} />
                        <span className="min-w-0 truncate font-semibold text-primary">
                          {place.name}
                          {place.userId === contest.hostUserId ? <span className="ml-2 text-xs font-bold text-muted">Host</span> : null}
                          {mine ? <span className="ml-2 text-xs font-bold text-brass">You</span> : null}
                        </span>
                      </span>
                    </td>
                    <td className="py-3 pr-3"><ChipDelta amount={net} /></td>
                    <td className="py-3 pr-3">
                      {(place.prizeChips ?? 0) > 0 ? (
                        <MoneyAmount amount={place.prizeChips} showChips chipsClassName="!h-4 !w-auto sm:!h-4" className="text-sm font-bold text-primary" />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      {whuffies > 0 ? (
                        <MoneyAmount amount={whuffies} prefix="+" showWhuffies className="text-sm font-bold text-brass" />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    {rated ? (
                      <td className="py-3 pr-3">
                        {place.ratingBefore != null && place.ratingAfter != null ? (
                          <span className="inline-flex flex-col whitespace-nowrap">
                            <RatingDelta before={place.ratingBefore} after={place.ratingAfter} />
                            <span className="text-xs tabular-nums text-muted">
                              {place.ratingAfter.toLocaleString('en-US')}
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    ) : null}
                    <td className="py-3 text-muted">
                      {bust ? `${bust.byName ? `by ${bust.byName} · ` : ''}hand #${bust.handNumber}` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </div>
      )}
    </section>
  );
}

function EliminationList({
  contest,
  eliminations,
  hands,
  onHand,
}: {
  contest: ContestView;
  eliminations: Elimination[];
  hands: ContestHandSummary[];
  onHand: (handNumber: number) => void;
}) {
  if (eliminations.length === 0) return null;
  const places = new Map(contest.placements.map((place) => [place.userId, place.place]));
  const span = Math.max(contest.handsPlayed, ...eliminations.map((row) => row.handNumber), 1);
  return (
    <section className={PANEL}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-primary">Elimination order</h2>
        <p className="text-xs text-muted">
          {eliminations.length} knockout{eliminations.length === 1 ? '' : 's'} over {contest.handsPlayed} hands
        </p>
      </div>
      <div className="relative mt-4 h-8">
        <div className="absolute left-0 right-0 top-1/2 h-px bg-line" />
        {eliminations.map((bust) => (
          <span
            key={bust.userId}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${(bust.handNumber / span) * 100}%` }}
            title={`${bust.name} · hand #${bust.handNumber}`}
          >
            <span className="block h-2.5 w-2.5 rounded-full bg-danger" />
            <span className="mt-1 block text-[10px] font-bold text-muted">#{bust.handNumber}</span>
          </span>
        ))}
      </div>
      <ol className="mt-6 flex flex-col gap-2">
        {eliminations.map((bust) => {
          const place = places.get(bust.userId);
          const category = handCategory(hands, bust.handNumber);
          return (
            <li key={bust.userId} className="flex items-center gap-3 rounded-xl bg-page px-3 py-2">
              <span className="w-12 shrink-0 text-xs font-bold text-muted">#{bust.handNumber}</span>
              <PlayerAvatar userId={bust.userId} size={28} title={bust.name} />
              <span className="min-w-0 flex-1 text-sm text-primary">
                <span className="font-semibold">{bust.name}</span>
                {place ? ` out in ${ordinal(place)}` : ' out'}
                {bust.byName ? ` · knocked out by ${bust.byName}` : ''}
                {category ? <span className="block text-xs text-muted">{category}</span> : null}
              </span>
              <Button variant="textBrass" type="button" className="shrink-0" onClick={() => onHand(bust.handNumber)}>
                See hand
              </Button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function PrizeNote({ contest }: { contest: ContestView }) {
  return (
    <section className={PANEL}>
      <h2 className="font-display text-lg font-bold text-primary">Prizes</h2>
      <p className="mt-1 text-sm text-muted">
        Chips split 50% / 25% / 12.5% / remainder across 4th–10th. Whuffies 500 / 300 / 200 / 100 / 25.
      </p>
      <Table framed={false} className="mt-3">
        <thead className="text-left text-[11px] font-bold uppercase tracking-wide text-muted">
          <tr>
            <th className="py-2">Place</th>
            <th>
              <span className="inline-flex items-center gap-1">
                <ChipsImage className="!h-3.5" />
                Chips
              </span>
            </th>
            <th>
              <span className="inline-flex items-center gap-1">
                <CurrencyIcon size={13} />
                Whuffies
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {(contest.payouts ?? []).map((row) => (
            <tr key={`${row.placeFrom}-${row.placeTo}`} className="border-t border-line">
              <td className="py-2 font-bold text-primary">
                {row.placeFrom === row.placeTo
                  ? `${row.placeFrom}`
                  : `${row.placeFrom}–${row.placeTo}`}
              </td>
              <td className="text-primary">{row.chipsEach > 0 ? formatMoneyLabel(row.chipsEach) : '—'}</td>
              <td className="text-brass">{row.whuffiesEach}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
  );
}

function biggestPot(hands: ContestHandSummary[]): { handNumber: number; amount: number; name: string | null; handName: string | null } | null {
  let best: { handNumber: number; amount: number; name: string | null; handName: string | null } | null = null;
  for (const hand of hands) {
    const amount = hand.winners.reduce((sum, winner) => sum + winner.amount, 0);
    if (amount <= 0) continue;
    if (!best || amount > best.amount) {
      const named = hand.winners.find((winner) => winner.amount > 0);
      best = {
        handNumber: hand.handNumber,
        amount,
        name: named?.name ?? null,
        handName: named?.handName ?? null,
      };
    }
  }
  return best;
}

function HandsTab({
  contest,
  hands,
  userId,
  query,
  page,
  onQuery,
  onPage,
}: {
  contest: ContestView;
  hands: ContestHandSummary[];
  userId: string | null;
  query: string;
  page: number;
  onQuery: (value: string) => void;
  onPage: (page: number) => void;
}) {
  const ordered = useMemo(() => [...hands].sort((a, b) => b.handNumber - a.handNumber), [hands]);
  const filtered = useMemo(() => {
    const needle = query.trim();
    if (!needle) return ordered;
    return ordered.filter((hand) => String(hand.handNumber).includes(needle));
  }, [ordered, query]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const start = safePage * PAGE_SIZE;
  const slice = filtered.slice(start, start + PAGE_SIZE);

  if (hands.length === 0) {
    const nonePlayed = contest.handsPlayed === 0;
    return (
      <section className={`${PANEL} py-10 text-center`}>
        <h2 className="font-display text-xl font-bold text-primary">
          {nonePlayed ? 'No hands were played' : 'Hand list is empty'}
        </h2>
        <p className="mt-2 text-sm text-muted">
          {nonePlayed
            ? 'This contest has no hand history.'
            : `${contest.handsPlayed} hands finished. The hand list was not returned.`}
        </p>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex h-10 max-w-xs items-center gap-2 rounded-xl border border-line bg-panel px-3 text-sm text-muted">
        <span className="sr-only">Hand number</span>
        <TextField
          variant="unstyled"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          inputMode="numeric"
          placeholder="Hand #"
          className="w-full bg-transparent text-sm text-primary outline-none placeholder:text-muted"
        />
      </label>
      {slice.length === 0 ? (
        <p className={`${PANEL} text-sm text-muted`}>No hand with that number.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {slice.map((hand) => (
            <SharedHandRow
              key={hand.id}
              hand={parseContestHand(hand, contest.id, userId)}
              handNumber={hand.handNumber}
              chipsWon={hand.winners.reduce((sum, winner) => sum + winner.amount, 0)}
            />
          ))}
        </ol>
      )}
      {filtered.length > PAGE_SIZE ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-muted">
            Showing {start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} of {filtered.length}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" disabled={safePage === 0} onClick={() => onPage(safePage - 1)}>
              Prev
            </Button>
            <Button type="button" variant="ghost" disabled={safePage >= pages - 1} onClick={() => onPage(safePage + 1)}>
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ChipGraph({
  contest,
  series,
  eliminations,
  hands,
  userId,
  onHand,
  detailed = false,
}: {
  contest: ContestView;
  series: HandStacks[];
  eliminations: Elimination[];
  hands: ContestHandSummary[];
  userId: string | null;
  onHand: (handNumber: number) => void;
  detailed?: boolean;
}) {
  const [scrub, setScrub] = useState<number | null>(null);
  const [filter, setFilter] = useState<GraphFilter>('all');
  const index = Math.min(scrub ?? series.length - 1, series.length - 1);
  const row = series[index]!;
  const names = useMemo(() => {
    const found = new Map<string, string>();
    for (const point of series) {
      for (const player of point.players) found.set(player.userId, player.name);
    }
    return [...found.entries()];
  }, [series]);
  const topIds = useMemo(() => {
    const finals = lastStacks(series);
    return [...finals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);
  }, [series]);
  const visible = names.filter(([id]) => {
    if (filter === 'me') return id === userId;
    if (filter === 'top') return topIds.includes(id);
    return true;
  });
  const shown = visible.length > 0 ? visible : names;
  const width = 640;
  const height = 220;
  const padL = 36;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const maxStack = Math.max(1, ...series.flatMap((point) => point.players.map((player) => player.stack)));
  const xAt = (step: number) => (series.length === 1 ? (padL + width - padR) / 2 : padL + (step / (series.length - 1)) * (width - padL - padR));
  const yAt = (stack: number) => padT + (1 - stack / maxStack) * (height - padT - padB);

  return (
    <section className={PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-primary">Chip count over hands</h2>
        <div className="flex gap-1 rounded-xl bg-page p-1" role="group" aria-label="Players on the graph">
          <FilterButton active={filter === 'all'} onClick={() => setFilter('all')}>All players</FilterButton>
          {userId && names.some(([id]) => id === userId) ? (
            <FilterButton active={filter === 'me'} onClick={() => setFilter('me')}>Only me</FilterButton>
          ) : null}
          {names.length > 3 ? (
            <FilterButton active={filter === 'top'} onClick={() => setFilter('top')}>Top 3</FilterButton>
          ) : null}
        </div>
      </div>
      <div className={`mt-3 grid gap-4 ${detailed ? 'lg:grid-cols-[minmax(0,1fr)_16rem]' : ''}`}>
        <div>
          <svg viewBox={`0 0 ${width} ${height}`} className="h-56 w-full" role="img" aria-label="Chip counts by hand">
            {[0, 0.5, 1].map((tick) => {
              const y = yAt(maxStack * tick);
              return (
                <g key={tick}>
                  <line x1={padL} x2={width - padR} y1={y} y2={y} className="text-line" stroke="currentColor" strokeWidth="1" />
                  <text x={0} y={y + 4} className="fill-current text-[10px] text-muted">
                    {formatMoneyAmount(maxStack * tick)}
                  </text>
                </g>
              );
            })}
            {shown.map(([userIdKey], colorIndex) => {
              const points = series
                .map((point, step) => {
                  const stack = point.players.find((player) => player.userId === userIdKey)?.stack;
                  if (stack == null) return null;
                  return `${xAt(step)},${yAt(stack)}`;
                });
              const segments: string[][] = [];
              let current: string[] = [];
              for (const point of points) {
                if (point == null) {
                  if (current.length > 1) segments.push(current);
                  current = [];
                } else {
                  current.push(point);
                }
              }
              if (current.length > 1) segments.push(current);
              return segments.map((segment, segmentIndex) => (
                <polyline
                  key={`${userIdKey}-${segmentIndex}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  points={segment.join(' ')}
                  className={STROKES[colorIndex % STROKES.length]}
                />
              ));
            })}
            {eliminations.map((bust) => {
              const step = series.findIndex((point) => point.handNumber === bust.handNumber);
              if (step < 0) return null;
              if (!shown.some(([id]) => id === bust.userId)) return null;
              return <circle key={bust.userId} cx={xAt(step)} cy={yAt(0)} r="4" className="text-danger" fill="currentColor" />;
            })}
            <line x1={xAt(index)} x2={xAt(index)} y1={padT} y2={height - padB} className="text-sidebar" stroke="currentColor" strokeWidth="1.5" />
            <text x={padL} y={height - 6} className="fill-current text-[10px] text-muted">#{series[0]?.handNumber}</text>
            <text x={width - padR} y={height - 6} textAnchor="end" className="fill-current text-[10px] text-muted">#{series[series.length - 1]?.handNumber}</text>
          </svg>
          <label className="mt-2 block text-sm text-muted">
            <span className="flex items-center justify-between gap-3">
              <span>Hand #{row.handNumber}</span>
              <span>{formatWhen(hands.find((hand) => hand.handNumber === row.handNumber)?.startedAt ?? null) ?? ''}</span>
            </span>
            <RangeField
              min={0}
              max={series.length - 1}
              value={index}
              onChange={(event) => setScrub(Number(event.target.value))}
              className="mt-1 w-full accent-sidebar"
              aria-valuetext={`Hand ${row.handNumber}`}
            />
          </label>
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            {shown.map(([id, name], colorIndex) => (
              <span key={id} className={`font-semibold ${STROKES[colorIndex % STROKES.length]}`}>{name}</span>
            ))}
          </p>
          <p className="mt-1 text-xs text-muted">Red dots mark knockouts. Drag the scrubber to read stacks at a hand.</p>
        </div>
        {detailed ? (
          <div className="rounded-xl border border-line bg-page p-3">
            <p className="text-sm font-bold text-primary">Stacks at hand #{row.handNumber}</p>
            <ul className="mt-2 flex flex-col gap-2">
              {shown
                .map(([id, name]) => {
                  const stack = stackAt(series, id, index);
                  const bust = eliminations.find((item) => item.userId === id);
                  const out = bust != null && bust.handNumber <= row.handNumber;
                  return { id, name, stack, out, bust };
                })
                .sort((a, b) => (b.stack ?? -1) - (a.stack ?? -1))
                .map((player) => (
                  <li key={player.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <PlayerAvatar userId={player.id} size={24} title={player.name} />
                      <span className="truncate text-primary">{player.name}</span>
                    </span>
                    <span className="shrink-0 font-semibold text-primary">
                      {player.out ? `Out #${player.bust?.handNumber}` : player.stack == null ? '—' : formatMoneyLabel(player.stack)}
                    </span>
                  </li>
                ))}
            </ul>
            <Button variant="textBrass" type="button" className="mt-3" onClick={() => onHand(row.handNumber)}>
              See hand #{row.handNumber}
            </Button>
          </div>
        ) : null}
      </div>
      <p className="sr-only">{contest.name} chip graph</p>
    </section>
  );
}

function stackAt(series: HandStacks[], userId: string, index: number): number | null {
  for (let step = index; step >= 0; step -= 1) {
    const stack = series[step]?.players.find((player) => player.userId === userId)?.stack;
    if (stack != null) return stack;
  }
  return null;
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <Button
      variant={active ? 'segmentSelected' : 'segment'}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="px-2.5 text-xs"
    >
      {children}
    </Button>
  );
}

function Facts({ contest, userId }: { contest: ContestView; userId: string | null }) {
  const host = contest.entrants.find((row) => row.userId === contest.hostUserId)?.name ?? 'Host';
  const blinds = `${contest.smallBlind}/${contest.bigBlind}`;
  return (
    <aside className="flex flex-col gap-4">
      <section className={PANEL}>
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Host</p>
        <div className="mt-2 flex items-center gap-2">
          <PlayerAvatar userId={contest.hostUserId} size={36} title={host} />
          <p className="font-semibold text-primary">
            {host}
            {contest.hostUserId === userId ? ' (you)' : ''}
          </p>
        </div>
      </section>
      <Settings contest={contest} blinds={blinds} />
      <Rules contest={contest} />
    </aside>
  );
}

function Settings({ contest, blinds }: { contest: ContestView; blinds: string }) {
  const rows: [string, string][] = [
    ['Format', contest.mode === 'chips' ? 'Knockout' : `${contestModeLabel(contest.mode)} · ${contest.handLimit ?? 20} hands`],
    ['Players', `${contest.entrants.length} / ${contest.fieldSize}`],
    ['Buy-in', contest.entryFee > 0 ? `${formatMoneyLabel(contest.entryFee)} chips` : 'Free'],
    ['Starting stack', formatMoneyLabel(contest.startingStack)],
    ['Blinds', `${blinds} · fixed`],
    ['Action timer', `${Math.round(contest.turnTimeMs / 1000)}s`],
    ['Prizes', 'Chips 50/25/12.5/remainder · Whuffies 500/300/200/100/25'],
    ['Code', contest.inviteCode],
  ];
  return (
    <section className={PANEL}>
      <h2 className="font-display text-lg font-bold text-primary">Contest settings</h2>
      <dl className="mt-3">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 border-t border-line py-2 text-sm first:border-t-0">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-semibold text-primary">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Rules({ contest }: { contest: ContestView }) {
  const lines = [
    contest.mode === 'chips'
      ? 'Last player standing wins the pot.'
      : `Play ${contest.handLimit ?? 20} hands. Highest stack when the session ends wins the pot.`,
    contest.mode === 'rounds' && contest.entryFee === 0
      ? 'Top-ups are allowed on this free rounds contest.'
      : 'Equal stacks, no top-ups.',
    'Whuffies follow the payout ladder. Cancelled contests pay nothing.',
    'Play chips only. No rake is taken from the pot.',
  ];
  return (
    <section className={PANEL}>
      <h2 className="font-display text-lg font-bold text-primary">Rules</h2>
      <ul className="mt-3 space-y-2 text-sm text-muted">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

function LiveBoard({ contest, userId }: { contest: ContestView; userId: string | null }) {
  const rows = (contest.assignments.length > 0
    ? contest.assignments
    : contest.entrants.map((entrant) => ({
        userId: entrant.userId,
        tableId: contest.tableId,
        matchId: null,
        eliminated: false,
        place: null as number | null,
      }))
  ).slice().sort((a, b) => {
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    return (a.place ?? 99) - (b.place ?? 99);
  });
  const stillIn = rows.filter((row) => !row.eliminated).length;
  const mine = rows.find((row) => row.userId === userId && row.tableId && !row.eliminated);
  const handLine = contest.mode === 'rounds' && contest.handLimit
    ? `Hand ${Math.min(contest.handsPlayed, contest.handLimit)} of ${contest.handLimit}`
    : contest.handsPlayed > 0
      ? `Hand ${contest.handsPlayed}`
      : 'No hands finished yet';

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="flex flex-col gap-4">
        <section className="rounded-2xl bg-chrome p-4 text-on-chrome [--on-chrome:255_255_255] sm:p-5">
          <p className="font-display text-xl font-bold">This contest is still running</p>
          <p className="mt-1 text-sm text-on-chrome/80">
            {handLine}. {stillIn} still in. Results appear here when it ends.
          </p>
          {contest.mode === 'rounds' && contest.handLimit ? (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-on-chrome/20">
              <div
                className="h-full rounded-full bg-brass"
                style={{ width: `${Math.min(100, (contest.handsPlayed / contest.handLimit) * 100)}%` }}
              />
            </div>
          ) : null}
          {mine?.tableId ? (
            <Button
              href={`/table/${mine.tableId}?contest=${contest.id}`}
              variant="primary"
              className="mt-4"
              onClick={() => {
                clearStayOnContest(contest.id);
                enterMobileFullscreen();
              }}
            >
              Go to your table
            </Button>
          ) : null}
        </section>
        <section className={PANEL}>
          <h2 className="font-display text-lg font-bold text-primary">Still in</h2>
          <p className="mt-1 text-sm text-muted">Players still seated in this contest.</p>
          <ul className="mt-3">
            {rows.map((row) => {
              const name = contest.entrants.find((entrant) => entrant.userId === row.userId)?.name ?? 'Player';
              return (
                <li key={row.userId} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <PlayerAvatar userId={row.userId} size={32} title={name} />
                  <span className="min-w-0 flex-1 truncate font-semibold text-primary">
                    {name}
                    {row.userId === userId ? <span className="ml-2 text-xs font-bold text-brass">You</span> : null}
                  </span>
                  <span className={row.eliminated ? 'text-sm text-danger' : 'text-sm font-semibold text-positive'}>
                    {row.eliminated ? `Out${row.place ? ` · ${ordinal(row.place)}` : ''}` : 'Still in'}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      <Facts contest={contest} userId={userId} />
    </div>
  );
}

function Cancelled({ contest }: { contest: ContestView }) {
  const blinds = `${contest.smallBlind}/${contest.bigBlind}`;
  return (
    <div className="flex flex-col gap-4">
      <StatusLine contest={contest} />
      <section className={`${PANEL} py-10 text-center`}>
        <h2 className="font-display text-xl font-bold text-primary">Contest cancelled</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted">
          {contest.startedAt == null
            ? 'This contest did not start.'
            : 'This contest was cancelled after it had started.'}
          {contest.entryFee > 0 ? ' Paid entries were refunded.' : ''}
          {' '}No prizes were paid.
        </p>
        <Button href="/contests" variant="ghost" className="mt-4">
          Back to contests
        </Button>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Settings contest={contest} blinds={blinds} />
        <Rules contest={contest} />
      </div>
    </div>
  );
}
