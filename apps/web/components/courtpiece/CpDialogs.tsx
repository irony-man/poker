'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CourtpiecePlayerView, CourtpieceSuit } from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import {
  RANKS_HIGH_TO_LOW,
  SUIT_SYMBOL,
  TEAM_NAME,
  isRedSuit,
  rankLabel,
  variantLabel,
  type CpTeam,
  type DealRecord,
} from '@/lib/courtpieceUi';
import { useModalFocus } from '@/lib/useModalFocus';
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
  if (!open) return null;
  return (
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
        className={wide ? s.dialogWide : s.dialog}
      >
        {dismissible ? (
          <button type="button" className={s.dialogClose} onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        ) : null}
        {children}
      </div>
    </div>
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
    body: 'The player left of the dealer calls trump (rang) from their hand. In Hokm the hakem sees 5 cards first, then names trump.',
  },
  {
    title: '13 cards each',
    body: 'All 52 cards are dealt — 13 each. The trump caller leads the first trick.',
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
    title: 'Most tricks takes the deal',
    body: 'Partners sit opposite and share tricks. The team with 7 or more of the 13 tricks wins the deal.',
  },
  {
    title: 'Court!',
    body: 'Win all 13 tricks in one deal. First team to 7 deals wins the match.',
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
        <button type="button" className={s.btnPrimary} style={{ flex: 'none' }} onClick={onClose}>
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
        <a className={cn(s.btnAccent, s.btnBlock)} href={authHref('sign-up', next)}>
          Create free account
        </a>
        <a className={cn(s.btnSecondary, s.btnBlock)} href={authHref('sign-in', next)}>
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
  myTeam,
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
  myTeam: CpTeam | null;
  canReady: boolean;
  isReady: boolean;
  readyCount: number;
  readyTotal: number;
  onReady: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const winner = deal.winningTeam;
  const trumpText = deal.trump ? SUIT_SYMBOL[deal.trump] : '';
  const youWon = myTeam !== null && myTeam === winner;
  const sub = deal.court
    ? `Team ${TEAM_NAME[winner]} took all 13 tricks — the rarest win in Court Piece.`
    : `${deal.callerName ? `${deal.callerName} called ${trumpText}. ` : ''}${
        youWon ? 'Your team' : `Team ${TEAM_NAME[winner]}`
      } took ${deal.tricks[winner]} of 13 tricks.`;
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
          {deal.court
            ? `Team ${TEAM_NAME[winner]} won all 13 tricks · 13–0`
            : `Team ${TEAM_NAME[winner]} takes the deal`}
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
            <b>+{deal.handsAwarded}</b>
            deal{deal.handsAwarded === 1 ? '' : 's'} to {TEAM_NAME[winner]}
          </div>
          <div className={s.infoTile}>
            <b>
              Gold {teamHands[0]} – {teamHands[1]} Teal
            </b>
            match · first to {handsToWin}
          </div>
        </div>
        <div className={s.dialogFoot}>
          <button type="button" className={s.btnSecondary} onClick={onLeave}>
            Leave table
          </button>
          {canReady ? (
            <button type="button" className={s.btnAccent} onClick={onReady}>
              {isReady
                ? `Waiting for players · ${readyCount}/${readyTotal}`
                : readyTotal > 1
                  ? `Next deal · ${readyCount}/${readyTotal} ready`
                  : 'Next deal'}
            </button>
          ) : (
            <button type="button" className={s.btnAccent} onClick={onClose}>
              Keep watching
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

export function MatchOverDialog({
  open,
  winnerTeam,
  teamHands,
  handsToWin,
  variant,
  deals,
  seats,
  mySeat,
  canReady,
  isReady,
  readyCount,
  readyTotal,
  onRematch,
  onBack,
  onClose,
}: {
  open: boolean;
  winnerTeam: CpTeam;
  teamHands: [number, number];
  handsToWin: number;
  variant: string;
  deals: DealRecord[];
  seats: CourtpiecePlayerView[];
  mySeat: number | null;
  canReady: boolean;
  isReady: boolean;
  readyCount: number;
  readyTotal: number;
  onRematch: () => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const myTeam = mySeat !== null ? ((mySeat % 2) as CpTeam) : null;
  const partner = mySeat !== null ? seats.find((p) => p.seat === (mySeat + 2) % 4) : null;
  const courts = deals.filter((d) => d.court && d.winningTeam === winnerTeam).length;
  const winScore = teamHands[winnerTeam];
  const loseScore = teamHands[(1 - winnerTeam) as CpTeam];
  const sub =
    myTeam === winnerTeam
      ? `You${partner?.name ? ` and ${partner.name}` : ''} took ${winScore} deals${
          courts ? `, including ${courts} court${courts === 1 ? '' : 's'}` : ''
        }.`
      : `First to ${handsToWin} deals.${courts ? ` ${courts} court${courts === 1 ? '' : 's'} this match.` : ''}`;
  return (
    <CpDialog open={open} onClose={onClose} labelledBy="cp-match-title" wide>
      <p className={s.kicker}>
        Match over · {variantLabel(variant)} · first to {handsToWin}
      </p>
      <h2 id="cp-match-title" className={s.dialogTitle}>
        Team {TEAM_NAME[winnerTeam]} wins the match {winScore}–{loseScore}
      </h2>
      <p className={s.dialogSub}>{sub}</p>
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <span className={s.teamGold}>
          <span className={s.dotGold} /> Gold {teamHands[0]}
        </span>
        <span className={s.teamTeal}>
          <span className={s.dotTeal} /> Teal {teamHands[1]}
        </span>
      </div>
      {deals.length > 0 ? (
        <div style={{ overflowX: 'auto', marginTop: 14 }}>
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
                      <span className={d.winningTeam === 0 ? s.dotGold : s.dotTeal} /> Team{' '}
                      {TEAM_NAME[d.winningTeam]}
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
      <div className={s.dialogFoot}>
        <button type="button" className={s.btnSecondary} onClick={onBack}>
          Back to Court Piece
        </button>
        {canReady ? (
          <button type="button" className={s.btnAccent} onClick={onRematch}>
            {isReady
              ? `Waiting for rematch · ${readyCount}/${readyTotal}`
              : readyTotal > 1
                ? `Rematch · ${readyCount}/${readyTotal} ready`
                : 'Rematch'}
          </button>
        ) : (
          <button type="button" className={s.btnAccent} onClick={onClose}>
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
