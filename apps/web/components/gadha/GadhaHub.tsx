'use client';

import { createDeal, type BotLevel } from '@poker/gadha-engine';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { isGameVisible } from '@poker/protocol';
import { ShellIcon } from '@/components/ShellIcon';
import { useGameCatalog } from '@/lib/useLobbyNav';
import { Button } from '@/components/ui/Button';
import { RoomCodeInput } from '@/components/ui/RoomCodeInput';
import { GadhaRules } from '@/components/gadha/GadhaRules';
import { createGadha, resolveGadhaInvite } from '@/lib/api/gadha';
import { gadhaLadanGame } from '@/lib/gadhaLadan/descriptor';
import { newLocalId, saveGadhaGame } from '@/lib/gadhaLadan/localGame';
import { readGadhaStats, type GadhaStats } from '@/lib/gadhaLadan/stats';
import { useLobbySession } from '@/lib/useLobbySession';

const LEVELS: { id: BotLevel; label: string; hint: string }[] = [
  { id: 'easy', label: 'Easy', hint: 'Plays a legal card at random.' },
  { id: 'medium', label: 'Medium', hint: 'Leads low and dumps high cards on a thulla.' },
  { id: 'hard', label: 'Hard', hint: 'Counts remaining cards and known voids.' },
  { id: 'mixed', label: 'Mixed', hint: 'West is Easy, North is Medium, East is Hard.' },
];

const BOT_COUNTS = [0, 1, 2, 3] as const;

