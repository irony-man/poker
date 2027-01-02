'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  KEYBOARD_SHORTCUT_ACTION_IDS,
  KEYBOARD_SHORTCUT_LABELS,
  clampKeyboardShortcuts,
  eventShortcutKey,
  formatShortcutKey,
  type KeyboardShortcutActionId,
  type KeyboardShortcuts,
} from '@/lib/keyboardShortcuts';
export function KeyboardShortcutsEditor({
  value,
  disabled,
  onChange,
}: {
  value: KeyboardShortcuts;
  disabled?: boolean;
  onChange: (next: KeyboardShortcuts) => void;
}) {
  const [capturing, setCapturing] = useState<KeyboardShortcutActionId | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setCapturing(null);
        setError(null);
        return;
      }
      const key = eventShortcutKey(e);
      if (!key) {
        setError('That key cannot be used. Pick a letter or /.');
        return;
      }
      const owner = KEYBOARD_SHORTCUT_ACTION_IDS.find(
        (id) => id !== capturing && value[id] === key,
      );
      if (owner) {
        setError(`Already used by ${KEYBOARD_SHORTCUT_LABELS[owner]}.`);
        return;
      }
      const next = clampKeyboardShortcuts({ ...value, [capturing]: key });
      onChange(next);
      setCapturing(null);
      setError(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturing, onChange, value]);

  const pairedLeft: KeyboardShortcutActionId[] = [
    'fold',
    'betRaise',
    'potThird',
    'potFull',
    'voiceToggle',
    'sitOut',
    'sfxMute',
    'niceHand',
  ];
  const pairedRight: KeyboardShortcutActionId[] = [
    'call',
    'allIn',
    'potThreeQuarter',
    'chat',
    'emote',
    'showCards',
    'handHistory',
    'leave',
  ];
  const extras = KEYBOARD_SHORTCUT_ACTION_IDS.filter(
    (id) => !pairedLeft.includes(id) && !pairedRight.includes(id),
  );
  const left = [...pairedLeft, ...extras.filter((_, idx) => idx % 2 === 0)];
  const right = [...pairedRight, ...extras.filter((_, idx) => idx % 2 === 1)];
  const editing = capturing ?? 'betRaise';

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(16rem,0.7fr)]">
      <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-primary">Table actions</h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => {
              setCapturing(null);
              setError(null);
              onChange({ ...DEFAULT_KEYBOARD_SHORTCUTS });
            }}
          >
            Reset to defaults
          </Button>
        </div>
        <div className="mt-4 grid gap-x-8 md:grid-cols-2">
          <ShortcutColumn
            ids={left}
            value={value}
            capturing={capturing}
            disabled={disabled}
            onCapture={(id) => {
              setError(null);
              setCapturing(id);
            }}
          />
          <ShortcutColumn
            ids={right}
            value={value}
            capturing={capturing}
            disabled={disabled}
            onCapture={(id) => {
              setError(null);
              setCapturing(id);
            }}
          />
        </div>
        <p className="mt-4 text-center text-xs text-muted md:hidden">
          Tap a key, then press a letter or /. Escape cancels.
        </p>
      </section>

      <div className="flex flex-col gap-4">
        <section className="rounded-[24px] border-2 border-brass bg-white p-5 shadow-elev-sm">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brass-dim">Editing</p>
          <p className="mt-1 font-display text-lg font-bold text-primary">
            {KEYBOARD_SHORTCUT_LABELS[editing]}
          </p>
          <div className="mt-4 flex h-14 w-14 items-center justify-center rounded-xl bg-brass font-mono text-xl font-bold text-primary">
            {capturing ? '…' : formatShortcutKey(value[editing])}
          </div>
          <p className="mt-3 text-sm text-muted">
            {error ?? (capturing ? 'Press a letter or /. Escape cancels.' : 'Tap a key on the left to remap it.')}
          </p>
        </section>

        <section className="rounded-[24px] bg-chrome p-4 text-on-chrome [--on-chrome:255_255_255]">
          <p className="text-sm font-semibold">At the table</p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold">
              Fold {formatShortcutKey(value.fold)}
            </span>
            <span className="text-xs font-semibold">Call {formatShortcutKey(value.call)}</span>
            <span className="rounded-full bg-brass px-3 py-1.5 text-xs font-bold text-[rgb(var(--accent-ink))]">
              Raise {formatShortcutKey(value.betRaise)}
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}

function ShortcutColumn({
  ids,
  value,
  capturing,
  disabled,
  onCapture,
}: {
  ids: readonly KeyboardShortcutActionId[];
  value: KeyboardShortcuts;
  capturing: KeyboardShortcutActionId | null;
  disabled?: boolean;
  onCapture: (id: KeyboardShortcutActionId) => void;
}) {
  return (
    <ul className="divide-y divide-line">
      {ids.map((id) => {
        const active = capturing === id;
        return (
          <li key={id} className="flex items-center justify-between gap-3 py-3">
            <span className="text-sm font-medium text-primary">{KEYBOARD_SHORTCUT_LABELS[id]}</span>
            <Button
              variant={active ? 'choiceSelected' : 'choice'}
              type="button"
              disabled={disabled}
              aria-label={`Change shortcut for ${KEYBOARD_SHORTCUT_LABELS[id]}`}
              onClick={() => onCapture(id)}
              className="h-9 min-w-9 px-2 font-mono text-sm font-bold"
            >
              {active ? '…' : formatShortcutKey(value[id])}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
