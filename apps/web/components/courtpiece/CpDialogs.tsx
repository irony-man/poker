'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { CourtpieceMatchLength, CourtpiecePlayerView, CourtpieceSeatStats, CourtpieceSuit } from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import {
  RANKS_HIGH_TO_LOW,
  SUIT_SYMBOL,
  TEAM_NAME,
  formatChips,
  isRedSuit,
  matchLengthText,
  rankLabel,
  signedChips,
  variantLabel,
  type CpTeam,
  type DealRecord,
} from '@/lib/courtpieceUi';
import { useModalFocus } from '@/lib/useModalFocus';
import { useSheetSwipe } from '@/lib/useSheetSwipe';
import s from './courtpiece.module.css';

/** Centered dialog on desktop; bottom sheet under 760px (CSS). */
export function CpDialog({
  open,
  onClose,
  labelledBy,
  wide = false,
  dismissible = true,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  wide?: boolean;
  dismissible?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useModalFocus({ open, containerRef: ref, onClose: dismissible ? onClose : () => {} });
  const swipe = useSheetSwipe({ enabled: open && dismissible, onClose, maxSheetWidth: 761 });
  if (!open || typeof document === 'undefined') return null;
  // Portal to <body>: a transformed/animated ancestor would otherwise trap
  // the fixed scrim inside the content column.
  return createPortal(
    <div
      className={cn(s.root, s.scrim)}
      onMouseDown={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        {...swipe.panelProps}
        style={swipe.sheetStyle}
        className={cn(wide ? s.dialogWide : s.dialog, 'lobby-paper border-line bg-panel text-primary')}
      >
        {dismissible ? (
          <button type="button" className={s.dialogClose} onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        ) : null}
        {children}
      </div>
    </div>,
    document.body,
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
    </svg>
  );
}

/* ---------------- How to play ---------------- */

type HtpTab = 'basics' | 'ranks' | 'trump' | 'variants';

const STEPS: { title: string; body: string }[] = [
  {
    title: 'Call trump',
    body: 'The player left of the dealer looks at their first 5 cards and names trump (rang).',
  },
  {
    title: '13 cards each',
    body: 'The rest of the deck is dealt — 13 each. The trump caller leads the first trick.',
  },
  {
    title: 'Follow suit',
    body: 'You must play the suit that was led if you have it. If not, play anything — a trump "cuts".',
  },
  {
    title: 'Win the trick',
    body: 'Highest trump wins; otherwise the highest card of the suit led. The winner leads next.',
  },
  {
    title: 'First to 7 takes the deal',
    body: 'Partners sit opposite and share tricks. Single Sir: every trick counts. Double Sir: tricks pile up until someone wins 2 in a row.',
  },
  {
    title: 'Court!',
    body: 'Single Sir: the first 7 tricks in a row. Double Sir: all 13. A court pays 4× the stake. Matches are best of 5, 7 or 9 — or first to a court.',
  },
];

export function HowToPlayDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<HtpTab>('basics');
  const tabs: { id: HtpTab; label: string }[] = [
    { id: 'basics', label: 'Basics' },
    { id: 'ranks', label: 'Card ranks' },
    { id: 'trump', label: 'Trump' },
    { id: 'variants', label: 'Variants' },
  ];
  return (
    <CpDialog open={open} onClose={onClose} labelledBy="cp-htp-title" wide>
      <h2 id="cp-htp-title" className={s.dialogTitle}>
        How to play Court Piece
      </h2>
      <p className={s.dialogSub}>Also called Rang or Coat Piece · 4 players · 2 teams · 52 cards</p>
      <div className={s.dialogTabs} role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={s.dialogTab}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'basics' ? (
        <div className={s.htpGrid}>
          <ol className={s.rulesList}>
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <span className={s.stepNum}>{i + 1}</span>
                <span>
                  <b style={{ color: 'var(--cp-ink)', display: 'block' }}>{step.title}</b>
                  {step.body}
                </span>
              </li>
            ))}
          </ol>
          <div>
            <RanksBlock />
            <TrumpBlock />
          </div>
        </div>
      ) : null}
      {tab === 'ranks' ? <RanksBlock /> : null}
      {tab === 'trump' ? <TrumpBlock /> : null}
      {tab === 'variants' ? <VariantsBlock /> : null}
      <div className={s.dialogFoot} style={{ justifyContent: 'space-between' }}>
        <span className={s.summary} style={{ flex: 'none', alignSelf: 'center' }}>
          Press <kbd>?</kbd> any time during a game
        </span>
        <button type="button" className="btn-primary" style={{ flex: 'none' }} onClick={onClose}>
          Got it
        </button>
      </div>
    </CpDialog>
  );
}

