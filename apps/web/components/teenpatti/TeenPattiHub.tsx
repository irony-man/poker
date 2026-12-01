'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { chaalLimitFor } from '@poker/teenpatti-engine';
import { PlayingCard } from '@/components/PlayingCard';
import { createTeenpatti, resolveTeenpattiInvite } from '@/lib/api/teenpatti';
import { authHref, currentPathWithQuery } from '@/lib/authRedirect';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { useLobbySession } from '@/lib/useLobbySession';

const BOOTS = [
  { name: 'Starter', boot: 10 },
  { name: 'Easy', boot: 20 },
  { name: 'Classic', boot: 50, star: true },
  { name: 'High', boot: 100 },
] as const;

type HubBoot = (typeof BOOTS)[number]['boot'];

const STEPS = [
  { title: 'Boot and 3 cards', body: 'Everyone antes the boot, then gets 3 cards face down.' },
  { title: 'Blind', body: 'Bet without looking: 1× the current stake. A raise is 2×.' },
  { title: 'Seen (chaal)', body: 'Look first, then bet 2× the stake. A raise is 4×.' },
  { title: 'Pack', body: 'Fold. You lose what you have already put in.' },
  { title: 'Side-show', body: 'A seen player asks the last seen player to compare in private. The weaker hand packs.' },
  { title: 'Show', body: 'When 2 players are left, pay to show. The best hand takes the pot.' },
] as const;

const RANKS = [
  { name: 'Trail', chance: '0.24%', cards: ['As', 'Ah', 'Ad'] },
  { name: 'Pure sequence', chance: '0.22%', cards: ['Qh', 'Kh', 'Ah'] },
  { name: 'Sequence', chance: '3.26%', cards: ['4c', '5d', '6s'] },
  { name: 'Color', chance: '4.96%', cards: ['Ac', '9c', '4c'] },
  { name: 'Pair', chance: '16.94%', cards: ['Ks', 'Kh', '7d'] },
  { name: 'High card', chance: '74.39%', cards: ['Ad', 'Jc', '8s'] },
] as const;

function chips(n: number): string {
  return n.toLocaleString('en-US');
}

function roomName(name: string): string {
  const trimmed = name.trim() || 'Player';
  const titled = `${trimmed}'s Teen Patti`;
  return titled.length <= 64 ? titled : trimmed.slice(0, 64);
}

