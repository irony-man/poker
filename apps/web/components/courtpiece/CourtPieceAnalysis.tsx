'use client';
import { Button } from '@/components/ui';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type {
  CourtpieceMatchListItem,
  CourtpieceMatchRecord,
  CourtpieceSuit,
  CourtpieceTrickRecord,
} from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { fetchCourtpieceHistory, fetchCourtpieceMatch } from '@/lib/api/courtpiece';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import {
  MATCH_LENGTH_SHORT,
  SUIT_SYMBOL,
  TEAM_NAME,
  isRedSuit,
  rankLabel,
  seatPosition,
  variantLabel,
  type CpTeam,
  type SeatPosition,
} from '@/lib/courtpieceUi';
import { canNativeShare, shareOrCopy } from '@/lib/share';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';
import { CpCard } from './CpCard';
import s from './courtpiece.module.css';

type Player = CourtpieceMatchListItem['players'][number];
type Filter = 'all' | 'won' | 'courts';

function shortLength(ml: CourtpieceMatchListItem['matchLength']): string {
  if (!ml) return 'Classic';
  if (ml === 'first_to_court') return 'First court';
  return MATCH_LENGTH_SHORT[ml].replace('Best of ', 'Bo');
}

export function whenText(at: number, now = Date.now()): { day: string; time: string } {
  const d = new Date(at);
  const today = new Date(now);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(today) - startOf(d)) / 86_400_000);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (diffDays === 0) return { day: 'Today', time };
  if (diffDays === 1) return { day: 'Yesterday', time };
  return { day: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), time };
}

function cardText(code: string): string {
  return `${rankLabel(code[0]!.toUpperCase())}${SUIT_SYMBOL[code[1]!.toLowerCase() as CourtpieceSuit]}`;
}

function playerName(p: Player | undefined, youSeat: number | null): string {
  if (!p) return '—';
  if (p.seat === youSeat) return 'you';
  return p.name ?? (p.isBot ? 'Bot' : `Seat ${p.seat + 1}`);
}

function Avatars({ players, team }: { players: Player[]; team: CpTeam }) {
  return (
    <span className={s.avatarStack}>
      {players.map((p) => (
        <span key={p.seat} className={team === 0 ? s.stackGold : s.stackTeal} title={p.name ?? undefined}>
          <PlayerAvatar avatarId={0} avatarUrl={null} userId={p.userId} size={26} />
        </span>
      ))}
    </span>
  );
}

function AnalysisSwitch() {
  return (
    <nav className={cn(s.seg, s.gameSwitch)} aria-label="Analysis">
      <Link href="/analysis" className={s.segItem}>
        Hold&apos;em tables
      </Link>
      <span className={s.segItem} aria-current="page">
        Court Piece
      </span>
    </nav>
  );
}

function SignedOut({ next }: { next: string }) {
  return (
    <section className={s.card} style={{ textAlign: 'center' }}>
      <h2 className={s.cardTitle}>Sign in to see your Court Piece matches</h2>
      <p className={s.cardSub} style={{ margin: '6px 0 14px' }}>
        Every finished match is saved so you can replay any deal trick by trick.
      </p>
      <a className={s.btnPrimary} href={authHref('sign-in', next)}>
        Sign in
      </a>
    </section>
  );
}

/* ———————————————— 29a · match list ———————————————— */

