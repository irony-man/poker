'use client';

import { useRef, type ReactNode } from 'react';
import { canUseStreamingMode } from '@poker/protocol';
import { PlayingCard } from '@/components/PlayingCard';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import type { CardFaceTheme } from '@/lib/cardFaceTheme';
import { cn } from '@/lib/cn';
import { TABLE_COLOR_PRESETS } from '@/lib/tableColors';
import type { TableLayout } from '@/lib/tableLayoutPref';
import type { UiTheme } from '@/lib/uiTheme';
import { useRadioGroupKeyboard } from '@/lib/useRadioGroupKeyboard';
import type { UiLooksConfig } from '@poker/protocol';

const LOOKS: { id: UiTheme; label: string; hint: string }[] = [
  { id: 'v1', label: 'Classic', hint: 'Cream & loyal purple' },
  { id: 'v2', label: 'Arcade', hint: 'Go Old School' },
  { id: 'v3', label: 'Glass', hint: 'Dusk aurora' },
];

export function ProfileThemeTab({
  uiLooks,
  draftUiTheme,
  savingUiTheme,
  onLook,
  draftTableLayout,
  savingTableLayout,
  onLayout,
  draftTableColorId,
  savingTableColor,
  onColor,
  publishedCardThemes,
  draftCardThemeId,
  savingCardTheme,
  onCardTheme,
  draftShowWinModal,
  savingShowWinModal,
  onShowWinModal,
  draftSfxMuted,
  savingSfxMuted,
  onSounds,
  draftStreaming,
  savingStreaming,
  onStreaming,
  username,
  avatarId,
  avatarUrl,
  userId,
}: {
  uiLooks: UiLooksConfig;
  draftUiTheme: UiTheme;
  savingUiTheme: boolean;
  onLook: (id: UiTheme) => void;
  draftTableLayout: TableLayout;
  savingTableLayout: boolean;
  onLayout: (id: TableLayout) => void;
  draftTableColorId: number;
  savingTableColor: boolean;
  onColor: (id: number) => void;
  publishedCardThemes: CardFaceTheme[];
  draftCardThemeId: string;
  savingCardTheme: boolean;
  onCardTheme: (id: string) => void;
  draftShowWinModal: boolean;
  savingShowWinModal: boolean;
  onShowWinModal: (on: boolean) => void;
  draftSfxMuted: boolean;
  savingSfxMuted: boolean;
  onSounds: (muted: boolean) => void;
  draftStreaming: boolean;
  savingStreaming: boolean;
  onStreaming: (on: boolean) => void;
  username: string;
  avatarId: number;
  avatarUrl: string | null;
  userId: string;
}) {
  const selectedTheme = publishedCardThemes.find((t) => t.id === draftCardThemeId) ?? publishedCardThemes[0];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(16rem,0.95fr)]">
      <div className="flex flex-col gap-4">
        {uiLooks.visible.length > 1 ? (
          <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
            <h2 className="font-display text-lg font-bold text-primary">App look</h2>
            <RadioRow
              label="App look"
              className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3"
              options={LOOKS.filter((look) => uiLooks.visible.includes(look.id)).map((look) => look.id)}
              selected={draftUiTheme}
              onSelect={onLook}
              disabled={savingUiTheme}
            >
              {({ tabIndexFor }) =>
                LOOKS.filter((look) => uiLooks.visible.includes(look.id)).map((look) => {
                  const selected = draftUiTheme === look.id;
                  return (
                    <Choice
                      key={look.id}
                      selected={selected}
                      tabIndex={tabIndexFor(look.id)}
                      value={look.id}
                      disabled={savingUiTheme}
                      onClick={() => onLook(look.id)}
                      title={look.label}
                      hint={look.hint}
                    />
                  );
                })
              }
            </RadioRow>
          </section>
        ) : null}

        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
          <h2 className="font-display text-lg font-bold text-primary">Table</h2>
          <RadioRow
            label="Table layout"
            className="mt-4 grid grid-cols-2 gap-2"
            options={['v1', 'v2'] as const}
            selected={draftTableLayout}
            onSelect={onLayout}
            disabled={savingTableLayout}
          >
            {({ tabIndexFor }) =>
              (
                [
                  { id: 'v1' as const, label: 'Oval table', hint: 'Seats around the felt' },
                  { id: 'v2' as const, label: 'Stacked', hint: 'Compact for phones' },
                ] as const
              ).map((layout) => (
                <Choice
                  key={layout.id}
                  selected={draftTableLayout === layout.id}
                  tabIndex={tabIndexFor(layout.id)}
                  value={layout.id}
                  disabled={savingTableLayout}
                  onClick={() => onLayout(layout.id)}
                  title={layout.label}
                  hint={layout.hint}
                />
              ))
            }
          </RadioRow>
          <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Felt color</p>
          <RadioRow
            label="Felt color"
            className="mt-3 flex flex-wrap gap-3"
            options={TABLE_COLOR_PRESETS.map((p) => p.id)}
            selected={draftTableColorId}
            onSelect={onColor}
            disabled={savingTableColor}
          >
            {({ tabIndexFor }) =>
              TABLE_COLOR_PRESETS.map((preset) => {
                const selected = draftTableColorId === preset.id;
                return (
                  <Button
                    variant={selected ? 'choiceSelected' : 'choice'}
                    key={preset.id}
                    type="button"
                    role="radio"
                    data-radio-value={preset.id}
                    tabIndex={tabIndexFor(preset.id)}
                    aria-checked={selected}
                    aria-label={preset.label}
                    disabled={savingTableColor}
                    onClick={() => onColor(preset.id)}
                    className="flex-col gap-1 px-2 py-2"
                  >
                    <span
                      className={cn(
                        'h-8 w-8 rounded-full border-2',
                        selected ? 'border-brass ring-2 ring-brass/40' : 'border-white shadow-sm',
                      )}
                      style={{ backgroundColor: preset.swatch }}
                    />
                    <span className="max-w-[4.5rem] truncate text-[11px] font-semibold text-muted">
                      {preset.label.replace(' felt', '')}
                    </span>
                  </Button>
                );
              })
            }
          </RadioRow>
          <ToggleRow
            label="Hand result popup"
            hint="Show the winner and best hands after each hand"
            on={draftShowWinModal}
            disabled={savingShowWinModal}
            onClick={() => onShowWinModal(!draftShowWinModal)}
          />
        </section>

        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
          <h2 className="font-display text-lg font-bold text-primary">Sound & streaming</h2>
          <ToggleRow
            label="Table sounds"
            hint="Deal, action and win effects"
            on={!draftSfxMuted}
            disabled={savingSfxMuted}
            onClick={() => onSounds(!draftSfxMuted)}
          />
          {canUseStreamingMode(username) ? (
            <ToggleRow
              label="Streaming mode"
              hint="Hides your hole cards on stream"
              on={draftStreaming}
              disabled={savingStreaming}
              onClick={() => onStreaming(!draftStreaming)}
            />
          ) : (
            <ToggleRow
              label="Streaming mode"
              hint="Hides your hole cards on stream"
              on={false}
              disabled
              onClick={() => undefined}
            />
          )}
        </section>
      </div>

      <div className="flex flex-col gap-4">
        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
          <h2 className="font-display text-lg font-bold text-primary">Preview</h2>
          <div
            className="table-theme relative mx-auto mt-4 flex h-48 w-full max-w-md items-center justify-center"
            data-table-color={draftTableColorId}
          >
            {draftTableLayout === 'v2' ? (
              <div className="felt-surface flex h-40 w-28 flex-col items-center justify-between rounded-2xl px-2 py-3">
                <PlayerAvatar avatarId={avatarId} avatarUrl={avatarUrl} userId={userId} size={36} />
                <div className="flex gap-1">
                  <PlayingCard code="Kh" size="xs" dealDelay={0} cardThemeOverride={selectedTheme} />
                  <PlayingCard code="7c" size="xs" dealDelay={0} cardThemeOverride={selectedTheme} />
                </div>
              </div>
            ) : (
              <div className="felt-surface table-rim relative h-36 w-full rounded-[48%] border-[10px]">
                <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2">
                  <PlayerAvatar avatarId={avatarId} avatarUrl={avatarUrl} userId={userId} size={40} ring="gold" />
                </span>
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2">
                  <PlayerAvatar avatarId={avatarId} avatarUrl={avatarUrl} userId={userId} size={40} ring="gold" />
                </span>
                <span className="absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2">
                  <PlayerAvatar avatarId={(avatarId + 1) % 8} size={36} />
                </span>
                <span className="absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2">
                  <PlayerAvatar avatarId={(avatarId + 2) % 8} size={36} />
                </span>
                <div className="absolute inset-0 flex items-center justify-center gap-1">
                  {['Kh', '7c', '2s', '9s', 'Qs'].map((code) => (
                    <PlayingCard key={code} code={code} size="xs" dealDelay={0} cardThemeOverride={selectedTheme} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Card style</p>
          <RadioRow
            label="Card style"
            className="mt-3 grid grid-cols-3 gap-2"
            options={publishedCardThemes.map((t) => t.id)}
            selected={draftCardThemeId}
            onSelect={onCardTheme}
            disabled={savingCardTheme}
          >
            {({ tabIndexFor }) =>
              publishedCardThemes.map((theme) => {
                const selected = draftCardThemeId === theme.id;
                return (
                  <Button
                    variant={selected ? 'choiceCardSelected' : 'choiceCard'}
                    key={theme.id}
                    type="button"
                    role="radio"
                    data-radio-value={theme.id}
                    tabIndex={tabIndexFor(theme.id)}
                    aria-checked={selected}
                    aria-label={theme.name}
                    disabled={savingCardTheme}
                    onClick={() => onCardTheme(theme.id)}
                    className="flex-col px-2 py-3"
                  >
                    <span className="flex">
                      <PlayingCard code="As" size="xs" dealDelay={0} cardThemeOverride={theme} />
                      <span className="-ml-3">
                        <PlayingCard code="Kh" size="xs" dealDelay={0} cardThemeOverride={theme} />
                      </span>
                    </span>
                    <span className="mt-2 text-xs font-semibold text-primary">{theme.name}</span>
                  </Button>
                );
              })
            }
          </RadioRow>
        </section>
      </div>
    </div>
  );
}

function Choice({
  selected,
  tabIndex,
  value,
  disabled,
  onClick,
  title,
  hint,
}: {
  selected: boolean;
  tabIndex: number;
  value: string;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  hint: string;
}) {
  return (
    <Button
      variant={selected ? 'choiceCardSelected' : 'choiceCard'}
      type="button"
      role="radio"
      data-radio-value={value}
      tabIndex={tabIndex}
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className="px-3 py-3 text-left"
    >
      <span className="block text-sm font-semibold text-primary">{title}</span>
      <span className="block text-xs text-muted">{hint}</span>
    </Button>
  );
}

function ToggleRow({
  label,
  hint,
  on,
  disabled,
  onClick,
}: {
  label: string;
  hint: string;
  on: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="settingRow"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
    >
      <span>
        <span className="block text-sm font-semibold text-primary">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
      <span className={cn('relative h-6 w-11 rounded-full', on ? 'bg-positive' : 'bg-line-strong/40')}>
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white', on ? 'left-5' : 'left-0.5')} />
      </span>
    </Button>
  );
}

function RadioRow<T extends string | number>({
  label,
  options,
  selected,
  onSelect,
  disabled,
  className,
  children,
}: {
  label: string;
  options: readonly T[];
  selected: T;
  onSelect: (value: T) => void;
  disabled?: boolean;
  className: string;
  children: (ctx: { tabIndexFor: (value: T) => number }) => ReactNode;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const { onKeyDown, tabIndexFor } = useRadioGroupKeyboard({
    options,
    selected,
    onSelect,
    groupRef,
    disabled,
  });
  return (
    <div ref={groupRef} role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={className}>
      {children({ tabIndexFor })}
    </div>
  );
}