export function TeenPattiHub() {
  const router = useRouter();
  const { authReady, signedIn, ensureSession } = useLobbySession();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');

  async function openRoom(boot: HubBoot) {
    if (busy) return;
    enterMobileFullscreen();
    setBusy(`boot-${boot}`);
    setError(null);
    try {
      const session = await ensureSession();
      const room = await createTeenpatti(
        {
          name: roomName(session.name),
          boot,
          botCount: 5,
          botDifficulty: 'medium',
        },
        session.sessionToken,
      );
      router.push(
        `/teen-patti/${room.teenpattiId}?invite=${encodeURIComponent(room.inviteCode)}`,
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'Sign in required') return;
      setError(err instanceof Error ? err.message : 'Could not open the table');
    } finally {
      setBusy(null);
    }
  }

  async function onJoin(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = code.trim();
    if (!/^\d{4,8}$/.test(trimmed)) {
      setError('Room code must be 4–8 digits');
      return;
    }
    if (busy) return;
    enterMobileFullscreen();
    setBusy('join');
    setError(null);
    try {
      await ensureSession();
      const room = await resolveTeenpattiInvite(trimmed);
      router.push(
        `/teen-patti/${room.teenpattiId}?invite=${encodeURIComponent(room.inviteCode || trimmed)}`,
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'Sign in required') return;
      setError(err instanceof Error ? err.message : 'Invite not found');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-primary">Teen Patti</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">
            3 cards, 3–6 players, play blind or seen. Play money only. Practice chips stay on the table.
          </p>
        </div>
        <Link href="/teen-patti/how-to-play" className="text-sm font-semibold text-brass">
          How to play
        </Link>
      </header>

      <section className="rounded-[28px] bg-chrome p-5 text-on-chrome [--on-chrome:255_255_255] sm:p-6">
        <p className="text-xs font-bold uppercase tracking-wide text-brass">No chips at risk</p>
        <h2 className="mt-1 font-display text-2xl font-bold">Quick play vs bots</h2>
        <p className="mt-1 max-w-lg text-sm text-on-chrome/80">
          {signedIn
            ? '5 bots, boot 50, on a server table. Practice chips stay on the table. Your wallet is not used.'
            : '5 bots, boot 50, on this device. Sign in to host a table and share a room code. Your wallet is not used.'}
        </p>
        <div className="mt-4">
          {!authReady ? (
            <p className="text-sm text-on-chrome/70">Loading…</p>
          ) : signedIn ? (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void openRoom(50)}
              className="inline-flex min-h-11 items-center rounded-xl bg-brass px-5 text-sm font-bold text-sidebar disabled:opacity-60"
            >
              {busy === 'boot-50' ? 'Opening…' : 'Play now'}
            </button>
          ) : (
            <Link
              href="/teen-patti/play?boot=50"
              className="inline-flex min-h-11 items-center rounded-xl bg-brass px-5 text-sm font-bold text-sidebar"
            >
              Play now
            </Link>
          )}
        </div>
      </section>

      {error ? (
        <p className="rounded-2xl border border-danger/40 bg-page px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <section>
        <h2 className="font-display text-xl font-bold text-primary">Pick a boot</h2>
        <p className="mt-1 text-sm text-muted">
          {signedIn
            ? 'The boot is the entry each player puts in the pot before the deal. Each boot opens a server table with 5 bots.'
            : 'The boot is the entry each player puts in the pot before the deal. Each boot opens a practice table on this device with 5 bots.'}
        </p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BOOTS.map((row) => (
            <li key={row.boot} className="rounded-2xl border border-line bg-page p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-primary">{row.name}</p>
                {'star' in row && row.star ? (
                  <span className="text-brass" aria-hidden>
                    ★
                  </span>
                ) : null}
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-primary">{chips(row.boot)}</p>
              <p className="text-xs text-muted">Boot · chaal limit {chips(chaalLimitFor(row.boot))}</p>
              {!authReady ? (
                <p className="mt-3 text-sm text-muted">Loading…</p>
              ) : signedIn ? (
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => void openRoom(row.boot)}
                  className="mt-3 inline-flex min-h-10 items-center text-sm font-bold text-brass disabled:opacity-60"
                >
                  {busy === `boot-${row.boot}` ? 'Opening…' : `Play ${chips(row.boot)}`}
                </button>
              ) : (
                <Link
                  href={`/teen-patti/play?boot=${row.boot}`}
                  className="mt-3 inline-flex min-h-10 items-center text-sm font-bold text-brass"
                >
                  Play {chips(row.boot)}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-[28px] border border-line bg-page p-5">
        <h2 className="font-display text-xl font-bold text-primary">Join with a room code</h2>
        {authReady && signedIn ? (
          <form onSubmit={(e) => void onJoin(e)} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block flex-1 text-sm text-muted">
              4–8 digits from the host
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                pattern="\d{4,8}"
                aria-label="Room code"
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-page px-3 font-mono tracking-[0.2em] text-sm text-primary"
              />
            </label>
            <button
              type="submit"
              disabled={Boolean(busy)}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brass px-5 text-sm font-bold text-sidebar disabled:opacity-60"
            >
              {busy === 'join' ? 'Joining…' : 'Join table'}
            </button>
          </form>
        ) : (
          <p className="mt-2 text-sm text-muted">
            {authReady ? (
              <>
                Sign in to join a table with a room code. Practice on this device stays local.{' '}
                <Link href={authHref('sign-in', currentPathWithQuery())} className="font-semibold text-brass">
                  Sign in
                </Link>
              </>
            ) : (
              'Loading…'
            )}
          </p>
        )}
      </section>

      <section className="rounded-[28px] border border-line bg-page p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-primary">How a hand works</h2>
          <Link href="/teen-patti/how-to-play" className="text-sm font-semibold text-brass">
            Full rules and rankings
          </Link>
        </div>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-2xl border border-line bg-page p-3">
              <p className="text-xs font-bold text-brass">{index + 1}</p>
              <p className="font-semibold text-primary">{step.title}</p>
              <p className="mt-1 text-sm text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-primary">Hand rankings</h2>
        <p className="mt-1 text-sm text-muted">High to low. Suits are never ranked.</p>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {RANKS.map((rank, index) => (
            <li key={rank.name} className="flex items-center gap-3 rounded-2xl border border-line bg-page p-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sidebar text-xs font-bold text-on-chrome [--on-chrome:255_255_255]">
                {index + 1}
              </span>
              <span className="flex gap-1" aria-hidden>
                {rank.cards.map((card) => (
                  <PlayingCard key={card} code={card} size="xs" />
                ))}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-primary">{rank.name}</span>
                <span className="block text-xs text-muted">{rank.chance}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
