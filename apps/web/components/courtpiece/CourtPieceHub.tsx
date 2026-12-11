'use client';
import { Button } from '@/components/ui';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type {
  CourtpieceBotDifficulty,
  CourtpieceMatchLength,
  CourtpiecePublicTable,
  CourtpieceRulesVariant,
  CourtpieceStats,
} from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { TextField } from '@/components/ui';
import { createCourtpiece, fetchCourtpieceStats, fetchPublicCourtpieceTables, resolveCourtpieceInvite } from '@/lib/api/courtpiece';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import {
  BOT_DIFFICULTIES,
  DIFFICULTY_LABEL,
  HOST_VARIANTS,
  MATCH_LENGTHS,
  MATCH_LENGTH_LABEL,
  MATCH_LENGTH_SHORT,
  STAKE_OPTIONS,
  TURN_OPTIONS,
  VARIANT_META,
  formatChips,
  matchLengthText,
  rulesSummary,
  turnLabel,
  variantLabel,
} from '@/lib/courtpieceUi';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';
import { CpCard } from './CpCard';
import { CpDialog, HowToPlayDialog, SignInGate } from './CpDialogs';
import s from './courtpiece.module.css';

function useNarrow(query = '(max-width: 760px)'): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [query]);
  return narrow;
}

type Gate = { title: string; next: string; summary?: string } | null;
/** Teams diagram seats around you (seat 0): partner = 2, opponents = 1 (left) and 3 (right). */
type SlotSeat = 1 | 2 | 3;
type SlotFill = { kind: 'open' } | { kind: 'bot' } | { kind: 'friend'; userId: string; name: string; avatarId: number; avatarUrl?: string | null };
type PubFilter = 'all' | 'single_sir' | 'double_sir';

const CODE_LEN = 6;

export function tablePath(courtpieceId: string, inviteCode?: string, extra?: Record<string, string>): string {
  const q = new URLSearchParams();
  if (inviteCode) q.set('invite', inviteCode);
  for (const [k, v] of Object.entries(extra ?? {})) q.set(k, v);
  const qs = q.toString();
  return `/court-piece/${encodeURIComponent(courtpieceId)}${qs ? `?${qs}` : ''}`;
}

