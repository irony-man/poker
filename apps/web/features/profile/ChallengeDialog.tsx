'use client';

import { useId, useState } from 'react';
import { STAKE_PRESETS, validateStakes } from '@poker/protocol';
import { ShellIcon } from '@/components/ShellIcon';
import { Button, Modal, TextField } from '@/components/ui';
import { StakeCards } from '@/features/play/StakeCards';
import { challengeFriend } from '@/lib/api';
import { useToastOnMessage } from '@/lib/useToastOnMessage';

const TURN_MS = [15_000, 20_000, 30_000] as const;

export function ChallengeDialog({
  open,
  username,
  friendUserId,
  sessionToken,
  canSend,
  onClose,
  onSent,
}: {
  open: boolean;
  username: string;
  friendUserId: string;
  sessionToken: string;
  /** Server only accepts a challenge between friends. */
  canSend: boolean;
  onClose: () => void;
  onSent: (result: { challengeId: string; tableId: string }) => void;
}) {
  const titleId = useId();
  const [stakeId, setStakeId] = useState<string>('low');
  const [custom, setCustom] = useState(false);
  const [buyInText, setBuyInText] = useState('1000');
  const [turnTimeMs, setTurnTimeMs] = useState<number>(20_000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);

  if (!open) return null;

  const stake = STAKE_PRESETS.find((item) => item.id === stakeId) ?? STAKE_PRESETS[1]!;
  const buyIn = custom ? Math.floor(Number(buyInText)) : stake.buyIn;

  const send = async () => {
    if (!canSend || busy) return;
    const stakeError = validateStakes(stake.smallBlind, stake.bigBlind, buyIn);
    if (stakeError) {
      setError(stakeError);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await challengeFriend(friendUserId, {
        sessionToken,
        silent: true,
        smallBlind: stake.smallBlind,
        bigBlind: stake.bigBlind,
        buyIn,
        turnTimeMs,
      });
      onSent({ challengeId: result.challengeId, tableId: result.tableId });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send challenge');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      size="lg"
      overlayClassName="lobby-paper"
      panelClassName="surface-card"
      contentClassName="p-6 sm:p-7"
    >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="font-display text-2xl font-bold text-primary">
              Challenge {username}
            </h2>
            <p className="mt-1 text-sm text-muted">Heads-up No-Limit Hold&apos;em. Play chips only.</p>
          </div>
          <Button variant="close" type="button" onClick={onClose} aria-label="Close">
            <ShellIcon name="close" size={18} />
          </Button>
        </div>

        <fieldset className="mt-5">
          <legend className="text-xs font-bold uppercase tracking-wide text-caption">Blinds</legend>
          <div className="mt-2">
            <StakeCards selected={stakeId} onSelect={setStakeId} />
          </div>
        </fieldset>

        <fieldset className="mt-4">
          <legend className="text-xs font-bold uppercase tracking-wide text-caption">Buy-in (each)</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              variant={!custom ? 'filterSelected' : 'filter'}
              type="button"
              className="h-11 px-4"
              onClick={() => setCustom(false)}
            >
              {stake.buyIn.toLocaleString('en-US')}
            </Button>
            <Button variant={custom ? 'filterSelected' : 'filter'} type="button" className="h-11 px-4" onClick={() => setCustom(true)}>
              Custom
            </Button>
            {custom ? (
              <TextField
                variant="unstyled"
                inputMode="numeric"
                value={buyInText}
                onChange={(event) => setBuyInText(event.target.value.replace(/[^\d]/g, ''))}
                className="h-11 w-28 rounded-full border border-line-strong bg-panel px-3 text-sm font-semibold text-primary"
                aria-label="Custom buy-in"
              />
            ) : null}
          </div>
        </fieldset>

        <fieldset className="mt-4">
          <legend className="text-xs font-bold uppercase tracking-wide text-caption">Action timer</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {TURN_MS.map((ms) => (
              <Button
                variant={turnTimeMs === ms ? 'filterSelected' : 'filter'}
                key={ms}
                type="button"
                className="h-11 px-4"
                onClick={() => setTurnTimeMs(ms)}
              >
                {ms / 1000}s
              </Button>
            ))}
          </div>
        </fieldset>

        {!canSend ? (
          <p className="mt-4 text-sm text-muted">Add {username} as a friend before sending a challenge.</p>
        ) : null}

        <div className="mt-6 flex gap-2">
          <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" className="flex-[1.4]" disabled={!canSend || busy} onClick={() => void send()}>
            <ShellIcon name="share" size={16} />
            {busy ? 'Sending…' : 'Send challenge'}
          </Button>
        </div>
    </Modal>
  );
}
