'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { PlayingCard } from '@/components/PlayingCard';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { updateMe } from '@/lib/api';
import {
  isSfxMuted,
  loadSfxVolume,
  playSound,
  saveSfxVolume,
  setSfxMuted,
} from '@/lib/audio';
import type { CardFaceTheme } from '@/lib/cardFaceTheme';
import { loadSavedCardThemeId, saveCardThemeId } from '@/lib/cardThemePref';
import { getConfiguredCardThemes, subscribeCardThemes } from '@/lib/cardThemesRegistry';
import { cn } from '@/lib/cn';
import { readStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';
import { loadSavedTableColorId, saveTableColorId, TABLE_COLOR_PRESETS, tableColorPreset } from '@/lib/tableColors';
import { clampTableLayout, loadSavedTableLayout, saveTableLayout, type TableLayout } from '@/lib/tableLayoutPref';
import { clampTablePerspective, loadSavedTablePerspective, saveTablePerspective, type TablePerspective } from '@/lib/tablePerspectivePref';
import { useRadioGroupKeyboard } from '@/lib/useRadioGroupKeyboard';
import { loadSavedShowWinModal, saveShowWinModal } from '@/lib/winModalPref';

type Draft = {
  tableColorId: number;
  cardThemeId: string;
  tableLayout: TableLayout;
  perspective: TablePerspective;
  sfxMuted: boolean;
  volume: number;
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

function readDraft(): Draft {
  return {
    tableColorId: loadSavedTableColorId(),
    cardThemeId: loadSavedCardThemeId(),
    tableLayout: loadSavedTableLayout(),
    perspective: loadSavedTablePerspective(),
    sfxMuted: isSfxMuted(),
    volume: loadSfxVolume(),
    showWinModal: loadSavedShowWinModal(),
  };
}

function draftsEqual(a: Draft, b: Draft): boolean {
  return (
    a.tableColorId === b.tableColorId &&
    a.cardThemeId === b.cardThemeId &&
    a.tableLayout === b.tableLayout &&
    a.perspective === b.perspective &&
    a.sfxMuted === b.sfxMuted &&
    Math.round(a.volume * 100) === Math.round(b.volume * 100) &&
    a.showWinModal === b.showWinModal
  );
}

function applyDraft(draft: Draft, setSessionCardTheme: (id: string | null) => void, signedIn: boolean) {
  saveTableColorId(draft.tableColorId);
  saveTableLayout(draft.tableLayout);
  saveTablePerspective(draft.perspective);
  saveCardThemeId(draft.cardThemeId);
  if (signedIn) setSessionCardTheme(draft.cardThemeId);
  setSfxMuted(draft.sfxMuted);
  saveSfxVolume(draft.volume);
  saveShowWinModal(draft.showWinModal);
}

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
  const signedIn = Boolean(sessionToken ?? readStoredSession()?.sessionToken);
  const [draft, setDraft] = useState<Draft>(readDraft);
  const baseline = useRef<Draft>(draft);
  const [cardThemes, setCardThemes] = useState<CardFaceTheme[]>(getConfiguredCardThemes);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = !draftsEqual(draft, baseline.current);
  const closed = useRef(false);

  useEffect(() => subscribeCardThemes(setCardThemes), []);

  const patch = (next: Partial<Draft>) => {
    setDraft((cur) => ({ ...cur, ...next }));
    setError(null);
  };

  useEffect(() => {
    if (closed.current) return;
    applyDraft(draft, setSessionCardTheme, signedIn);
  }, [draft, setSessionCardTheme, signedIn]);

  const closeWithoutSaving = useCallback(() => {
    closed.current = true;
    if (dirty) applyDraft(baseline.current, setSessionCardTheme, signedIn);
    onClose();
  }, [dirty, onClose, setSessionCardTheme, signedIn]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    closed.current = true;
    applyDraft(draft, setSessionCardTheme, signedIn);
    const token = sessionToken ?? readStoredSession()?.sessionToken ?? null;
    if (token) {
      const prev = baseline.current;
      const body: {
        tableColorId?: number;
        cardThemeId?: string;
        tableLayout?: TableLayout;
        sfxMuted?: boolean;
        showWinModal?: boolean;
      } = {};
      if (draft.tableColorId !== prev.tableColorId) body.tableColorId = draft.tableColorId;
      if (draft.cardThemeId !== prev.cardThemeId) body.cardThemeId = draft.cardThemeId;
      if (draft.tableLayout !== prev.tableLayout) body.tableLayout = draft.tableLayout;
      if (draft.sfxMuted !== prev.sfxMuted) body.sfxMuted = draft.sfxMuted;
      if (draft.showWinModal !== prev.showWinModal) body.showWinModal = draft.showWinModal;
      try {
        if (Object.keys(body).length > 0) {
          const me = await updateMe(token, body, { silent: true });
          saveTableColorId(me.tableColorId);
          saveCardThemeId(me.cardThemeId);
          setSessionCardTheme(me.cardThemeId);
          saveTableLayout(clampTableLayout(me.tableLayout));
          setSfxMuted(me.sfxMuted);
          saveShowWinModal(me.showWinModal !== false);
        }
        baseline.current = readDraft();
        setDraft(baseline.current);
        onClose();
      } catch (err) {
        closed.current = false;
        setError(err instanceof Error ? err.message : 'Could not save settings');
      } finally {
        setSaving(false);
      }
      return;
    }
    baseline.current = readDraft();
    onClose();
  };

  const volumePct = Math.round(draft.volume * 100);
  const selectedColor = tableColorPreset(draft.tableColorId);

  return (
    <Modal
      open
      onClose={closeWithoutSaving}
      labelledBy={titleId}
      size="lg"
      bare
      initialFocusRef={closeRef}
      overlayClassName="lobby-paper bg-overlay/55 backdrop-blur-[3px]"
      panelClassName="surface-modal text-primary"
    >
      <div data-table-settings="" className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-sidebar/10 px-5 py-3.5">
        <h2 id={titleId} className="font-display text-lg font-bold text-primary">
          Table settings
        </h2>
        <Button ref={closeRef} type="button" variant="close" onClick={closeWithoutSaving} aria-label="Close settings">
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

        <Section title="Felt color" aside={selectedColor.label}>
          <div aria-hidden className="table-theme mb-3" data-table-color={draft.tableColorId}>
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
            selected={draft.tableColorId}
            onSelect={(id) => patch({ tableColorId: id })}
          >
            {(tabIndexFor, select) =>
              TABLE_COLOR_PRESETS.map((preset) => {
                const selected = preset.id === draft.tableColorId;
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
            on={!draft.sfxMuted}
            onChange={(on) => patch({ sfxMuted: !on })}
          />
          <div className={cn('mt-3 flex items-center gap-3', draft.sfxMuted && 'opacity-50')}>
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
              disabled={draft.sfxMuted}
              aria-valuetext={`${volumePct}%`}
              onChange={(e) => patch({ volume: Number(e.target.value) / 100 })}
              onPointerUp={() => {
                if (!draft.sfxMuted) playSound('check');
              }}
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
            selected={draft.perspective}
            onSelect={(id) => patch({ perspective: clampTablePerspective(id) })}
          />
        </Section>

        <Section title="Phone layout">
          <Segmented
            label="Phone layout"
            options={LAYOUTS}
            selected={draft.tableLayout}
            onSelect={(id) => patch({ tableLayout: clampTableLayout(id) })}
          />
        </Section>

        {cardThemes.length > 1 ? (
          <Section title="Card style">
            <RadioGroup
              label="Card style"
              className="grid grid-cols-3 gap-2"
              options={cardThemes.map((t) => t.id)}
              selected={draft.cardThemeId}
              onSelect={(id) => patch({ cardThemeId: id })}
            >
              {(tabIndexFor, select) =>
                cardThemes.map((theme) => {
                  const selected = theme.id === draft.cardThemeId;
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
            on={draft.showWinModal}
            onChange={(on) => patch({ showWinModal: on })}
          />
        </Section>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-sidebar/10 px-5 py-3">
        <Button type="button" variant="ghost" size="sm" onClick={closeWithoutSaving} disabled={saving}>
          Cancel
        </Button>
        <Button type="button" variant="primary" size="sm" onClick={() => void save()} disabled={saving} className="px-6">
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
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
