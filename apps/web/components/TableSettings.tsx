'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { PlayingCard } from '@/components/PlayingCard';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { updateMe } from '@/lib/api';
import { loadSfxVolume, playSound, saveSfxVolume, subscribeSfxVolume } from '@/lib/audio';
import type { CardFaceTheme } from '@/lib/cardFaceTheme';
import { saveCardThemeId } from '@/lib/cardThemePref';
import { getConfiguredCardThemes, subscribeCardThemes } from '@/lib/cardThemesRegistry';
import { cn } from '@/lib/cn';
import { readStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';
import { saveTableColorId, TABLE_COLOR_PRESETS, tableColorPreset } from '@/lib/tableColors';
import { saveTableLayout, type TableLayout } from '@/lib/tableLayoutPref';
import { saveTablePerspective, type TablePerspective } from '@/lib/tablePerspectivePref';
import { useCardFaceTheme } from '@/lib/useCardFaceTheme';
import { useRadioGroupKeyboard } from '@/lib/useRadioGroupKeyboard';
import { useSfxMuted } from '@/lib/useSfxMuted';
import { useTableColorId } from '@/lib/useTableColorId';
import { useTableLayout } from '@/lib/useTableLayout';
import { useTablePerspective } from '@/lib/useTablePerspective';
import { saveShowWinModal, useShowWinModal } from '@/lib/winModalPref';

type AccountPrefs = {
  tableColorId: number;
  cardThemeId: string;
  tableLayout: TableLayout;
  showWinModal: boolean;
};

const PERSPECTIVES: readonly { id: TablePerspective; label: string }[] = [
  { id: '2d', label: '2D flat' },
  { id: '3d', label: '3D tilted' },
];

const LAYOUTS: readonly { id: TableLayout; label: string }[] = [
  { id: 'v2', label: 'Stacked' },
  { id: 'v1', label: 'Oval table' },
];

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Gear button in the table chrome that opens the table settings modal. */
export function TableSettingsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="chrome"
        size="icon"
        aria-label="Table settings"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Table settings"
        onClick={() => setOpen(true)}
      >
        <GearIcon />
      </Button>
      {open ? <TableSettingsModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function TableSettingsModal({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const volumeId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const sessionToken = useSession((s) => s.sessionToken);
  const setSessionCardTheme = useSession((s) => s.setCardThemeId);
  const colorId = useTableColorId();
  const cardTheme = useCardFaceTheme();
  const layout = useTableLayout();
  const perspective = useTablePerspective();
  const showWinModal = useShowWinModal();
  const { muted, setMuted } = useSfxMuted();
  const [volume, setVolume] = useState(loadSfxVolume);
  const [cardThemes, setCardThemes] = useState<CardFaceTheme[]>(getConfiguredCardThemes);
  const [error, setError] = useState<string | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef<Partial<Record<keyof AccountPrefs, number>>>({});

  useEffect(() => subscribeSfxVolume(setVolume), []);
  useEffect(() => subscribeCardThemes(setCardThemes), []);

  /** Apply locally right away, then sync to the account in order. */
  const persist = useCallback(
    <K extends keyof AccountPrefs>(
      key: K,
      next: AccountPrefs[K],
      previous: AccountPrefs[K],
      apply: (value: AccountPrefs[K]) => void,
    ) => {
      apply(next);
      setError(null);
      const token = sessionToken ?? readStoredSession()?.sessionToken ?? null;
      if (!token) return;
      const seq = (latest.current[key] ?? 0) + 1;
      latest.current[key] = seq;
      queue.current = queue.current.then(async () => {
        if (latest.current[key] !== seq) return;
        try {
          await updateMe(token, { [key]: next }, { silent: true });
        } catch (err) {
          if (latest.current[key] !== seq) return;
          apply(previous);
          setError(err instanceof Error ? err.message : 'Could not save that setting');
        }
      });
    },
    [sessionToken],
  );

  const applyCardTheme = useCallback(
    (id: string) => {
      saveCardThemeId(id);
      if (sessionToken) setSessionCardTheme(id);
    },
    [sessionToken, setSessionCardTheme],
  );

  const volumePct = Math.round(volume * 100);

  return (
    <Modal
      open
      onClose={onClose}
      labelledBy={titleId}
      size="lg"
      bare
      initialFocusRef={closeRef}
      overlayClassName="lobby-paper bg-overlay/55 backdrop-blur-[3px]"
      panelClassName="surface-modal text-primary"
    >
      <div
        data-table-settings=""
        className="flex shrink-0 items-center justify-between gap-3 border-b border-sidebar/10 px-5 py-3.5"
      >
        <h2 id={titleId} className="font-display text-lg font-bold text-primary">
          Table settings
        </h2>
        <Button ref={closeRef} type="button" variant="close" onClick={onClose} aria-label="Close settings">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
            <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-4">
        {error ? (
          <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs font-semibold text-danger">
            {error}
          </p>
        ) : null}

        <Section title="Felt color" aside={tableColorPreset(colorId).label}>
          <div
            aria-hidden
            className="table-theme mb-3"
            data-table-color={colorId}
          >
            <div className="felt-surface table-rim flex h-28 items-center justify-center gap-1.5 rounded-[999px] border-[6px]">
              {['As', 'Kh', 'Qd'].map((code) => (
                <PlayingCard key={code} code={code} size="xs" dealDelay={0} />
              ))}
            </div>
          </div>
          <RadioGroup
            label="Felt color"
            className="grid grid-cols-5 gap-2 sm:grid-cols-9"
            options={TABLE_COLOR_PRESETS.map((p) => p.id)}
            selected={colorId}
            onSelect={(id) => persist('tableColorId', id, colorId, saveTableColorId)}
          >
            {(tabIndexFor, select) =>
              TABLE_COLOR_PRESETS.map((preset) => {
                const selected = preset.id === colorId;
                return (
                  <Button
                    key={preset.id}
                    type="button"
                    variant="unstyled"
                    role="radio"
                    data-radio-value={preset.id}
                    tabIndex={tabIndexFor(preset.id)}
                    aria-checked={selected}
                    aria-label={preset.label}
                    title={preset.label}
                    onClick={() => select(preset.id)}
                    className={cn(
                      'mx-auto flex h-10 w-10 items-center justify-center rounded-full border-2 text-white outline-none transition focus-visible:ring-2 focus-visible:ring-sidebar/60',
                      selected ? 'border-brass ring-2 ring-brass ring-offset-2' : 'border-white/70 shadow-sm hover:scale-105',
                    )}
                    style={{ backgroundColor: preset.swatch }}
                  >
                    {selected ? (
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
                        <path d="m5 12 5 5 9-10" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : null}
                  </Button>
                );
              })
            }
          </RadioGroup>
        </Section>

        <Section title="Sound">
          <Toggle
            label="Table sounds"
            hint="Deal, action and win effects"
            on={!muted}
            onChange={(on) => setMuted(!on)}
          />
          <div className={cn('mt-3 flex items-center gap-3', muted && 'opacity-50')}>
            <label htmlFor={volumeId} className="shrink-0 text-sm font-semibold text-primary">
              Volume
            </label>
            <input
              id={volumeId}
              type="range"
              min={0}
              max={100}
              step={5}
              value={volumePct}
              disabled={muted}
              aria-valuetext={`${volumePct}%`}
              onChange={(e) => saveSfxVolume(Number(e.target.value) / 100)}
              onPointerUp={() => playSound('check')}
              className="min-w-0 flex-1 accent-sidebar"
            />
            <span className="w-10 shrink-0 text-right text-xs font-semibold tabular-nums text-muted">
              {volumePct}%
            </span>
          </div>
        </Section>

        <Section title="Table view">
          <Segmented
            label="Table view"
            options={PERSPECTIVES}
            selected={perspective}
            onSelect={saveTablePerspective}
          />
        </Section>

        <Section title="Phone layout">
          <Segmented
            label="Phone layout"
            options={LAYOUTS}
            selected={layout}
            onSelect={(id) => persist('tableLayout', id, layout, saveTableLayout)}
          />
        </Section>

        {cardThemes.length > 1 ? (
          <Section title="Card style">
            <RadioGroup
              label="Card style"
              className="grid grid-cols-3 gap-2"
              options={cardThemes.map((t) => t.id)}
              selected={cardTheme.id}
              onSelect={(id) => persist('cardThemeId', id, cardTheme.id, applyCardTheme)}
            >
              {(tabIndexFor, select) =>
                cardThemes.map((theme) => {
                  const selected = theme.id === cardTheme.id;
                  return (
                    <Button
                      key={theme.id}
                      type="button"
                      variant={selected ? 'choiceCardSelected' : 'choiceCard'}
                      role="radio"
                      data-radio-value={theme.id}
                      tabIndex={tabIndexFor(theme.id)}
                      aria-checked={selected}
                      aria-label={theme.name}
                      onClick={() => select(theme.id)}
                      className="flex-col items-center px-2 py-2.5"
                    >
                      <span className="flex" aria-hidden>
                        <PlayingCard code="As" size="peek" dealDelay={0} cardThemeOverride={theme} />
                        <span className="-ml-2">
                          <PlayingCard code="Kh" size="peek" dealDelay={0} cardThemeOverride={theme} />
                        </span>
                      </span>
                      <span className="mt-1.5 max-w-full truncate text-xs font-semibold text-primary">
                        {theme.name}
                      </span>
                    </Button>
                  );
                })
              }
            </RadioGroup>
          </Section>
        ) : null}

        <Section title="Gameplay">
          <Toggle
            label="Hand result popup"
            hint="Show the winner and best hands after each hand"
            on={showWinModal}
            onChange={(on) => persist('showWinModal', on, showWinModal, saveShowWinModal)}
          />
        </Section>
      </div>

      <div className="flex shrink-0 justify-end border-t border-sidebar/10 px-5 py-3">
        <Button type="button" variant="primary" size="sm" onClick={onClose} className="px-6">
          Done
        </Button>
      </div>
    </Modal>
  );
}

function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{title}</h3>
        {aside ? <span className="text-xs font-semibold text-primary">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

function RadioGroup<T extends string | number>({
  label,
  className,
  options,
  selected,
  onSelect,
  children,
}: {
  label: string;
  className: string;
  options: readonly T[];
  selected: T;
  onSelect: (value: T) => void;
  children: (tabIndexFor: (value: T) => number, select: (value: T) => void) => ReactNode;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const select = useCallback(
    (value: T) => {
      if (value !== selected) onSelect(value);
    },
    [onSelect, selected],
  );
  const { onKeyDown, tabIndexFor } = useRadioGroupKeyboard({
    options,
    selected,
    onSelect: select,
    groupRef,
  });
  return (
    <div ref={groupRef} role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={className}>
      {children(tabIndexFor, select)}
    </div>
  );
}

function Segmented<T extends string>({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}) {
  return (
    <RadioGroup
      label={label}
      className="grid grid-cols-2 gap-2"
      options={options.map((o) => o.id)}
      selected={selected}
      onSelect={onSelect}
    >
      {(tabIndexFor, select) =>
        options.map((o) => (
          <Button
            key={o.id}
            type="button"
            variant={o.id === selected ? 'choiceSelected' : 'choice'}
            role="radio"
            data-radio-value={o.id}
            tabIndex={tabIndexFor(o.id)}
            aria-checked={o.id === selected}
            onClick={() => select(o.id)}
            className="min-h-10 justify-center px-3 text-sm font-semibold"
          >
            {o.label}
          </Button>
        ))
      }
    </RadioGroup>
  );
}

function Toggle({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Button
      type="button"
      variant="unstyled"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-4 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-sidebar/40"
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-primary">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
      <span
        aria-hidden
        className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', on ? 'bg-positive' : 'bg-line-strong/40')}
      >
        <span
          className={cn(
            'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
            on && 'translate-x-5',
          )}
        />
      </span>
    </Button>
  );
}
