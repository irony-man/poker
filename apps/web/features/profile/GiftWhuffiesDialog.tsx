'use client';

import { useId, useState } from 'react';
import { GIFT_WHUFFIES_MAX } from '@poker/protocol';
import { CurrencyIcon } from '@/components/CurrencyIcon';
import { ShellIcon } from '@/components/ShellIcon';
import { Button, Modal, TextField } from '@/components/ui';
import { giftWhuffies } from '@/lib/api';
import { useSession } from '@/lib/store';
import { toast } from '@/lib/toast';
import { useToastOnMessage } from '@/lib/useToastOnMessage';

export function GiftWhuffiesDialog({
  open,
  username,
  sessionToken,
  onClose,
  onSent,
}: {
  open: boolean;
  username: string;
  sessionToken: string;
  onClose: () => void;
  onSent: (result: { amount: number; balance: number; recipientBalance: number; username: string }) => void;
}) {
  const titleId = useId();
  const senderBalance = useSession((s) => s.whuffieBalance);
  const setWhuffieBalance = useSession((s) => s.setWhuffieBalance);
  const [amountText, setAmountText] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);

  if (!open) return null;

  const amount = Math.floor(Number(amountText));
  const available = senderBalance ?? 0;

  const send = async () => {
    if (busy) return;
    if (!Number.isFinite(amount) || amount < 1 || amount > GIFT_WHUFFIES_MAX) {
      setError('Enter a whole number of Whuffies to gift');
      return;
    }
    if (senderBalance != null && amount > senderBalance) {
      setError(`Need ${amount} Whuffies (you have ${senderBalance})`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await giftWhuffies(username, amount, sessionToken, { silent: true });
      setWhuffieBalance(result.balance);
      const unit = result.amount === 1 ? 'Whuffie' : 'Whuffies';
      toast.success(`Gifted ${result.amount.toLocaleString()} ${unit} to ${result.username}`);
      onSent(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send gift');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      size="sm"
      overlayClassName="lobby-paper"
      panelClassName="surface-card"
      contentClassName="p-6 sm:p-7"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id={titleId} className="font-display text-2xl font-bold text-primary">
            Gift Whuffies
          </h2>
          <p className="mt-1 text-sm text-muted">Send Whuffies to {username}. This cannot be undone.</p>
        </div>
        <Button variant="close" type="button" onClick={onClose} aria-label="Close">
          <ShellIcon name="close" size={18} />
        </Button>
      </div>

      <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
        <CurrencyIcon size={14} />
        You have {available.toLocaleString('en-US')} Whuffies
      </p>

      <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-caption" htmlFor={`${titleId}-amount`}>
        Amount
      </label>
      <TextField
        id={`${titleId}-amount`}
        variant="form"
        inputMode="numeric"
        value={amountText}
        onChange={(event) => setAmountText(event.target.value.replace(/[^\d]/g, ''))}
        className="mt-2"
        aria-label="Whuffies to gift"
      />

      <div className="mt-6 flex gap-2">
        <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" className="flex-[1.4]" disabled={busy} onClick={() => void send()}>
          {busy ? 'Sending…' : 'Send gift'}
        </Button>
      </div>
    </Modal>
  );
}