function RanksBlock() {
  return (
    <div>
      <p className={s.fieldLabel} style={{ marginTop: 0 }}>
        Card ranks · high to low
      </p>
      <div className={s.rankRow}>
        {RANKS_HIGH_TO_LOW.map((r) => (
          <span key={r} className={s.miniCard}>
            {rankLabel(r)}
            <span>♠</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function TrumpBlock() {
  return (
    <div className={s.note} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <span className={s.miniCard}>
        A<span>♠</span>
      </span>
      <span aria-hidden>&lt;</span>
      <span className={s.miniCard} style={{ color: 'var(--cp-card-red)' }}>
        2<span>♥</span>
      </span>
      <span>
        <b style={{ color: 'var(--cp-ink)' }}>Trump beats everything.</b> With ♥ as trump, the 2♥ beats the A♠ — but
        only when you can&apos;t follow suit.
      </span>
    </div>
  );
}

function VariantsBlock() {
  return (
    <div className={s.variantList}>
      <div className={s.variantBox}>
        <b>Single Sir</b>
        Every trick counts as soon as it&apos;s won. First team to 7 tricks takes the deal. Court = the first 7 tricks
        in a row (7–0), worth 4× the stake.
      </div>
      <div className={s.variantBox}>
        <b>Double Sir</b>
        Won tricks pile up in the middle. Win 2 tricks in a row to collect the whole pile; the last trick sweeps what is
        left. First to 7 collected tricks takes the deal. Court = all 13 (13–0), worth 4× the stake.
      </div>
      <div className={s.variantBox}>
        <b>Trump call (both Sirs)</b>
        The player left of the dealer sees 5 cards, names trump, then everyone gets 13. The caller leads the first trick.
      </div>
      <div className={s.variantBox}>
        <b>Classic</b>
        Full 13-card deal; the player left of the dealer calls trump. Most tricks wins the deal. Dealer rotates.
      </div>
      <div className={s.variantBox}>
        <b>Classic Full</b>
        Classic with bonus deals: a court (all 13 tricks) or holding the losers under 4 tricks counts as 2 deals.
      </div>
      <div className={s.variantBox}>
        <b>Hokm</b>
        The hakem sees 5 cards, names trump, then everyone gets 13. The hakem keeps the deal until their team loses one.
      </div>
      <div className={s.variantBox}>
        <b>Court (kot)</b>
        Win all 13 tricks in a deal.
      </div>
    </div>
  );
}

/* ---------------- Sign-in gate ---------------- */

export function SignInGate({
  open,
  onClose,
  title,
  next,
  summary,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  next: string;
  summary?: string;
}) {
  return (
    <CpDialog open={open} onClose={onClose} labelledBy="cp-gate-title">
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', paddingRight: 40 }}>
        <span className={s.gateIcon}>
          <LockIcon />
        </span>
        <div>
          <h2 id="cp-gate-title" className={s.dialogTitle} style={{ fontSize: 22, marginTop: 0 }}>
            {title}
          </h2>
          <p className={s.dialogSub}>
            Court Piece tables need a free account so friends can find your seat. Play money only.
          </p>
        </div>
      </div>
      {summary ? (
        <div className={s.gateNext} style={{ marginTop: 16 }}>
          <span className={s.kicker}>After you sign in</span>
          <div style={{ fontWeight: 700, marginTop: 2 }}>{summary}</div>
        </div>
      ) : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
        <a className={cn('btn-primary', s.btnBlock)} href={authHref('sign-up', next)}>
          Create free account
        </a>
        <a className={cn('btn-ghost', s.btnBlock)} href={authHref('sign-in', next)}>
          Sign in
        </a>
      </div>
      <p className={s.summary} style={{ textAlign: 'center', marginTop: 12, fontSize: 12 }}>
        Free · play money only — chips have no cash value
      </p>
    </CpDialog>
  );
}

function LockIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

/* ---------------- Deal result ---------------- */

function TeamAvatars({ seats, team }: { seats: CourtpiecePlayerView[]; team: CpTeam }) {
  const members = seats.filter((p) => p.team === team && p.userId);
  return (
    <span className={s.avatarPair}>
      {members.map((p) => (
        <span key={p.seat} className={cn(s.avatarRing, team === 0 ? s.ringGold : s.ringTeal)}>
          <PlayerAvatar avatarId={p.avatarId} avatarUrl={p.avatarUrl} userId={p.userId} size={34} />
        </span>
      ))}
    </span>
  );
}

export function DealResultDialog({
  open,
  deal,
  seats,
  teamHands,
  handsToWin,
  variant,
  matchLength,
  myTeam,
  stakePerDeal = 0,
  stakesLive = false,
  careerCourts = null,
  nextDealAt = null,
  canReady,
  isReady,
  readyCount,
  readyTotal,
  onReady,
  onLeave,
  onClose,
}: {
  open: boolean;
  deal: DealRecord;
  seats: CourtpiecePlayerView[];
  teamHands: [number, number];
  handsToWin: number;
  variant: string;
  matchLength?: CourtpieceMatchLength | null;
  myTeam: CpTeam | null;
  stakePerDeal?: number;
  stakesLive?: boolean;
  /** Viewer's career courts (from /stats/me), shown on a court they won. */
  careerCourts?: number | null;
  nextDealAt?: number | null;
  canReady: boolean;
  isReady: boolean;
  readyCount: number;
  readyTotal: number;
  onReady: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const winner = deal.winningTeam;
  const loser = (1 - winner) as CpTeam;
  const trumpText = deal.trump ? SUIT_SYMBOL[deal.trump] : '';
  const youWon = myTeam !== null && myTeam === winner;
  const single = variant === 'single_sir';
  const nextIn = useSecondsLeft(nextDealAt);
  const mult = deal.stakeMultiplier ?? (deal.court ? 4 : 1);
  const chipsEach = stakesLive && stakePerDeal > 0 ? stakePerDeal * Math.max(1, mult) : 0;
  const winnerNames = seats.filter((p) => p.team === winner && p.userId).map((p) => p.name ?? 'Bot');
  const title = deal.court
    ? single
      ? `Team ${TEAM_NAME[winner]} won the first 7 tricks · 7–0`
      : `Team ${TEAM_NAME[winner]} won all 13 tricks · 13–0`
    : `Team ${TEAM_NAME[winner]} takes the deal ${deal.tricks[winner]}–${deal.tricks[loser]}`;
  const sub = deal.court
    ? `${winnerNames.join(' & ') || `Team ${TEAM_NAME[winner]}`} ${
        single ? 'swept the first seven tricks' : 'took every trick'
      } — a court pays ${mult}× the stake.`
    : `${deal.callerName ? `${deal.callerName} called ${trumpText}. ` : ''}${
        youWon ? 'Your team' : `Team ${TEAM_NAME[winner]}`
      } got to ${deal.tricks[winner]} ${variant === 'double_sir' ? 'collected tricks' : 'tricks'} first.`;
  return (
    <>
      {open && deal.court ? <Confetti /> : null}
      <CpDialog open={open} onClose={onClose} labelledBy="cp-deal-title">
        <p className={s.kicker} style={{ textAlign: 'center' }}>
          Deal {deal.handNumber} · {variantLabel(variant)}
          {trumpText ? ` · trump ${trumpText}` : ''}
        </p>
        {deal.court ? <div className={s.courtWord}>Court!</div> : null}
        <h2 id="cp-deal-title" className={s.dialogTitle} style={{ textAlign: 'center' }}>
          {title}
        </h2>
        <p className={s.dialogSub} style={{ textAlign: 'center' }}>
          {sub}
        </p>
        <div className={s.vsGrid}>
          <div className={s.vsGold}>
            <TeamAvatars seats={seats} team={0} />
            <span className={s.teamGold} style={{ background: 'transparent' }}>
              <span className={s.dotGold} /> Team Gold
            </span>
            <span className={s.vsNum}>{deal.tricks[0]}</span>
            <span style={{ fontSize: 12 }}>tricks</span>
          </div>
          <span className={s.summary}>vs</span>
          <div className={s.vsTeal}>
            <TeamAvatars seats={seats} team={1} />
            <span className={s.teamTeal} style={{ background: 'transparent' }}>
              <span className={s.dotTeal} /> Team Teal
            </span>
            <span className={s.vsNum}>{deal.tricks[1]}</span>
            <span style={{ fontSize: 12 }}>tricks</span>
          </div>
        </div>
        <div className={s.infoRow}>
          <div className={s.infoTile}>
            {chipsEach > 0 ? (
              <>
                <b>
                  {myTeam === null ? '' : youWon ? '+' : '−'}
                  {formatChips(chipsEach)} chips each
                </b>
                {mult > 1 ? `${mult}× stake · court bonus` : `${formatChips(stakePerDeal)} a deal`}
              </>
            ) : (
              <>
                <b>
                  +{deal.handsAwarded} deal{deal.handsAwarded === 1 ? '' : 's'}
                </b>
                to {TEAM_NAME[winner]} · practice, no chips
              </>
            )}
          </div>
          {deal.court && youWon && careerCourts != null ? (
            <div className={s.infoTile}>
              <b>Court #{careerCourts + 1}</b>
              your career courts
            </div>
          ) : null}
          <div className={s.infoTile}>
            <b>
              Gold {teamHands[0]} – {teamHands[1]} Teal
            </b>
            match · {matchLengthText(matchLength ?? null, handsToWin)}
          </div>
        </div>
        <div className={s.dialogFoot}>
          <button type="button" className="btn-ghost" onClick={onLeave}>
            Leave table
          </button>
          {canReady ? (
            <button type="button" className="btn-primary" onClick={onReady}>
              {isReady
                ? `Waiting for players · ${readyCount}/${readyTotal}`
                : nextIn != null
                  ? `Next deal · ${nextIn}s`
                  : readyTotal > 1
                    ? `Next deal · ${readyCount}/${readyTotal} ready`
                    : 'Next deal'}
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={onClose}>
              {nextIn != null ? `Keep watching · ${nextIn}s` : 'Keep watching'}
            </button>
          )}
        </div>
      </CpDialog>
    </>
  );
}

function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        left: (i * 37) % 100,
        delay: (i % 7) * 0.18,
        dur: 2.4 + (i % 5) * 0.4,
        glyph: ['♠', '♥', '♦', '♣', '✦'][i % 5],
      })),
    [],
  );
  return (
    <div className={s.confetti} aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          style={{
            left: `${b.left}%`,
            animationDelay: `${b.delay}s`,
            animationDuration: `${b.dur}s`,
            color: b.glyph === '♥' || b.glyph === '♦' ? '#e8c15a' : i % 2 ? '#2bb3a3' : '#f3d98f',
          }}
        >
          {b.glyph}
        </span>
      ))}
    </div>
  );
}