export function GadhaHub() {
  const router = useRouter();
  const courtPieceVisible = isGameVisible(useGameCatalog(), 'court-piece');
  const { authReady, signedIn, ensureSession } = useLobbySession();
  const [level, setLevel] = useState<BotLevel>('mixed');
  const [botCount, setBotCount] = useState(0);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'open' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [stats, setStats] = useState<GadhaStats | null>(null);

  useEffect(() => {
    setStats(readGadhaStats());
  }, []);

  function playLocal() {
    const id = newLocalId();
    saveGadhaGame({
      id,
      botLevel: level,
      state: createDeal({ botLevel: level }),
      statsRecorded: false,
    });
    router.push(`/gadha-ladan/${id}`);
  }

  async function openTable() {
    setBusy('open');
    setError(null);
    try {
      const session = await ensureSession();
      const table = await createGadha(
        {
          name: `${session.name}'s Gadha Ladan`,
          botCount,
          botLevel: level,
        },
        session.sessionToken,
      );
      const invite = table.inviteCode ? `?invite=${encodeURIComponent(table.inviteCode)}` : '';
      router.push(`/gadha-ladan/${table.gadhaId}${invite}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not open a table';
      if (message !== 'Sign in required') setError(message);
    } finally {
      setBusy(null);
    }
  }

  async function joinWithCode(event: FormEvent) {
    event.preventDefault();
    const roomCode = code.trim();
    if (!/^\d{4,8}$/.test(roomCode)) {
      setError('Room code is 4–8 digits');
      return;
    }
    setBusy('join');
    setError(null);
    try {
      const table = await resolveGadhaInvite(roomCode);
      router.push(`/gadha-ladan/${table.gadhaId}?invite=${encodeURIComponent(table.inviteCode || roomCode)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite not found');
    } finally {
      setBusy(null);
    }
  }

  const chosen = LEVELS.find((item) => item.id === level) ?? LEVELS[3]!;

  return (
    <LobbyPageShell
      title="Gadha Ladan"
      subtitle="Bhabhi / Thulla. The ace of spades leads. The last player holding cards is the Gadha."
      requireAuth={false}
      signedIn={signedIn}
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex max-w-full flex-wrap rounded-full bg-brand-soft p-1" role="group" aria-label="Game">
          <Link href="/" className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold text-primary">
            <ShellIcon name="cards" size={16} />
            Hold&apos;em
          </Link>
          {courtPieceVisible ? (
            <Link href="/court-piece" className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold text-primary">
              <ShellIcon name="cards" size={16} />
              Court Piece
            </Link>
          ) : null}
          <span className="inline-flex items-center gap-2 rounded-full bg-sidebar px-3.5 py-2 text-sm font-semibold text-on-chrome">
            <ShellIcon name="cards" size={16} />
            Gadha Ladan
          </span>
        </div>
      </div>

      <section
        className="rounded-3xl bg-chrome p-5 text-on-chrome sm:p-6"
        style={{ ['--on-chrome' as string]: '255 255 255' }}
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-brass">Free play</p>
        <h2 className="mt-1 text-2xl font-semibold">
          {!authReady ? 'Gadha Ladan' : signedIn ? 'Sit with friends' : 'You and three bots'}
        </h2>
        <p className="mt-2 max-w-xl text-sm text-on-chrome/80">
          {!authReady
            ? 'Loading…'
            : signedIn
              ? 'Open a table and share the room code. No chips are spent. Signed-out practice still stays in this browser.'
              : 'The deal stays in this browser. There is no room code and no wallet. Sign in when you want friends to sit with you.'}
        </p>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Bot level">
          {LEVELS.map((item) => (
            <Button variant="unstyled"
              key={item.id}
              type="button"
              aria-pressed={level === item.id}
              className={
                level === item.id
                  ? 'rounded-full bg-brass px-3.5 py-2 text-sm font-semibold text-[rgb(var(--accent-ink))]'
                  : 'rounded-full bg-white/10 px-3.5 py-2 text-sm font-semibold text-on-chrome'
              }
              onClick={() => setLevel(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <p className="mt-3 text-sm text-on-chrome/80">{chosen.hint}</p>
        {authReady && signedIn ? (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-on-chrome/70">Bots</p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Bot count">
              {BOT_COUNTS.map((count) => (
                <Button variant="unstyled"
                  key={count}
                  type="button"
                  aria-pressed={botCount === count}
                  className={
                    botCount === count
                      ? 'rounded-full bg-brass px-3.5 py-2 text-sm font-semibold text-[rgb(var(--accent-ink))]'
                      : 'rounded-full bg-white/10 px-3.5 py-2 text-sm font-semibold text-on-chrome'
                  }
                  onClick={() => setBotCount(count)}
                >
                  {count === 0 ? 'None' : count}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        <div className="mt-5 flex flex-wrap gap-2">
          {!authReady ? null : signedIn ? (
            <Button onClick={() => void openTable()} disabled={busy !== null}>
              {busy === 'open' ? 'Opening…' : 'Open a table'}
            </Button>
          ) : (
            <Button onClick={playLocal} disabled={busy !== null}>
              Play vs bots
            </Button>
          )}
          <Button variant="chrome" onClick={() => setRulesOpen(true)}>
            How to play
          </Button>
        </div>
      </section>
      {authReady && signedIn ? (
        <form className="mt-4 max-w-md rounded-2xl border border-line bg-panel p-4" onSubmit={(event) => void joinWithCode(event)}>
          <RoomCodeInput
            label="Room code"
            value={code}
            onChange={setCode}
            disabled={busy !== null}
            help="Join a table a friend already opened."
          />
          <Button type="submit" className="mt-3" disabled={busy !== null || !/^\d{4,8}$/.test(code)}>
            {busy === 'join' ? 'Joining…' : 'Join with code'}
          </Button>
        </form>
      ) : null}

      <section className="mt-4 rounded-2xl border border-line bg-panel p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Public tables</h2>
        <p className="mt-2 text-sm text-muted">No public tables.</p>
      </section>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">On this device</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted">Games</dt>
              <dd className="text-lg font-semibold text-primary">{stats?.games ?? 0}</dd>
            </div>
            <div>
              <dt className="text-muted">Safe finishes</dt>
              <dd className="text-lg font-semibold text-primary">{stats?.safeFinishes ?? 0}</dd>
            </div>
            <div>
              <dt className="text-muted">Times you were Gadha</dt>
              <dd className="text-lg font-semibold text-primary">{stats?.timesGadha ?? 0}</dd>
            </div>
            <div>
              <dt className="text-muted">Safe streak</dt>
              <dd className="text-lg font-semibold text-primary">{stats?.streak ?? 0}</dd>
            </div>
          </dl>
        </section>
        <section className="rounded-2xl border border-line bg-panel p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">The deal</h2>
          <ol className="mt-3 space-y-2 text-sm text-primary">
            {gadhaLadanGame.rules.map((line, index) => (
              <li key={line}>
                <span className="mr-2 font-semibold text-brass">{index + 1}</span>
                {line}
              </li>
            ))}
          </ol>
        </section>
      </div>
      <GadhaRules open={rulesOpen} onClose={() => setRulesOpen(false)} botLevel={level} />
    </LobbyPageShell>
  );
}