export function CourtPieceMatches() {
  const { authReady, signedIn, sessionToken } = useLobbySession();
  const [matches, setMatches] = useState<CourtpieceMatchListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    if (!signedIn || !sessionToken) return;
    let cancelled = false;
    fetchCourtpieceHistory(sessionToken, 100)
      .then((res) => {
        if (!cancelled) setMatches(res.matches);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load matches');
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, sessionToken]);

  const summary = useMemo(() => {
    const list = matches ?? [];
    let dealsWon = 0;
    let dealsTotal = 0;
    let courts = 0;
    let courtsMonth = 0;
    let calls = 0;
    let callsWon = 0;
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    for (const m of list) {
      if (m.youSeat == null) continue;
      const team = (m.youSeat % 2) as CpTeam;
      dealsWon += m.teamHands[team];
      dealsTotal += m.teamHands[0] + m.teamHands[1];
      courts += m.courts[team];
      if (m.finishedAt >= monthStart) courtsMonth += m.courts[team];
      const me = m.players.find((p) => p.seat === m.youSeat);
      calls += me?.stats.trumpCalls ?? 0;
      callsWon += me?.stats.trumpCallsWon ?? 0;
    }
    return { dealsWon, dealsTotal, courts, courtsMonth, calls, callsWon };
  }, [matches]);

  const shown = (matches ?? []).filter((m) => {
    if (m.youSeat == null) return filter === 'all';
    const team = (m.youSeat % 2) as CpTeam;
    if (filter === 'won') return m.winnerTeam === team;
    if (filter === 'courts') return m.courts[0] + m.courts[1] > 0;
    return true;
  });

  const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a * 100) / b)}%` : '—');

  return (
    <div className={cn(s.root, s.hub)}>
      <header className={s.hubHead}>
        <div>
          <h1 className={s.hubTitle}>Hand analysis</h1>
          <p className={s.hubSub}>Every match is saved. Replay any deal trick by trick.</p>
        </div>
        <AnalysisSwitch />
      </header>
      {!authReady ? null : !signedIn ? (
        <SignedOut next="/analysis/court-piece" />
      ) : (
        <>
          <div className={s.anaStats}>
            <div className={s.card}>
              <span className={s.kicker}>Matches</span>
              <b className={s.anaBig}>{matches ? matches.length : '—'}</b>
              <span className={s.cardSub}>saved on this account</span>
            </div>
            <div className={s.card}>
              <span className={s.kicker}>Deals won</span>
              <b className={s.anaBig}>{pct(summary.dealsWon, summary.dealsTotal)}</b>
              <span className={s.cardSub}>
                {summary.dealsWon} of {summary.dealsTotal}
              </span>
            </div>
            <div className={s.card}>
              <span className={s.kicker}>Courts</span>
              <b className={s.anaBig}>{summary.courts}</b>
              <span className={s.cardSub}>{summary.courtsMonth} this month</span>
            </div>
            <div className={s.card}>
              <span className={s.kicker}>Trump calls won</span>
              <b className={s.anaBig}>{pct(summary.callsWon, summary.calls)}</b>
              <span className={s.cardSub}>
                {summary.callsWon} of {summary.calls}
              </span>
            </div>
          </div>
          <section className={s.card} aria-labelledby="cp-ana-title">
            <div className={s.cardHead} style={{ marginBottom: 6 }}>
              <h2 id="cp-ana-title" className={s.cardTitle}>
                Court Piece matches
              </h2>
              <div className={cn(s.seg, s.segSm)} role="radiogroup" aria-label="Filter matches">
                {(['all', 'won', 'courts'] as const).map((f) => (
                  <Button variant="unstyled" key={f} type="button" role="radio" aria-checked={filter === f} className={s.segItem} onClick={() => setFilter(f)}>
                    {f === 'all' ? 'All' : f === 'won' ? 'Won' : 'With courts'}
                  </Button>
                ))}
              </div>
            </div>
            {error ? (
              <p className={s.errorText} role="alert">
                {error}
              </p>
            ) : matches === null ? (
              <ul className={s.pubList} aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <li key={i} className={cn(s.pubRow, s.pubSkeleton)} />
                ))}
              </ul>
            ) : shown.length === 0 ? (
              <div className={s.pubEmpty}>
                <b>{matches.length === 0 ? 'No finished matches yet.' : 'No matches match this filter.'}</b>
                <span>
                  {matches.length === 0 ? (
                    <>
                      Finish a match at <Link href="/court-piece">Court Piece</Link> and it shows up here.
                    </>
                  ) : (
                    'Try All.'
                  )}
                </span>
              </div>
            ) : (
              <ul className={s.pubList}>
                {shown.map((m) => {
                  const you = m.youSeat;
                  const team = (you != null ? you % 2 : 0) as CpTeam;
                  const opp = (1 - team) as CpTeam;
                  const won = m.winnerTeam === team;
                  const partner = you != null ? m.players.find((p) => p.seat === (you + 2) % 4) : undefined;
                  const mine = m.players.filter((p) => p.team === team);
                  const them = m.players.filter((p) => p.team === opp);
                  const myCourts = m.courts[team];
                  const when = whenText(m.finishedAt);
                  const result =
                    m.matchLength === 'first_to_court' && myCourts > 0 && won
                      ? 'Won · court'
                      : `${won ? 'Won' : 'Lost'} ${m.teamHands[team]}–${m.teamHands[opp]}`;
                  return (
                    <li key={m.id} className={s.anaRow}>
                      <span className={s.anaWhen}>
                        <b>{when.day === 'Today' ? `Today, ${when.time}` : when.day}</b>
                        <span>
                          {variantLabel(m.rulesVariant)} · {shortLength(m.matchLength)}
                        </span>
                      </span>
                      <span className={s.anaWith}>
                        <Avatars players={mine} team={team} />
                        <span>
                          with{' '}
                          <b>
                            {partner?.isBot ? `Bot · ${partner.name ?? 'Bot'}` : (partner?.name ?? '—')}
                          </b>
                        </span>
                      </span>
                      <span className={s.anaVs}>
                        <span className={s.cardSub}>vs</span>
                        <Avatars players={them} team={opp} />
                      </span>
                      <span className={won ? s.resultWon : s.resultLost}>{result}</span>
                      <span className={s.anaCourts}>{myCourts > 0 ? `★ ${myCourts} court${myCourts === 1 ? '' : 's'}` : '—'}</span>
                      <Link href={`/analysis/court-piece/${encodeURIComponent(m.id)}`} className={cn(s.btnSecondary, s.btnSm)}>
                        ▷ Replay
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/* ———————————————— 29b · trick-by-trick replay ———————————————— */

type Note = { kind: 'good' | 'info' | 'bad'; title: string; body: string };

function coachNotes(match: CourtpieceMatchRecord, dealIdx: number, youSeat: number | null): Note[] {
  const deal = match.deals[dealIdx];
  if (!deal) return [];
  const names = (seat: number) => playerName(match.players.find((p) => p.seat === seat), youSeat);
  const notes: Note[] = [];
  const log = deal.trickLog;
  if (youSeat != null) {
    const youTeam = youSeat % 2;
    const cut = log.find((t) => t.winner === youSeat && t.cuts.includes(youSeat));
    if (cut) {
      const card = cut.plays.find((p) => p.seat === youSeat)?.card;
      notes.push({
        kind: 'good',
        title: `Trick ${cut.trick} · nice cut`,
        body: `You were out of ${SUIT_SYMBOL[cut.plays[0]!.card[1]!.toLowerCase() as CourtpieceSuit]} and trumped in${
          card ? ` with ${cardText(card)}` : ''
        } to win it.`,
      });
    }
    const leak = log.find(
      (t) => t.plays[0]?.seat === youSeat && t.winner % 2 !== youTeam && t.cuts.includes(t.winner),
    );
    if (leak) {
      const led = leak.plays[0]!.card;
      const cutCard = leak.plays.find((p) => p.seat === leak.winner)?.card;
      notes.push({
        kind: 'bad',
        title: `Trick ${leak.trick} · leak`,
        body: `Leading ${cardText(led)} let ${names(leak.winner)} cut${cutCard ? ` with ${cardText(cutCard)}` : ''}. Pull trumps first when an opponent is void.`,
      });
    }
  }
  if (match.rulesVariant === 'double_sir') {
    let best: CourtpieceTrickRecord | null = null;
    for (const t of log) if (t.collected > (best?.collected ?? 0)) best = t;
    if (best && best.collected >= 3) {
      const from = best.trick - best.collected + 1;
      notes.push({
        kind: 'info',
        title: 'Pile watch',
        body: `Tricks ${from}–${best.trick} piled up in the middle; ${names(best.winner)} won ${best.trick - 1} and ${best.trick} in a row and collected ${best.collected}.`,
      });
    }
  }
  if (notes.length === 0) {
    notes.push({ kind: 'info', title: 'Clean deal', body: 'No cuts against your leads and no big pile swings this deal.' });
  }
  return notes;
}

export function CourtPieceReplay({ matchId }: { matchId: string }) {
  const search = useSearchParams();
  const { authReady, signedIn, sessionToken } = useLobbySession();
  const [match, setMatch] = useState<CourtpieceMatchRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dealIdx, setDealIdx] = useState(() => Math.max(0, Number(search.get('deal') ?? 1) - 1));
  const [trickIdx, setTrickIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!signedIn || !sessionToken) return;
    let cancelled = false;
    fetchCourtpieceMatch(sessionToken, matchId)
      .then((res) => {
        if (cancelled) return;
        setMatch(res.match);
        setDealIdx((i) => Math.min(i, Math.max(0, res.match.deals.length - 1)));
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Match not found');
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, sessionToken, matchId]);

  const userId = useSession((st) => st.userId);
  const youSeat = match?.players.find((p) => p.userId && p.userId === userId)?.seat ?? null;

  const deal = match?.deals[dealIdx];
  const tricks = deal?.trickLog ?? [];
  const trick = tricks[Math.min(trickIdx, Math.max(0, tricks.length - 1))];

  useEffect(() => {
    setTrickIdx(0);
    setPlaying(false);
  }, [dealIdx]);

  useEffect(() => {
    if (!playing) return;
    if (trickIdx >= tricks.length - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setTrickIdx((i) => i + 1), 1600);
    return () => window.clearTimeout(id);
  }, [playing, trickIdx, tricks.length]);

  const notes = useMemo(() => (match ? coachNotes(match, dealIdx, youSeat) : []), [match, dealIdx, youSeat]);

  const share = async () => {
    const result = await shareOrCopy({
      url: window.location.href,
      title: 'POKR Court Piece',
      text: 'Court Piece match on POKR',
    });
    if (result !== 'copied') return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  if (!authReady) return null;
  if (!signedIn) {
    return (
      <div className={cn(s.root, s.hub)}>
        <SignedOut next={`/analysis/court-piece/${encodeURIComponent(matchId)}`} />
      </div>
    );
  }
  if (error) {
    return (
      <div className={cn(s.root, s.hub)}>
        <section className={s.card}>
          <h2 className={s.cardTitle}>We couldn&apos;t open this match</h2>
          <p className={s.cardSub}>{error}</p>
          <Link href="/analysis/court-piece" className={s.textLink}>
            ← All Court Piece matches
          </Link>
        </section>
      </div>
    );
  }
  if (!match || !deal) {
    return (
      <div className={cn(s.root, s.hub)} aria-busy="true">
        <p className={s.hubSub}>{match ? 'This match has no saved deals.' : 'Loading match…'}</p>
      </div>
    );
  }

  const when = whenText(match.finishedAt);
  const callerTxt =
    deal.callerSeat != null ? `called by ${playerName(match.players.find((p) => p.seat === deal.callerSeat), youSeat)}` : '';
  const winnerTxt = trick ? playerName(match.players.find((p) => p.seat === trick.winner), youSeat) : '';
  const viewer = youSeat ?? 0;
  const posCls: Record<SeatPosition, string> = {
    bottom: s.rpBottom,
    top: s.rpTop,
    left: s.rpLeft,
    right: s.rpRight,
  };
  const lastPlayed = tricks.length;

  return (
    <div className={cn(s.root, s.hub)}>
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href="/analysis">Analysis</Link> › <Link href="/analysis/court-piece">Court Piece</Link> ›{' '}
        <span>{when.day === 'Today' || when.day === 'Yesterday' ? `${when.day}, ${when.time}` : `${when.day}, ${when.time}`}</span>
      </nav>
      <header className={s.hubHead}>
        <div>
          <h1 className={s.hubTitle}>
            Deal {deal.handNumber} · Gold {deal.tricks[0]}–{deal.tricks[1]} Teal
          </h1>
          <p className={s.hubSub}>
            {variantLabel(match.rulesVariant)}
            {deal.trump ? ` · trump ${SUIT_SYMBOL[deal.trump]} ${callerTxt}` : ''} · {when.day}, {when.time}
            {deal.court ? ' · ★ Court' : ''}
          </p>
        </div>
        <Button variant="unstyled" type="button" className={s.btnSecondary} onClick={() => void share()}>
          {copied ? 'Link copied' : canNativeShare() ? 'Share' : 'Copy link'}
        </Button>
      </header>

      <div className={cn(s.seg, s.segScroll)} role="tablist" aria-label="Deals" style={{ marginBottom: 18 }}>
        {match.deals.map((d, i) => (
          <Button variant="unstyled" key={d.handNumber} type="button" role="tab" aria-selected={i === dealIdx} aria-pressed={i === dealIdx} className={s.segItem} onClick={() => setDealIdx(i)}>
            Deal {d.handNumber}
            {d.court ? ' ★' : ''}
          </Button>
        ))}
      </div>

      <div className={s.rpGrid}>
        <section className={s.card}>
          <div className={s.cardHead}>
            <b>
              {trick ? `Trick ${trick.trick} of 13 · won by ${winnerTxt}` : 'No tricks recorded'}
            </b>
            {deal.trump ? (
              <span className={s.pill}>
                <span style={{ color: isRedSuit(deal.trump) ? 'var(--cp-card-red)' : undefined }}>{SUIT_SYMBOL[deal.trump]}</span> Trump
              </span>
            ) : null}
          </div>
          <div className={s.rpFelt}>
            {trick
              ? trick.plays.map((p, i) => {
                  const pos = seatPosition(p.seat, viewer);
                  const name = playerName(match.players.find((x) => x.seat === p.seat), youSeat);
                  const cut = trick.cuts.includes(p.seat);
                  const win = p.seat === trick.winner;
                  return (
                    <span key={p.seat} className={cn(s.rpPlay, posCls[pos])}>
                      <span className={cn(s.rpCard, win && s.rpCardWin)}>
                        <CpCard code={p.card} size="sm" />
                      </span>
                      <span className={s.rpLabel}>
                        {name} · {cardText(p.card)}
                        {i === 0 ? ' (led)' : ''}
                        {cut ? ' cut' : ''}
                        {win ? ' ✓' : ''}
                      </span>
                    </span>
                  );
                })
              : null}
          </div>
          <div className={s.rpControls}>
            <Button variant="unstyled" type="button" className={s.iconBtnLight} aria-label="First trick" onClick={() => setTrickIdx(0)}>
              ⏮
            </Button>
            <Button variant="unstyled" type="button" className={s.iconBtnLight} aria-label="Previous trick" onClick={() => setTrickIdx((i) => Math.max(0, i - 1))}>
              ‹
            </Button>
            <Button variant="unstyled" type="button" className={s.btnPrimary} onClick={() => setPlaying((p) => !p)} disabled={tricks.length < 2}>
              {playing ? '❚❚ Pause' : '▷ Play'}
            </Button>
            <Button variant="unstyled" type="button" className={s.iconBtnLight} aria-label="Next trick" onClick={() => setTrickIdx((i) => Math.min(tricks.length - 1, i + 1))}>
              ›
            </Button>
            <Button variant="unstyled" type="button" className={s.iconBtnLight} aria-label="Last trick" onClick={() => setTrickIdx(Math.max(0, tricks.length - 1))}>
              ⏭
            </Button>
          </div>
        </section>
        <section className={s.card}>
          <b style={{ display: 'block', marginBottom: 10 }}>Coach notes</b>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {notes.map((n) => (
              <div key={n.title} className={n.kind === 'good' ? s.noteGood : n.kind === 'bad' ? s.noteBad : s.noteInfo}>
                <b>{n.title}</b>
                <span>{n.body}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className={s.card} style={{ marginTop: 18 }}>
        <div className={s.cardHead}>
          <b>Trick by trick</b>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className={s.teamGold}>
              <span className={s.dotGold} /> Team Gold
            </span>
            <span className={s.teamTeal}>
              <span className={s.dotTeal} /> Team Teal
            </span>
            {match.rulesVariant === 'double_sir' ? <span className={s.cardSub}>+n = tricks collected from the pile</span> : null}
          </span>
        </div>
        <div className={s.rpStrip}>
          {Array.from({ length: 13 }, (_, i) => {
            const t = tricks[i];
            if (!t || i >= lastPlayed) {
              return (
                <span key={i} className={s.rpStep}>
                  <span className={s.rpBoxEmpty}>{i + 1}</span>
                  <span className={s.rpSub}>—</span>
                </span>
              );
            }
            const team = (t.winner % 2) as CpTeam;
            return (
              <span key={i} className={s.rpStep}>
                <Button variant="unstyled"
                  type="button"
                  className={cn(team === 0 ? s.rpBoxGold : s.rpBoxTeal, i === trickIdx && s.rpBoxOn)}
                  onClick={() => setTrickIdx(i)}
                  aria-label={`Trick ${i + 1}, won by Team ${TEAM_NAME[team]}`}
                >
                  {i + 1}
                </Button>
                <span className={s.rpSub}>{match.rulesVariant === 'double_sir' && t.collected > 1 ? `+${t.collected}` : ''}</span>
              </span>
            );
          })}
        </div>
      </section>
    </div>
  );
}
