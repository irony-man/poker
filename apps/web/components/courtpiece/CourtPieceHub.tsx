'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { CourtpieceRulesVariant } from '@poker/protocol';
import { FriendInvitePicker } from '@/components/FriendInvitePicker';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { createCourtpiece, resolveCourtpieceInvite } from '@/lib/api';
import { cn } from '@/lib/cn';
import { RULES_VARIANTS, VARIANT_META, variantLabel } from '@/lib/courtpieceUi';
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
  const narrow = useNarrow();

  const [variant, setVariant] = useState<CourtpieceRulesVariant>('classic');
  const [botCount, setBotCount] = useState(0);
  const [roomCode, setRoomCode] = useState('');
  const [inviteFriendIds, setInviteFriendIds] = useState<string[]>([]);
  const [quickVariant, setQuickVariant] = useState<CourtpieceRulesVariant>('classic');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState<'host' | 'quick' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [howOpen, setHowOpen] = useState(false);
  const [hostSheet, setHostSheet] = useState(false);
  const [gate, setGate] = useState<Gate>(null);

  const maxFriendInvites = Math.max(0, 3 - botCount);

  useEffect(() => {
    if (search.get('host') === '1') setHostSheet(true);
    if (search.get('help') === '1') setHowOpen(true);
  }, [search]);

  useEffect(() => {
    if (inviteFriendIds.length > maxFriendInvites) setInviteFriendIds((ids) => ids.slice(0, maxFriendInvites));
  }, [inviteFriendIds.length, maxFriendInvites]);

  const hostSummary = `${variantLabel(variant)} · first to 7 deals · ${
    botCount === 0 ? 'no bots' : `${botCount} bot${botCount === 1 ? '' : 's'}`
  }`;

  async function create(kind: 'host' | 'quick') {
    if (!signedIn) {
      setGate(
        kind === 'host'
          ? { title: 'Sign in to host a table', next: '/court-piece?host=1', summary: `Court Piece · ${hostSummary}` }
          : { title: 'Sign in to play vs bots', next: '/court-piece', summary: `Court Piece · ${variantLabel(quickVariant)} vs 3 bots` },
      );
      return;
    }
    enterMobileFullscreen();
    setBusy(kind);
    setError(null);
    try {
      const code = roomCode.trim();
      if (kind === 'host' && code && !/^\d{4,8}$/.test(code)) {
        setError('Room code must be 4–8 digits');
        setBusy(null);
        return;
      }
      const session = await ensureSession();
      const board = await createCourtpiece(
        kind === 'quick'
          ? { name: `${session.name}'s Court Piece`, rulesVariant: quickVariant, botCount: 3, inviteFriendIds: [] }
          : {
              name: `${session.name}'s Court Piece`,
              rulesVariant: variant,
              botCount,
              ...(code ? { inviteCode: code } : {}),
              inviteFriendIds,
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
    const code = joinCode.trim();
    if (!signedIn) {
      setGate({ title: 'Sign in to join', next: '/court-piece', summary: code ? `Join table ${code}` : undefined });
      return;
    }
    if (!/^\d{4,8}$/.test(code)) {
      setJoinError('Enter the 4–8 digit room code');
      return;
    }
    setBusy('join');
    setJoinError(null);
    try {
      const board = await resolveCourtpieceInvite(code);
      router.push(tablePath(board.courtpieceId, board.inviteCode));
    } catch {
      setJoinError('No Court Piece table with that code');
      setBusy(null);
    }
  }

  const hostForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void create('host');
      }}
    >
      <div className={s.hostBody}>
        <div>
          <p className={s.fieldLabel} style={{ marginTop: 0, textAlign: 'center' }}>
            Teams · partners sit opposite
          </p>
          <div className={s.teamsDiagram}>
            <span />
            <MiniSeat label={botCount >= 2 ? 'Bot' : 'Partner'} sub={botCount >= 2 ? 'Gold · bot' : 'Invite · Gold'} team="gold" open={botCount < 2} />
            <span />
            <MiniSeat label={botCount >= 1 ? 'Bot' : 'Opponent'} sub={botCount >= 1 ? 'Teal · bot' : 'Invite · Teal'} team="teal" open={botCount < 1} />
            <span className={s.miniTable} aria-hidden />
            <MiniSeat label={botCount >= 3 ? 'Bot' : 'Opponent'} sub={botCount >= 3 ? 'Teal · bot' : 'Invite · Teal'} team="teal" open={botCount < 3} />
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
        <div>
          <p className={s.fieldLabel} style={{ marginTop: 0 }}>
            Variant
          </p>
          <div className={s.variantList} role="radiogroup" aria-label="Variant">
            {RULES_VARIANTS.map((v) => (
              <button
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
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className={s.fieldLabel}>Starting bots</p>
      <div className={s.seg} role="radiogroup" aria-label="Starting bots">
        {[0, 1, 2, 3].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={botCount === n} className={s.segItem} onClick={() => setBotCount(n)}>
            {n === 0 ? 'No bots' : `${n} bot${n === 1 ? '' : 's'}`}
          </button>
        ))}
      </div>

      {signedIn ? (
        <details className={s.details}>
          <summary>Room code &amp; invite friends</summary>
          <p className={s.fieldLabel}>Room code (optional)</p>
          <input
            className={s.codeInput}
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
            inputMode="numeric"
            placeholder="Auto · or 4–8 digits"
            aria-label="Room code (optional)"
            autoComplete="off"
          />
          <div style={{ marginTop: 12 }}>
            <FriendInvitePicker
              sessionToken={sessionToken}
              selectedIds={inviteFriendIds}
              onChange={setInviteFriendIds}
              disabled={busy !== null}
              maxSelect={maxFriendInvites}
              title="Invite friends"
              help={maxFriendInvites === 0 ? 'Free a seat (fewer bots) to invite friends.' : 'They get a Court Piece invite in Friends.'}
            />
          </div>
        </details>
      ) : null}

      {error ? (
        <p className={s.errorText} role="alert">
          {error}
        </p>
      ) : null}
      <div className={s.hostFoot}>
        <span className={s.summary}>
          <b>{variantLabel(variant)}</b> · first to 7 deals · no stakes
        </span>
        <button type="submit" className={s.btnPrimary} disabled={busy !== null}>
          {busy === 'host'
            ? 'Creating…'
            : !signedIn
              ? 'Sign in to create table'
              : inviteFriendIds.length > 0
                ? `Create table · invite ${inviteFriendIds.length}`
                : 'Create table'}
        </button>
      </div>
    </form>
  );

  const quick = (
    <section className={s.quick} aria-labelledby="cp-quick-title">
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
      <span className={s.quickChip}>No chips at risk</span>
      <h2 id="cp-quick-title" className={s.quickTitle}>
        Quick play vs bots
      </h2>
      <p className={s.quickSub}>A bot partner and two bot opponents. First to 7 deals.</p>
      <div className={s.segDark} role="radiogroup" aria-label="Quick play variant" style={{ margin: '16px 0 12px' }}>
        {RULES_VARIANTS.map((v) => (
          <button key={v} type="button" role="radio" aria-checked={quickVariant === v} className={s.segItem} onClick={() => setQuickVariant(v)}>
            {VARIANT_META[v].short}
          </button>
        ))}
      </div>
      <button type="button" className={cn(s.btnAccent, s.btnBlock)} onClick={() => void create('quick')} disabled={busy !== null}>
        <PlayIcon /> {busy === 'quick' ? 'Dealing…' : 'Play now'}
      </button>
    </section>
  );

  const join = (
    <section className={s.card} aria-labelledby="cp-join-title">
      <div className={s.cardHead} style={{ marginBottom: 12 }}>
        <h2 id="cp-join-title" className={s.cardTitle} style={{ fontSize: 17 }}>
          Join with code
        </h2>
        <span className={s.cardSub}>4–8 digits</span>
      </div>
      <form onSubmit={onJoin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input
          className={s.codeInput}
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
          inputMode="numeric"
          placeholder="Room code"
          aria-label="Room code"
          autoComplete="off"
        />
        {joinError ? (
          <p className={s.errorText} role="alert" style={{ margin: 0 }}>
            {joinError}
          </p>
        ) : null}
        <button type="submit" className={cn(s.btnSecondary, s.btnBlock)} disabled={busy !== null}>
          {busy === 'join' ? 'Finding table…' : signedIn ? 'Join table' : 'Sign in to join'}
        </button>
      </form>
    </section>
  );

  const basics = (
    <section className={s.card} aria-labelledby="cp-basics-title">
      <div className={s.cardHead} style={{ marginBottom: 12 }}>
        <h2 id="cp-basics-title" className={s.cardTitle} style={{ fontSize: 17 }}>
          The basics
        </h2>
        <button type="button" className={cn(s.btnSecondary, s.btnSm)} onClick={() => setHowOpen(true)}>
          Full rules
        </button>
      </div>
      <ol className={s.rulesList}>
        <li>
          <span className={s.stepNum}>1</span>
          <span>One player calls trump (rang) after seeing their cards.</span>
        </li>
        <li>
          <span className={s.stepNum}>2</span>
          <span>Follow the suit led if you can; otherwise cut with trump.</span>
        </li>
        <li>
          <span className={s.stepNum}>3</span>
          <span>7 of 13 tricks takes the deal. All 13 is a Court!</span>
        </li>
      </ol>
    </section>
  );

  if (!authReady) {
    return (
      <div className={cn(s.root, s.hub)} aria-busy="true">
        <div className={s.hubHead}>
          <h1 className={s.hubTitle}>Court Piece</h1>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(s.root, s.hub)}>
      <header className={s.hubHead}>
        <div>
          <h1 className={s.hubTitle}>Court Piece</h1>
          <p className={s.hubSub}>Rang · 4 players in 2 teams — partners sit opposite. Win 7 of 13 tricks to take the deal.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className={s.btnSecondary} onClick={() => setHowOpen(true)}>
            <HelpIcon /> How to play
          </button>
          {!narrow ? (
            <nav className={s.seg} aria-label="Games">
              <Link href="/" className={s.segItem} style={{ display: 'inline-flex', alignItems: 'center' }}>
                Hold&apos;em
              </Link>
              <span className={s.segItem} aria-current="page" aria-pressed="true" style={{ display: 'inline-flex', alignItems: 'center' }}>
                Court Piece
              </span>
              <Link href="/games" className={s.segItem} style={{ display: 'inline-flex', alignItems: 'center' }}>
                All games
              </Link>
            </nav>
          ) : null}
        </div>
      </header>

      {!signedIn ? (
        <div className={s.card} style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', background: '#f3d98f', borderColor: '#e8c15a' }}>
          <span style={{ fontSize: 14 }}>
            <b>Sign in to sit down.</b> Court Piece tables are free — play money only.
          </span>
          <span style={{ display: 'flex', gap: 8 }}>
            <a className={cn(s.btnPrimary, s.btnSm)} href={`/sign-up?next=${encodeURIComponent('/court-piece')}`}>
              Create free account
            </a>
            <a className={cn(s.btnSecondary, s.btnSm)} href={`/sign-in?next=${encodeURIComponent('/court-piece')}`}>
              Sign in
            </a>
          </span>
        </div>
      ) : null}

      {narrow ? (
        <div className={s.hubCol}>
          {quick}
          <section className={s.card} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className={s.gateIcon} style={{ background: 'var(--cp-subtle)', color: 'var(--cp-ink)' }} aria-hidden>
              +
            </span>
            <span style={{ flex: 1 }}>
              <b style={{ display: 'block' }}>Host a private table</b>
              <span className={s.cardSub}>Pick a variant, add bots, invite friends</span>
            </span>
            <button type="button" className={cn(s.btnPrimary, s.btnSm)} onClick={() => setHostSheet(true)}>
              Host
            </button>
          </section>
          {join}
          {basics}
        </div>
      ) : (
        <div className={s.hubGrid}>
          <section className={s.card} aria-labelledby="cp-host-title">
            <div className={s.cardHead}>
              <div>
                <h2 id="cp-host-title" className={s.cardTitle}>
                  Host a private table
                </h2>
                <p className={s.cardSub}>Pick a variant, invite friends (or add bots) and share the code.</p>
              </div>
              <span className={s.pill}>
                <LockIcon /> Private · code on create
              </span>
            </div>
            {hostForm}
          </section>
          <div className={s.hubCol}>
            {quick}
            {join}
            {basics}
          </div>
        </div>
      )}

      <CpDialog open={narrow && hostSheet} onClose={() => setHostSheet(false)} labelledBy="cp-host-sheet-title">
        <h2 id="cp-host-sheet-title" className={s.dialogTitle} style={{ fontSize: 20 }}>
          Host a private table
        </h2>
        <p className={s.dialogSub} style={{ marginBottom: 14 }}>
          Partners sit opposite. Bots fill any seat you leave open.
        </p>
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

function MiniSeat({ label, sub, team, open }: { label: string; sub: string; team: 'gold' | 'teal'; open: boolean }) {
  return (
    <span className={s.miniSeat}>
      <span className={open ? s.miniAvatarOpen : team === 'gold' ? s.miniAvatarGold : s.miniAvatarTeal} aria-hidden>
        {open ? '+' : <BotIcon />}
      </span>
      <span className={s.miniSeatName}>{label}</span>
      <span className={s.miniSeatSub}>{sub}</span>
    </span>
  );
}

function BotIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1e0536" strokeWidth="2" aria-hidden>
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
