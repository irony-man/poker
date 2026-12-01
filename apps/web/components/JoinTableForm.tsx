'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import {
  resolveContestInvite,
  resolveCourtpieceInvite,
  resolveInvite,
  resolveLudoInvite,
  resolveMemoryInvite,
  resolveSnakesInvite,
} from '@/lib/api';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { formatMoneyLabel } from '@/lib/currency';
import { homeStats, plural } from '@/lib/homeData';
import { useHomeLiveData } from '@/lib/useHomeData';

const BOXES = 6;

export function JoinTableForm({
  ensureSession,
  disabled,
  onError,
}: {
  ensureSession: () => Promise<{ sessionToken: string }>;
  disabled?: boolean;
  onError: (message: string | null) => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
  const { tables } = useHomeLiveData();
  const openSeats = useMemo(() => homeStats(tables, null).openSeats, [tables]);

  const code = invite.replace(/\D/g, '').slice(0, 8);
  const ready = /^\d{4,8}$/.test(code);
  const boxCount = Math.max(BOXES, code.length);

  function setCode(raw: string) {
    setInvite(raw.replace(/\D/g, '').slice(0, 8));
  }

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      const digits = text.replace(/\D/g, '').slice(0, 8);
      if (!digits) {
        onError('Clipboard has no room code.');
        return;
      }
      onError(null);
      setInvite(digits);
      inputRef.current?.focus();
    } catch {
      onError('Clipboard is unavailable. Type the code instead.');
    }
  }

  async function enterInvite() {
    enterMobileFullscreen();
    setBusy(true);
    onError(null);
    try {
      const session = await ensureSession();
      try {
        const t = await resolveInvite(code);
        router.push(`/table/${t.tableId}?invite=${t.inviteCode}`);
        return;
      } catch {
        /* not a poker table — try contest, then the other games */
      }
      try {
        const { contest } = await resolveContestInvite(code);
        const { registerContest } = await import('@/lib/api');
        await registerContest(contest.id, { sessionToken: session.sessionToken });
        router.push(`/contest/${contest.id}`);
        return;
      } catch {
        /* not a contest */
      }
      try {
        const board = await resolveLudoInvite(code);
        router.push(`/ludo/${board.ludoId}?invite=${board.inviteCode}`);
        return;
      } catch {
        /* not Ludo */
      }
      try {
        const board = await resolveSnakesInvite(code);
        router.push(`/snakes/${board.snakesId}?invite=${board.inviteCode}`);
        return;
      } catch {
        /* not Snakes */
      }
      try {
        const board = await resolveMemoryInvite(code);
        router.push(`/memory/${board.memoryId}?invite=${board.inviteCode}`);
        return;
      } catch {
        /* not Memory */
      }
      const board = await resolveCourtpieceInvite(code);
      router.push(`/court-piece/${board.courtpieceId}?invite=${board.inviteCode}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  const hint =
    code.length === 0
      ? 'Room codes are 6 digits. A custom code can be 4–8 digits.'
      : code.length < 6
        ? `${6 - code.length} more ${plural(6 - code.length, 'digit', 'digits')} for a standard code`
        : 'Ready to enter';

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void enterInvite();
        }}
        className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-5 rounded-[20px] border border-line bg-panel p-6 text-center shadow-elev-sm sm:p-10"
      >
        <span className="flex h-16 w-16 items-center justify-center rounded-[18px] bg-brand-soft text-sidebar">
          <ShellIcon name="lock" size={28} />
        </span>
        <div>
          <h2 className="font-display text-2xl font-bold text-primary">Enter room code</h2>
          <p className="mt-1 text-sm text-muted">Digits only. Most room codes are 6 digits.</p>
        </div>
        <div className="relative">
          <div className="flex flex-wrap justify-center gap-2" aria-hidden>
            {Array.from({ length: boxCount }, (_, i) => {
              const char = code[i] ?? '';
              const active = focused && i === code.length && i < 8;
              return (
                <span
                  key={i}
                  className={`flex h-[72px] w-12 items-center justify-center rounded-[14px] border-2 bg-panel font-display text-3xl font-bold text-primary sm:w-14 ${
                    char ? 'border-sidebar' : active ? 'border-sidebar shadow-elev-sm' : 'border-line-strong'
                  }`}
                >
                  {char || (active ? <span className="h-8 w-0.5 bg-sidebar" /> : null)}
                </span>
              );
            })}
          </div>
          <input
            ref={inputRef}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            aria-label="Room code"
            disabled={disabled || busy}
            className="absolute inset-0 cursor-text opacity-0"
          />
        </div>
        <button
          type="button"
          onClick={() => void paste()}
          disabled={disabled || busy}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-sidebar disabled:opacity-50"
        >
          <ShellIcon name="copy" size={16} />
          Paste from clipboard
        </button>
        <Button disabled={disabled || busy || !ready} type="submit" className="min-h-12 w-full">
          {busy ? 'Entering…' : 'Enter table'}
        </Button>
        <p className="text-xs text-muted">{hint}</p>
      </form>

      <aside className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-sidebar">
          <ShellIcon name="public" size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-primary">No code?</p>
          <p className="text-xs text-muted">
            {openSeats != null && openSeats > 0
              ? `${formatMoneyLabel(openSeats)} ${plural(openSeats, 'open seat', 'open seats')} on public tables`
              : openSeats === 0
                ? 'No open seats on public tables right now.'
                : 'Browse the public tables that are open right now.'}
          </p>
        </div>
        <Link href="/public" className="text-sm font-semibold text-sidebar underline-offset-4 hover:underline">
          Browse
        </Link>
      </aside>

      <ol className="surface-card grid gap-4 p-5 sm:grid-cols-3 sm:p-6">
        {[
          ['Get the code', 'Your host sees it on their table screen'],
          ['Enter it here', '6 digits, and the next box fills as you type'],
          ['Take a seat', 'Buy in and you are dealt into the next hand'],
        ].map(([title, body], i) => (
          <li key={title} className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sidebar font-display font-bold text-on-chrome">
              {i + 1}
            </span>
            <span>
              <span className="block text-sm font-bold text-primary">{title}</span>
              <span className="block text-xs text-muted">{body}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