export function CourtPieceHub() {
  const router = useRouter();
  const search = useSearchParams();
  const { authReady, signedIn, sessionToken, ensureSession } = useLobbySession();
  const userId = useSession((st) => st.userId);
  const avatarId = useSession((st) => st.avatarId);
  const avatarUrl = useSession((st) => st.avatarUrl);
  const friends = useSession((st) => st.social?.friends ?? null);
  const narrow = useNarrow();

  /* host form */
  const [variant, setVariant] = useState<CourtpieceRulesVariant>('double_sir');
  const [matchLength, setMatchLength] = useState<CourtpieceMatchLength>('best_of_7');
  const [stake, setStake] = useState<number>(250);
  const [turnSeconds, setTurnSeconds] = useState<number>(30);
  const [isPublic, setIsPublic] = useState(false);
  const [slots, setSlots] = useState<Record<SlotSeat, SlotFill>>({
    1: { kind: 'bot' },
    2: { kind: 'open' },
    3: { kind: 'open' },
  });
  const [slotMenu, setSlotMenu] = useState<SlotSeat | null>(null);

  /* quick play / join */
  const [difficulty, setDifficulty] = useState<CourtpieceBotDifficulty>('medium');
  const [code, setCode] = useState<string[]>(() => Array(CODE_LEN).fill(''));
  const codeRefs = useRef<(HTMLInputElement | null)[]>([]);

  const [busy, setBusy] = useState<'host' | 'quick' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [howOpen, setHowOpen] = useState(false);
  const [hostSheet, setHostSheet] = useState(false);
  const [gate, setGate] = useState<Gate>(null);

  /* stats + public tables */
  const [stats, setStats] = useState<CourtpieceStats | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [pubFilter, setPubFilter] = useState<PubFilter>('all');
  const [tables, setTables] = useState<CourtpiecePublicTable[] | null>(null);
  const [openSeats, setOpenSeats] = useState(0);

  useEffect(() => {
    if (search.get('host') === '1') setHostSheet(true);
    if (search.get('help') === '1') setHowOpen(true);
  }, [search]);

  useEffect(() => {
    if (!signedIn || !sessionToken) {
      setStats(null);
      return;
    }
    let cancelled = false;
    fetchCourtpieceStats(sessionToken)
      .then((st) => {
        if (!cancelled) setStats(st);
      })
      .catch(() => {
        if (!cancelled) setStatsError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, sessionToken]);

  const loadTables = useCallback(async () => {
    try {
      const res = await fetchPublicCourtpieceTables();
      setTables(res.tables);
      setOpenSeats(res.openSeats);
    } catch {
      setTables((t) => t ?? []);
    }
  }, []);

  useEffect(() => {
    void loadTables();
    const id = window.setInterval(() => void loadTables(), 15_000);
    return () => window.clearInterval(id);
  }, [loadTables]);

  const shownTables = useMemo(
    () => (tables ?? []).filter((t) => pubFilter === 'all' || t.rulesVariant === pubFilter),
    [tables, pubFilter],
  );

  const botSeats = (Object.entries(slots) as [string, SlotFill][])
    .filter(([, f]) => f.kind === 'bot')
    .map(([seat]) => Number(seat));
  const inviteFriendIds = (Object.values(slots) as SlotFill[]).flatMap((f) => (f.kind === 'friend' ? [f.userId] : []));
  const takenFriendIds = new Set(inviteFriendIds);

  const summary = rulesSummary({ variant, matchLength, stake, turnSeconds });

  async function create(kind: 'host' | 'quick') {
    if (!signedIn) {
      setGate(
        kind === 'host'
          ? { title: 'Sign in to host a table', next: '/court-piece?host=1', summary: `Court Piece · ${summary}` }
          : {
              title: 'Sign in to play vs bots',
              next: '/court-piece',
              summary: `Court Piece · Double Sir vs ${DIFFICULTY_LABEL[difficulty].toLowerCase()} bots`,
            },
      );
      return;
    }
    enterMobileFullscreen();
    setBusy(kind);
    setError(null);
    try {
      const session = await ensureSession();
      const board = await createCourtpiece(
        kind === 'quick'
          ? {
              name: `${session.name}'s Court Piece`,
              rulesVariant: 'double_sir',
              matchLength: 'best_of_5',
              botCount: 3,
              botDifficulty: difficulty,
              turnSeconds: 30,
              inviteFriendIds: [],
            }
          : {
              name: `${session.name}'s Court Piece`,
              rulesVariant: variant,
              matchLength,
              stakePerDeal: stake as 100 | 250 | 500 | 1000,
              turnSeconds: turnSeconds as 15 | 30 | 45 | 0,
              botCount: botSeats.length,
              botSeats,
              inviteFriendIds,
              visibility: isPublic ? 'public' : 'private',
            },
        session.sessionToken,
      );
      router.push(tablePath(board.courtpieceId, board.inviteCode, kind === 'quick' ? { autostart: '1' } : undefined));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the table');
      setBusy(null);
    }
  }

  async function onJoin(e: FormEvent) {
    e.preventDefault();
    const value = code.join('');
    if (!signedIn) {
      setGate({ title: 'Sign in to join', next: '/court-piece', summary: value ? `Join table ${value}` : undefined });
      return;
    }
    if (!/^\d{4,8}$/.test(value)) {
      setJoinError('Enter the 6-digit room code');
      return;
    }
    setBusy('join');
    setJoinError(null);
    try {
      const board = await resolveCourtpieceInvite(value);
      router.push(tablePath(board.courtpieceId, board.inviteCode));
    } catch {
      setJoinError('No Court Piece table with that code');
      setBusy(null);
    }
  }

  const setCodeAt = (i: number, raw: string) => {
    const digits = raw.replace(/\D/g, '');
    setCode((prev) => {
      const next = [...prev];
      if (digits.length > 1) {
        for (let k = 0; k < CODE_LEN; k++) next[k] = digits[k] ?? '';
        return next;
      }
      next[i] = digits;
      return next;
    });
    setJoinError(null);
    if (digits.length > 1) codeRefs.current[Math.min(CODE_LEN - 1, digits.length - 1)]?.focus();
    else if (digits && i < CODE_LEN - 1) codeRefs.current[i + 1]?.focus();
  };
  const onCodeKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !code[i] && i > 0) codeRefs.current[i - 1]?.focus();
    if (e.key === 'ArrowLeft' && i > 0) codeRefs.current[i - 1]?.focus();
    if (e.key === 'ArrowRight' && i < CODE_LEN - 1) codeRefs.current[i + 1]?.focus();
  };

  function openTable(t: CourtpiecePublicTable, watch: boolean) {
    if (!signedIn && !watch) {
      setGate({ title: 'Sign in to sit', next: '/court-piece', summary: `${t.name} · ${variantLabel(t.rulesVariant)}` });
      return;
    }
    router.push(tablePath(t.courtpieceId, t.inviteCode, watch ? { mode: 'spectate' } : undefined));
  }

  /* —— teams diagram —— */
  const slotLabel = (seat: SlotSeat): { name: string; sub: string } => {
    const fill = slots[seat];
    const team = seat === 2 ? 'Gold' : 'Teal';
    const role = seat === 2 ? 'Partner' : 'Opponent';
    if (fill.kind === 'friend') return { name: fill.name, sub: `${seat === 2 ? 'Partner' : 'Invited'} · ${team}` };
    if (fill.kind === 'bot') return { name: 'Bot', sub: `${role} · ${team}` };
    return { name: 'Invite', sub: 'or add a bot' };
  };

  const renderSlot = (seat: SlotSeat) => {
    const fill = slots[seat];
    const { name, sub } = slotLabel(seat);
    const team = seat === 2 ? 'gold' : 'teal';
    return (
      <span className={s.slotWrap}>
        <Button variant="unstyled"
          type="button"
          className={s.miniSeatBtn}
          aria-haspopup="menu"
          aria-expanded={slotMenu === seat}
          aria-label={`${seat === 2 ? 'Partner' : 'Opponent'} seat: ${name}`}
          onClick={() => setSlotMenu((m) => (m === seat ? null : seat))}
        >
          <span
            className={fill.kind === 'open' ? s.miniAvatarOpen : team === 'gold' ? s.miniAvatarGold : s.miniAvatarTeal}
            aria-hidden
          >
            {fill.kind === 'open' ? (
              '+'
            ) : fill.kind === 'bot' ? (
              <BotIcon />
            ) : (
              <PlayerAvatar avatarId={fill.avatarId} avatarUrl={fill.avatarUrl ?? null} userId={fill.userId} size={44} />
            )}
          </span>
          <span className={s.miniSeatName}>{name}</span>
          <span className={s.miniSeatSub}>{sub}</span>
        </Button>
        {slotMenu === seat ? (
          <SlotMenu
            friends={(friends ?? []).filter((f) => !takenFriendIds.has(f.userId) || (fill.kind === 'friend' && fill.userId === f.userId))}
            signedIn={signedIn}
            loading={signedIn && friends === null}
            current={fill}
            onPick={(next) => {
              setSlots((prev) => ({ ...prev, [seat]: next }));
              setSlotMenu(null);
            }}
            onClose={() => setSlotMenu(null)}
          />
        ) : null}
      </span>
    );
  };

  const teamsDiagram = (
    <div>
      <p className={s.fieldLabel} style={{ marginTop: 0, textAlign: 'center' }}>
        Teams · partners sit opposite
      </p>
      <div className={s.teamsDiagram}>
        <span />
        {renderSlot(2)}
        <span />
        {renderSlot(1)}
        <span className={s.miniTable} aria-hidden />
        {renderSlot(3)}
        <span />
        <span className={s.miniSeat}>
          <span className={s.miniAvatarGold}>
            <PlayerAvatar avatarId={avatarId} avatarUrl={avatarUrl} userId={userId} size={44} />
          </span>
          <span className={s.miniSeatName}>You</span>
          <span className={s.miniSeatSub}>Gold</span>
        </span>
        <span />
      </div>
      <div className={s.legendRow}>
        <span className={s.teamGold}>
          <span className={s.dotGold} /> Team Gold
        </span>
        <span className={s.teamTeal}>
          <span className={s.dotTeal} /> Team Teal
        </span>
      </div>
    </div>
  );

  const variantPicker = (
    <div>
      <p className={s.fieldLabel} style={{ marginTop: 0 }}>
        Variant
      </p>
      <div className={s.variantList} role="radiogroup" aria-label="Variant">
        {HOST_VARIANTS.map((v) => (
          <Button variant="unstyled"
            key={v}
            type="button"
            role="radio"
            aria-checked={variant === v}
            className={s.variantCard}
            onClick={() => setVariant(v)}
          >
            {VARIANT_META[v].badge ? <span className={s.badgeGold}>{VARIANT_META[v].badge}</span> : null}
            <span className={s.variantName} style={{ marginTop: VARIANT_META[v].badge ? 6 : 0 }}>
              {VARIANT_META[v].label}
            </span>
            <span className={s.variantBlurb} style={{ display: 'block' }}>
              {VARIANT_META[v].blurb}
            </span>
          </Button>
        ))}
      </div>
    </div>
  );

  const hostForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void create('host');
      }}
    >
      <div className={s.hostBody}>
        {teamsDiagram}
        {variantPicker}
      </div>

      <p className={s.fieldLabel}>Match length</p>
      <div className={cn(s.seg, narrow && s.segScroll)} role="radiogroup" aria-label="Match length">
        {MATCH_LENGTHS.map((ml) => (
          <Button variant="unstyled" key={ml} type="button" role="radio" aria-checked={matchLength === ml} className={s.segItem} onClick={() => setMatchLength(ml)}>
            {narrow ? MATCH_LENGTH_SHORT[ml] : MATCH_LENGTH_LABEL[ml]}
          </Button>
        ))}
      </div>

      <div className={s.hostRow2}>
        <div>
          <p className={s.fieldLabel}>Stake per deal (chips)</p>
          <div className={s.seg} role="radiogroup" aria-label="Stake per deal">
            {STAKE_OPTIONS.map((n) => (
              <Button variant="unstyled" key={n} type="button" role="radio" aria-checked={stake === n} className={s.segItem} onClick={() => setStake(n)}>
                {formatChips(n)}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <p className={s.fieldLabel}>Turn timer</p>
          <div className={s.seg} role="radiogroup" aria-label="Turn timer">
            {TURN_OPTIONS.map((n) => (
              <Button variant="unstyled" key={n} type="button" role="radio" aria-checked={turnSeconds === n} className={s.segItem} onClick={() => setTurnSeconds(n)}>
                {turnLabel(n)}
              </Button>
            ))}
          </div>
        </div>
      </div>
      <p className={s.fineprint}>
        Chips only move when four people play — any bot at the table makes it a practice match.
      </p>

      {error ? (
        <p className={s.errorText} role="alert">
          {error}
        </p>
      ) : null}
      <div className={s.hostFoot}>
        <span className={s.summary}>
          <ChipIcon /> {variantLabel(variant)} · {matchLengthText(matchLength, 4)} · <b>{formatChips(stake)}</b> chips a deal ·{' '}
          {turnSeconds > 0 ? `${turnSeconds}s turns` : 'no timer'}
        </span>
        <Button variant="unstyled" type="submit" className="btn-ink" disabled={busy !== null}>
          {busy === 'host' ? (
            'Creating…'
          ) : !signedIn ? (
            <>
              <LockIcon /> Sign in to create table
            </>
          ) : (
            <>
              <PlusCircleIcon /> {inviteFriendIds.length > 0 ? `Create table · invite ${inviteFriendIds.length}` : 'Create table'}
            </>
          )}
        </Button>
      </div>
    </form>
  );

  const visibilityPill = (
    <Button variant="unstyled"
      type="button"
      className={s.pillBtn}
      aria-pressed={isPublic}
      onClick={() => setIsPublic((v) => !v)}
      title={isPublic ? 'Listed in Public tables — tap to make private' : 'Only people with the code can join — tap to list publicly'}
    >
      {isPublic ? <GlobeIcon /> : <LockIcon />} {isPublic ? 'Public · listed below' : 'Private · code on create'}
    </Button>
  );

  const quick = (
    <section className={cn(s.quick, 'bg-chrome text-on-chrome [--on-chrome:255_255_255]')} aria-labelledby="cp-quick-title">
      <span className={s.quickFan} aria-hidden>
        <span style={{ transform: 'rotate(-12deg)' }}>
          <CpCard code="Kh" size="sm" />
        </span>
        <span style={{ transform: 'translateY(-4px)' }}>
          <CpCard code="As" size="sm" />
        </span>
        <span style={{ transform: 'rotate(12deg)' }}>
          <CpCard code="Qd" size="sm" />
        </span>
      </span>
      <span className={s.quickChip}>
        <ChipIcon /> No chips at risk
      </span>
      <h2 id="cp-quick-title" className={s.quickTitle}>
        Quick play vs bots
      </h2>
      <p className={s.quickSub}>A bot partner and two bot opponents. Double Sir, best of 5.</p>
      <div className={s.segDark} role="radiogroup" aria-label="Bot difficulty" style={{ margin: '16px 0 12px' }}>
        {BOT_DIFFICULTIES.map((d) => (
          <Button variant="unstyled" key={d} type="button" role="radio" aria-checked={difficulty === d} className={s.segItem} onClick={() => setDifficulty(d)}>
            {DIFFICULTY_LABEL[d]}
          </Button>
        ))}
      </div>
      <Button variant="unstyled" type="button" className={cn('btn-primary', s.btnBlock)} onClick={() => void create('quick')} disabled={busy !== null}>
        <PlayIcon /> {busy === 'quick' ? 'Dealing…' : 'Play now'}
      </Button>
    </section>
  );

  const join = (
    <section className={s.card} aria-labelledby="cp-join-title">
      <div className={s.cardHead} style={{ marginBottom: 12 }}>
        <h2 id="cp-join-title" className={s.cardTitle} style={{ fontSize: 17 }}>
          Join with code
        </h2>
        <span className={s.cardSub}>{CODE_LEN} characters</span>
      </div>
      <form onSubmit={onJoin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className={s.codeBoxes} role="group" aria-label="Room code">
          {code.map((ch, i) => (
            <input
              key={i}
              ref={(el) => {
                codeRefs.current[i] = el;
              }}
              className={s.codeBox}
              value={ch}
              onChange={(e) => setCodeAt(i, e.target.value)}
              onKeyDown={(e) => onCodeKey(i, e)}
              onFocus={(e) => e.currentTarget.select()}
              inputMode="numeric"
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              maxLength={i === 0 ? CODE_LEN : 1}
              aria-label={`Digit ${i + 1} of ${CODE_LEN}`}
            />
          ))}
        </div>
        {joinError ? (
          <p className={s.errorText} role="alert" style={{ margin: 0 }}>
            {joinError}
          </p>
        ) : null}
        <Button variant="unstyled" type="submit" className={cn('btn-ghost', s.btnBlock)} disabled={busy !== null}>
          {busy === 'join' ? 'Finding table…' : signedIn ? 'Join table' : 'Sign in to join'}
        </Button>
      </form>
    </section>
  );

  const statTiles = (st: CourtpieceStats | null) => (
    <div className={s.statsGrid}>
      <div className={s.statTile}>
        <span className={s.statLabel}>Matches</span>
        <span className={s.statValue}>{st ? st.matches : '—'}</span>
      </div>
      <div className={s.statTile}>
        <span className={s.statLabel}>Win rate</span>
        <span className={cn(s.statValue, s.statGood)}>{st ? (st.matches ? `${Math.round(st.winRate * 100)}%` : '—') : '—'}</span>
      </div>
      <div className={s.statTile}>
        <span className={s.statLabel}>Courts</span>
        <span className={cn(s.statValue, s.statGold)}>{st ? st.courts : '—'}</span>
      </div>
      <div className={s.statTile}>
        <span className={s.statLabel}>Tricks / deal</span>
        <span className={s.statValue}>{st ? (st.deals ? st.tricksPerDeal.toFixed(1) : '—') : '—'}</span>
      </div>
    </div>
  );

  const statsCard = (
    <section className={s.card} aria-labelledby="cp-stats-title">
      <div className={s.cardHead} style={{ marginBottom: 12 }}>
        <h2 id="cp-stats-title" className={s.cardTitle} style={{ fontSize: 17 }}>
          Your stats
        </h2>
        {signedIn ? (
          <Link href="/analysis/court-piece" className={s.textLink}>
            {narrow ? 'History' : 'Match history'}
          </Link>
        ) : null}
      </div>
      {signedIn ? (
        <>
          {statTiles(stats)}
          {stats?.bestPartner ? (
            <p className={s.bestPartner}>
              Best partner: <b>{stats.bestPartner.name}</b>
              {stats.bestPartner.isBot ? ' (bot)' : ''} · {Math.round(stats.bestPartner.winRate * 100)}% together
            </p>
          ) : stats && stats.matches === 0 ? (
            <p className={s.bestPartner}>Finish a match to start your record.</p>
          ) : statsError ? (
            <p className={s.bestPartner}>Stats are unavailable right now.</p>
          ) : null}
        </>
      ) : (
        <div className={s.statsLocked}>
          <div aria-hidden className={s.statsBlur}>
            {statTiles({ matches: 48, wins: 28, winRate: 0.58, courts: 6, deals: 300, tricks: 1920, tricksPerDeal: 6.4, bestPartner: null })}
          </div>
          <a className={s.statsLockPill} href={authHref('sign-in', '/court-piece')}>
            <LockIcon /> Sign in to track matches &amp; courts
          </a>
        </div>
      )}
    </section>
  );

  const publicTables = (
    <section className={cn(s.card, s.pubCard)} aria-labelledby="cp-pub-title">
      <div className={s.cardHead} style={{ marginBottom: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 id="cp-pub-title" className={s.cardTitle} style={{ fontSize: narrow ? 17 : 19 }}>
            {narrow ? 'Public tables' : 'Public Court Piece tables'}
          </h2>
          <span className={s.openSeatsPill}>
            <span className={s.dotTeal} /> {openSeats} open seat{openSeats === 1 ? '' : 's'}
          </span>
        </div>
        {!narrow ? (
          <div className={cn(s.seg, s.segSm)} role="radiogroup" aria-label="Filter public tables">
            {(['all', 'single_sir', 'double_sir'] as const).map((f) => (
              <Button variant="unstyled" key={f} type="button" role="radio" aria-checked={pubFilter === f} className={s.segItem} onClick={() => setPubFilter(f)}>
                {f === 'all' ? 'All' : variantLabel(f)}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
      {narrow ? (
        <div className={cn(s.seg, s.segSm)} role="radiogroup" aria-label="Filter public tables" style={{ marginBottom: 6 }}>
          {(['all', 'single_sir', 'double_sir'] as const).map((f) => (
            <Button variant="unstyled" key={f} type="button" role="radio" aria-checked={pubFilter === f} className={s.segItem} onClick={() => setPubFilter(f)}>
              {f === 'all' ? 'All' : variantLabel(f)}
            </Button>
          ))}
        </div>
      ) : null}
      {tables === null ? (
        <ul className={s.pubList} aria-busy="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className={cn(s.pubRow, s.pubSkeleton)} />
          ))}
        </ul>
      ) : shownTables.length === 0 ? (
        <div className={s.pubEmpty}>
          <b>No public tables right now.</b>
          <span>Host one and switch it to Public, or play bots while you wait.</span>
        </div>
      ) : (
        <ul className={s.pubList}>
          {shownTables.map((t) => {
            const full = t.seated >= 4 || t.status !== 'waiting';
            return (
              <li key={t.courtpieceId} className={s.pubRow}>
                <span className={s.pubIcon} aria-hidden>
                  <CardsIcon />
                </span>
                <span className={s.pubMain}>
                  <span className={s.pubName}>
                    {t.name}
                    {!narrow ? (
                      <span className={t.rulesVariant === 'double_sir' ? s.badgeGold : s.badgeLilac}>{variantLabel(t.rulesVariant)}</span>
                    ) : null}
                  </span>
                  <span className={s.pubMeta}>
                    {narrow ? `${variantLabel(t.rulesVariant)} · ${t.stakePerDeal > 0 ? formatChips(t.stakePerDeal) : 'no chips'} · ${t.seated}/4` : `${t.stakePerDeal > 0 ? `${formatChips(t.stakePerDeal)} chips a deal` : 'No chips'} · ${t.seated}/4 seated${t.status === 'playing' ? ' · playing' : ''}`}
                  </span>
                </span>
                {!narrow ? (
                  <span className={s.avatarStack} aria-label={`${t.seated} of 4 seated`}>
                    {t.seats.map((seat) =>
                      seat.name ? (
                        <span key={seat.seat} className={seat.team === 0 ? s.stackGold : s.stackTeal} title={seat.name}>
                          <PlayerAvatar avatarId={seat.avatarId ?? 0} avatarUrl={seat.avatarUrl ?? null} userId={null} size={26} />
                        </span>
                      ) : (
                        <span key={seat.seat} className={s.stackOpen} />
                      ),
                    )}
                  </span>
                ) : null}
                {full ? (
                  <Button variant="unstyled" type="button" className={cn('btn-ghost', s.btnSm, s.pubBtn)} onClick={() => openTable(t, true)}>
                    <EyeIcon /> Watch
                  </Button>
                ) : (
                  <Button variant="unstyled" type="button" className={cn('btn-ink', s.btnSm, s.pubBtn)} onClick={() => openTable(t, false)}>
                    {signedIn ? (
                      'Sit'
                    ) : (
                      <>
                        <LockIcon /> Sign in
                      </>
                    )}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  if (!authReady) {
    return (
      <div className={cn(s.root, s.hub, 'text-primary')} aria-busy="true">
        <div className={s.hubHead}>
          <h1 className={s.hubTitle}>Court Piece</h1>
        </div>
      </div>
    );
  }

  const switcher = (
    <nav className={cn(s.seg, s.gameSwitch)} aria-label="Card games">
      <Link href="/" className={s.segItem}>
        <ChipIcon /> Hold&apos;em
      </Link>
      <span className={s.segItem} aria-current="page" aria-pressed="true">
        <CardsIcon /> Court Piece
      </span>
    </nav>
  );

  return (
    <div className={cn(s.root, s.hub, 'text-primary')}>
      {narrow ? switcher : null}
      <header className={s.hubHead}>
        <div>
          <h1 className={s.hubTitle}>Court Piece</h1>
          <p className={s.hubSub}>
            {narrow
              ? 'Rang · 2 teams of 2 · partners sit opposite'
              : 'Rang · 4 players in 2 teams — partners sit opposite. Win 7 of 13 tricks to take the deal.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button variant="unstyled"
            type="button"
            className={narrow ? s.iconBtnLight : 'btn-ghost'}
            onClick={() => setHowOpen(true)}
            aria-label="How to play"
          >
            <HelpIcon /> {narrow ? null : 'How to play'}
          </Button>
          {!narrow ? switcher : null}
        </div>
      </header>

      {narrow ? (
        <div className={s.hubCol}>
          {quick}
          <section className={cn(s.card, s.hostRow)}>
            <span className={s.hostRowIcon} aria-hidden>
              <PlusCircleIcon />
            </span>
            <span style={{ flex: 1 }}>
              <b style={{ display: 'block' }}>Host a private table</b>
              <span className={s.cardSub}>Pick a partner, set variant &amp; stakes</span>
            </span>
            <Button variant="unstyled" type="button" className={cn('btn-ink', s.btnSm)} onClick={() => setHostSheet(true)}>
              Host
            </Button>
          </section>
          {join}
          {publicTables}
          {statsCard}
        </div>
      ) : (
        <>
          <div className={s.hubGrid}>
            <section className={s.card} aria-labelledby="cp-host-title">
              <div className={s.cardHead}>
                <div>
                  <h2 id="cp-host-title" className={s.cardTitle}>
                    Host a private table
                  </h2>
                  <p className={s.cardSub}>Pick your partner, invite two opponents (or bots) and set the rules.</p>
                </div>
                {visibilityPill}
              </div>
              {hostForm}
            </section>
            <div className={s.hubCol}>
              {quick}
              {join}
              {statsCard}
            </div>
          </div>
          {publicTables}
        </>
      )}

      <CpDialog open={narrow && hostSheet} onClose={() => setHostSheet(false)} labelledBy="cp-host-sheet-title">
        <div className={s.sheetHead}>
          <h2 id="cp-host-sheet-title" className={s.dialogTitle} style={{ fontSize: 20 }}>
            Host Court Piece
          </h2>
          {visibilityPill}
        </div>
        {hostForm}
      </CpDialog>
      <HowToPlayDialog open={howOpen} onClose={() => setHowOpen(false)} />
      <SignInGate
        open={gate !== null}
        onClose={() => setGate(null)}
        title={gate?.title ?? ''}
        next={gate?.next ?? '/court-piece'}
        summary={gate?.summary}
      />
    </div>
  );
}

/* ———————————————————— slot menu ———————————————————— */

type FriendLite = { userId: string; name: string; avatarId: number; avatarUrl?: string | null; online?: boolean };

function SlotMenu({
  friends,
  signedIn,
  loading,
  current,
  onPick,
  onClose,
}: {
  friends: FriendLite[];
  signedIn: boolean;
  loading: boolean;
  current: SlotFill;
  onPick: (fill: SlotFill) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  const list = friends
    .filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)) || a.name.localeCompare(b.name))
    .slice(0, 8);
  return (
    <div ref={ref} className={s.slotMenu} role="menu">
      <Button variant="unstyled" type="button" role="menuitemradio" aria-checked={current.kind === 'bot'} className={s.slotItem} onClick={() => onPick({ kind: 'bot' })}>
        <span className={s.slotItemIcon}>
          <BotIcon />
        </span>
        Add a bot
      </Button>
      <Button variant="unstyled" type="button" role="menuitemradio" aria-checked={current.kind === 'open'} className={s.slotItem} onClick={() => onPick({ kind: 'open' })}>
        <span className={s.slotItemIcon}>+</span>
        Leave open (anyone with the code)
      </Button>
      <div className={s.slotDivider}>Invite a friend</div>
      {!signedIn ? (
        <p className={s.slotNote}>Sign in to invite friends.</p>
      ) : loading ? (
        <p className={s.slotNote}>Loading friends…</p>
      ) : friends.length === 0 ? (
        <p className={s.slotNote}>
          No friends yet — <Link href="/friends">add some</Link> or share the code after you create the table.
        </p>
      ) : (
        <>
          {friends.length > 6 ? (
            <TextField variant="unstyled" className={s.slotSearch} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search friends" aria-label="Search friends" />
          ) : null}
          {list.map((f) => (
            <Button variant="unstyled"
              key={f.userId}
              type="button"
              role="menuitemradio"
              aria-checked={current.kind === 'friend' && current.userId === f.userId}
              className={s.slotItem}
              onClick={() => onPick({ kind: 'friend', userId: f.userId, name: f.name, avatarId: f.avatarId, avatarUrl: f.avatarUrl ?? null })}
            >
              <PlayerAvatar avatarId={f.avatarId} avatarUrl={f.avatarUrl ?? null} userId={f.userId} size={24} />
              <span style={{ flex: 1, textAlign: 'left' }}>{f.name}</span>
              {f.online ? <span className={s.onlineDot} aria-label="online" /> : null}
            </Button>
          ))}
        </>
      )}
    </div>
  );
}

/* ———————————————————— icons ———————————————————— */

function BotIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="4" y="8" width="16" height="12" rx="3" />
      <path d="M12 4v4M9 13h.01M15 13h.01M9 17h6" strokeLinecap="round" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="m7 4 13 8-13 8z" strokeLinejoin="round" />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" strokeLinecap="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
  );
}

function PlusCircleIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" strokeLinecap="round" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function ChipIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="10" fill="#c8102e" />
      <circle cx="12" cy="12" r="6" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="3 2.3" />
      <circle cx="12" cy="12" r="3" fill="#fff" />
    </svg>
  );
}

function CardsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="6" width="12" height="16" rx="2" transform="rotate(-8 9 14)" />
      <rect x="9" y="3" width="12" height="16" rx="2" />
      <path d="M15 9.5c-1.2-1.6-3 .2-1.5 1.7L15 12.6l1.5-1.4c1.5-1.5-.3-3.3-1.5-1.7Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