/* ---------------- Match scoreboard ---------------- */

/** Match MVP: most tricks, then pickups, then trump calls won. */
export function pickMvp(stats: CourtpieceSeatStats[] | undefined, winnerTeam: CpTeam): number | null {
  if (!stats || stats.length < 4) return null;
  let best: number | null = null;
  const score = (i: number) => {
    const st = stats[i]!;
    return st.tricks * 100 + st.pickups * 10 + st.trumpCallsWon + ((i % 2) === winnerTeam ? 0.5 : 0);
  };
  for (let i = 0; i < 4; i++) if (best === null || score(i) > score(best)) best = i;
  return best;
}

export function MatchOverDialog({
  open,
  winnerTeam,
  teamHands,
  handsToWin,
  variant,
  matchLength,
  deals,
  seats,
  mySeat,
  stats,
  stakesLive = false,
  isHost = false,
  historyHref = null,
  canReady,
  isReady,
  readyCount,
  readyTotal,
  onRematch,
  onSwapRematch,
  onBack,
  onClose,
}: {
  open: boolean;
  winnerTeam: CpTeam;
  teamHands: [number, number];
  handsToWin: number;
  variant: string;
  matchLength?: CourtpieceMatchLength | null;
  deals: DealRecord[];
  seats: CourtpiecePlayerView[];
  mySeat: number | null;
  stats?: CourtpieceSeatStats[];
  stakesLive?: boolean;
  isHost?: boolean;
  historyHref?: string | null;
  canReady: boolean;
  isReady: boolean;
  readyCount: number;
  readyTotal: number;
  onRematch: () => void;
  onSwapRematch?: () => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const myTeam = mySeat !== null ? ((mySeat % 2) as CpTeam) : null;
  const partner = mySeat !== null ? seats.find((p) => p.seat === (mySeat + 2) % 4) : null;
  const courtDeals = deals.filter((d) => d.court && d.winningTeam === winnerTeam);
  const winScore = teamHands[winnerTeam];
  const loseScore = teamHands[(1 - winnerTeam) as CpTeam];
  const courtTxt = (d: DealRecord) => `a ${d.tricks[d.winningTeam]}–${d.tricks[(1 - d.winningTeam) as CpTeam]} court in deal ${d.handNumber}`;
  const courtsLine =
    courtDeals.length === 1
      ? `, including ${courtTxt(courtDeals[0]!)}`
      : courtDeals.length > 1
        ? `, including ${courtDeals.length} courts`
        : '';
  const sub =
    myTeam === winnerTeam
      ? `You${partner?.name ? ` and ${partner.name}` : ''} took ${winScore} deal${winScore === 1 ? '' : 's'}${courtsLine}.`
      : `Team ${TEAM_NAME[winnerTeam]} took ${winScore} deal${winScore === 1 ? '' : 's'}${courtsLine}.`;
  const mvpSeat = pickMvp(stats, winnerTeam);
  const mvp = mvpSeat != null ? seats[mvpSeat] : undefined;
  const mvpStats = mvpSeat != null ? stats?.[mvpSeat] : undefined;
  const mvpCalledCourt = mvpSeat != null && deals.some((d) => d.court && d.callerSeat === mvpSeat);
  const mine = mySeat !== null ? stats?.[mySeat] : undefined;
  return (
    <CpDialog open={open} onClose={onClose} labelledBy="cp-match-title" wide>
      <div className={s.matchHead}>
        <div>
          <p className={s.kicker}>
            Match over · {variantLabel(variant)} · {matchLengthText(matchLength ?? null, handsToWin)}
          </p>
          <h2 id="cp-match-title" className={s.dialogTitle}>
            Team {TEAM_NAME[winnerTeam]} wins the match {winScore}–{loseScore}
          </h2>
          <p className={s.dialogSub}>{sub}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <span className={s.teamGold}>
            <span className={s.dotGold} /> Gold {teamHands[0]}
          </span>
          <span className={s.teamTeal}>
            <span className={s.dotTeal} /> Teal {teamHands[1]}
          </span>
        </div>
      </div>
      <div className={s.matchGrid}>
        <div style={{ minWidth: 0 }}>
          <b style={{ fontSize: 15 }}>Deals</b>
          {deals.length > 0 ? (
            <div style={{ overflowX: 'auto', marginTop: 6 }}>
              <table className={s.dealTable}>
                <thead>
                  <tr>
                    <th>Deal</th>
                    <th>Caller</th>
                    <th>Trump</th>
                    <th>Gold–Teal</th>
                    <th>Winner</th>
                    <th>Bonus</th>
                  </tr>
                </thead>
                <tbody>
                  {deals.map((d) => (
                    <tr key={d.handNumber} className={d.court ? s.dealRowCourt : undefined}>
                      <td>
                        <b>Deal {d.handNumber}</b>
                      </td>
                      <td>{d.callerName ?? '—'}</td>
                      <td style={{ color: d.trump && isRedSuit(d.trump) ? 'var(--cp-card-red)' : undefined }}>
                        {d.trump ? SUIT_SYMBOL[d.trump as CourtpieceSuit] : '—'}
                      </td>
                      <td>
                        <b>
                          {d.tricks[0]}–{d.tricks[1]}
                        </b>
                      </td>
                      <td>
                        <span className={d.winningTeam === 0 ? s.teamGold : s.teamTeal}>
                          <span className={d.winningTeam === 0 ? s.dotGold : s.dotTeal} /> Team {TEAM_NAME[d.winningTeam]}
                        </span>
                      </td>
                      <td>
                        {d.court ? <span className={s.badgeGold}>★ Court</span> : d.handsAwarded > 1 ? `+${d.handsAwarded}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={s.note}>Deal-by-deal history appears for deals you watched at this table.</p>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {mvp && mvpStats ? (
            <div className={s.mvpCard}>
              <span className={s.mvpBadge}>♛ Match MVP</span>
              <span className={cn(s.avatarRing, mvp.team === 0 ? s.ringGold : s.ringTeal)}>
                <PlayerAvatar avatarId={mvp.avatarId} avatarUrl={mvp.avatarUrl} userId={mvp.userId} size={58} />
              </span>
              <b className={s.mvpName}>{mvp.seat === mySeat ? 'You' : (mvp.name ?? 'Bot')}</b>
              <span className={s.mvpLine}>
                {mvpStats.tricks} tricks
                {variant === 'double_sir' ? ` · ${mvpStats.pickups} two-in-a-row pickup${mvpStats.pickups === 1 ? '' : 's'}` : ''}
                {mvpStats.cuts ? ` · ${mvpStats.cuts} cut${mvpStats.cuts === 1 ? '' : 's'}` : ''}
                {mvpCalledCourt ? ' · called a court' : ''}
              </span>
            </div>
          ) : null}
          {mine ? (
            <dl className={s.statList}>
              <div>
                <dt>Your tricks</dt>
                <dd>{mine.tricks}</dd>
              </div>
              <div>
                <dt>Trump calls won</dt>
                <dd>
                  {mine.trumpCallsWon} of {mine.trumpCalls}
                </dd>
              </div>
              <div>
                <dt>Cuts (trumped in)</dt>
                <dd>{mine.cuts}</dd>
              </div>
              {variant === 'double_sir' ? (
                <div>
                  <dt>Pickups (2 in a row)</dt>
                  <dd>{mine.pickups}</dd>
                </div>
              ) : null}
              <div>
                <dt>Chips this match</dt>
                <dd>{stakesLive ? signedChips(mine.chips) : 'Practice'}</dd>
              </div>
            </dl>
          ) : null}
          {historyHref ? (
            <a className={s.textLink} href={historyHref}>
              Trick-by-trick replay →
            </a>
          ) : null}
        </div>
      </div>
      <div className={s.matchFoot}>
        <button type="button" className="btn-ghost" onClick={onBack}>
          Back to Court Piece
        </button>
        {canReady && isHost && onSwapRematch && !isReady ? (
          <button type="button" className="btn-ghost" onClick={onSwapRematch}>
            ⟳ Rematch · swap partners
          </button>
        ) : null}
        {canReady ? (
          <button type="button" className="btn-primary" onClick={onRematch}>
            {isReady
              ? `Waiting for rematch · ${readyCount}/${readyTotal}`
              : readyTotal > 1
                ? `▷ Rematch · ${readyCount}/${readyTotal} ready`
                : '▷ Rematch'}
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={onClose}>
            Close
          </button>
        )}
      </div>
    </CpDialog>
  );
}

/** Seconds left until `endsAt` (ms epoch), ticking every 250ms. */
export function useSecondsLeft(endsAt: number | null | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [endsAt]);
  if (!endsAt) return null;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}
