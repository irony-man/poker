'use client';

import { useEffect, useRef, useState } from 'react';
import { isBotUserId } from '@poker/engine';
import { AppleEmoji, AppleEmojiText } from '@/components/AppleEmoji';
import { Button, TextField } from '@/components/ui';
import { ALL_EMOJIS, FREQUENT } from '@/lib/emojiCatalog';
import { useSession } from '@/lib/store';
import { formatShortcutKey, useKeyboardShortcuts } from '@/lib/keyboardShortcuts';
import {
  MAX_TABLE_CHAT_PRESETS,
  MAX_TABLE_CHAT_PRESET_CHARS,
  useTableChatPresets,
} from '@/lib/tableChatPresets';

function uniqueEmojis(list: string[]) {
  return [...new Set(list)];
}

export function ChatPanel({
  onSend,
  onEmoji,
  onClose,
  closeLabel = 'Hide',
  emptyHint = 'Drop a reaction or say hi when the hand gets interesting.',
  focusRequestId = 0,
}: {
  onSend: (text: string) => void;
  onEmoji: (emoji: string) => void;
  onClose?: () => void;
  closeLabel?: string;
  emptyHint?: string;
  /** Increment to focus the composer (e.g. chat hotkey). */
  focusRequestId?: number;
}) {
  const chat = useSession((s) => s.chat);
  const userId = useSession((s) => s.userId);
  const emojiBurst = useSession((s) => s.emojiBurst);
  const shortcuts = useKeyboardShortcuts();
  const scroller = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [presetsEditorOpen, setPresetsEditorOpen] = useState(false);
  const [presetDrafts, setPresetDrafts] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [tab, setTab] = useState<'chat' | 'log'>('chat');
  const [usersOnly, setUsersOnly] = useState(false);
  const {
    presets,
    isOverridden,
    saveUserPresets,
    resetToAdminDefaults,
  } = useTableChatPresets();
  const talk = chat.filter(
    (m) =>
      m.handSummary != null ||
      (m.userId !== 'system' && (!usersOnly || !isBotUserId(m.userId))),
  );
  const log = chat.filter((m) => m.userId === 'system');
  const rows = tab === 'log' ? log : talk;
  const quick = FREQUENT.slice(0, 6);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [rows.length, tab]);

  useEffect(() => {
    if (!focusRequestId) return;
    queueMicrotask(() => inputRef.current?.focus());
  }, [focusRequestId]);

  const pick = (emoji: string) => {
    onEmoji(emoji);
    setPickerOpen(false);
  };

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
  };

  return (
    <div className="chat-panel-shell relative flex h-full min-h-0 flex-col bg-chrome text-on-chrome [--on-chrome:255_255_255]">
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4">
        <div className="flex items-center gap-4 text-[15px] font-bold">
          <Button variant="unstyled"
            type="button"
            className={tab === 'chat' ? 'border-b-2 border-brass pb-1 text-on-chrome' : 'pb-1 text-white/55'}
            onClick={() => setTab('chat')}
          >
            Chat
          </Button>
          <Button variant="unstyled"
            type="button"
            className={tab === 'log' ? 'border-b-2 border-brass pb-1 text-on-chrome' : 'pb-1 text-white/55'}
            onClick={() => setTab('log')}
          >
            Hand log
          </Button>
        </div>
        <div className="flex items-center gap-1.5">
          {tab === 'chat' ? (
            <Button variant="unstyled"
              type="button"
              aria-pressed={usersOnly}
              onClick={() => setUsersOnly((v) => !v)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                usersOnly
                  ? 'border-brass/60 bg-brass/20 text-brass'
                  : 'border-white/15 bg-white/5 text-white/65 hover:bg-white/10 hover:text-white'
              }`}
            >
              Users only
            </Button>
          ) : null}
          {onClose ? (
            <Button variant="unstyled"
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-white/70 hover:bg-white/10 hover:text-white"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
                <path d="M9 3v18" stroke="currentColor" strokeWidth="2" />
              </svg>
            </Button>
          ) : null}
        </div>
      </header>

      <ul
        ref={scroller}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
        aria-label={tab === 'log' ? 'Hand log' : 'Table chat'}
      >
        {rows.length === 0 ? (
          <li className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
            <p className="font-display text-sm font-semibold text-on-chrome">
              {tab === 'log'
                ? 'No hand notes yet'
                : usersOnly
                  ? 'No user messages yet'
                  : 'Quiet so far'}
            </p>
            <p className="mt-1 max-w-[14rem] text-xs leading-relaxed text-white/60">
              {tab === 'log'
                ? 'Deals, folds, and winners land here.'
                : usersOnly
                  ? 'Bot banter is hidden. Say hi to start the chat.'
                  : emptyHint}
            </p>
          </li>
        ) : (
          rows.map((m, i) => {
            if (m.handSummary) {
              return (
                <li
                  key={`${m.at}-${i}`}
                  className="rounded-xl border border-brass/30 bg-white/[0.06] px-3 py-2.5 text-xs first:mt-auto"
                >
                  <p className="mb-2 font-display text-[10px] font-bold uppercase tracking-[0.16em] text-brass">
                    Hand Complete
                  </p>
                  <div className="space-y-2">
                    {m.handSummary.lines.map((line) => {
                      const netLabel =
                        line.amount > 0
                          ? `+${line.amount}`
                          : line.amount < 0
                            ? `${line.amount}`
                            : '0';
                      const formatCard = (code: string) => {
                        const rank = code.slice(0, -1).replace('T', '10');
                        const suit = code.slice(-1).toLowerCase();
                        const sym =
                          suit === 'h'
                            ? '♥'
                            : suit === 'd'
                              ? '♦'
                              : suit === 'c'
                                ? '♣'
                                : '♠';
                        const isRed = suit === 'h' || suit === 'd';
                        return { rank, sym, isRed };
                      };
                      return (
                        <div
                          key={line.seat}
                          className={`rounded-lg border px-2.5 py-2 ${
                            line.isWinner
                              ? 'border-brass/40 bg-brass/10'
                              : 'border-white/10 bg-black/20'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate font-bold text-on-chrome">
                                {line.name}
                                {line.isSelf ? ' · you' : ''}
                              </span>
                              {line.isWinner ? (
                                <span className="rounded bg-brass/25 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-brass">
                                  Winner
                                </span>
                              ) : null}
                            </div>
                            <span
                              className={`shrink-0 font-display font-bold tabular-nums ${
                                line.amount > 0
                                  ? 'text-emerald-300'
                                  : line.amount < 0
                                    ? 'text-rose-300'
                                    : 'text-white/60'
                              }`}
                            >
                              {netLabel}
                            </span>
                          </div>
                          {line.handName ? (
                            <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/65">
                              {line.handName}
                            </p>
                          ) : null}
                          {(line.holeCards?.length || line.cards?.length) ? (
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                              {line.holeCards && line.holeCards.length > 0 ? (
                                <div className="flex items-center gap-1">
                                  <span className="text-[9px] font-semibold uppercase tracking-wider text-white/50">
                                    Hole
                                  </span>
                                  {line.holeCards.map((c, idx) => {
                                    const { rank, sym, isRed } = formatCard(c);
                                    return (
                                      <span
                                        key={`${c}-${idx}`}
                                        className={`inline-flex items-center rounded bg-white px-1 py-0.5 text-[11px] font-bold leading-none ${
                                          isRed ? 'text-rose-600' : 'text-slate-900'
                                        }`}
                                      >
                                        {rank}
                                        {sym}
                                      </span>
                                    );
                                  })}
                                </div>
                              ) : null}
                              {line.cards && line.cards.length > 0 ? (
                                <div className="flex items-center gap-1">
                                  <span className="text-[9px] font-semibold uppercase tracking-wider text-white/50">
                                    Best
                                  </span>
                                  {line.cards.map((c, idx) => {
                                    const { rank, sym, isRed } = formatCard(c);
                                    return (
                                      <span
                                        key={`${c}-${idx}`}
                                        className={`inline-flex items-center rounded bg-white px-1 py-0.5 text-[11px] font-bold leading-none ${
                                          isRed ? 'text-rose-600' : 'text-slate-900'
                                        }`}
                                      >
                                        {rank}
                                        {sym}
                                      </span>
                                    );
                                  })}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </li>
              );
            }
            if (m.userId === 'system') {
              const showName = Boolean(m.name && m.name !== 'Dealer' && m.name !== 'Table');
              return (
                <li key={`${m.at}-${i}`} className="px-2 py-1 text-center text-xs text-white/60 first:mt-auto">
                  {showName ? <span className="font-semibold text-white/85">{m.name}</span> : null}
                  {showName ? ' ' : null}
                  {m.text}
                </li>
              );
            }
            const mine = m.userId === userId || m.userId === 'offline-human';
            return (
              <li key={`${m.at}-${i}`} className={`flex items-start gap-2.5 first:mt-auto ${mine ? 'flex-row-reverse' : ''}`}>
                <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold uppercase">
                  {(m.name || '?').slice(0, 1)}
                </span>
                <div
                  className={`max-w-[220px] rounded-xl px-3 py-2 ${
                    mine ? 'bg-sidebar' : 'bg-white/10'
                  }`}
                >
                  <p className={`text-xs font-bold ${mine ? 'text-white' : 'text-brass'}`}>{m.name}</p>
                  <p className="text-sm leading-5 text-on-chrome">
                    <AppleEmojiText text={m.text} emojiSize={18} />
                  </p>
                </div>
              </li>
            );
          })
        )}
      </ul>

      {emojiBurst && (
        <div className="pointer-events-none absolute inset-x-0 top-1/4 z-10 flex justify-center">
          <AppleEmoji emoji={emojiBurst.emoji} size={44} decorative />
        </div>
      )}

      {pickerOpen && (
        <div className="absolute inset-x-3 bottom-[8.5rem] z-20 max-h-[50%] overflow-hidden rounded-2xl border border-white/10 bg-chrome shadow-[0_18px_40px_rgb(0_0_0/0.45)]">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brass">Reactions</span>
            <Button variant="unstyled"
              type="button"
              onClick={() => setPickerOpen(false)}
              className="text-[10px] font-semibold uppercase tracking-wider text-white/60 hover:text-white"
            >
              Close
            </Button>
          </div>
          <div className="max-h-[min(40vh,18rem)] overflow-y-auto">
            {ALL_EMOJIS.map((group) => (
              <div key={group.label} className="border-b border-white/8 last:border-b-0">
                <div className="sticky top-0 bg-chrome px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/50">
                  {group.label}
                </div>
                <div className="flex flex-wrap gap-0.5 px-2 pb-2 pt-0.5">
                  {uniqueEmojis(group.emojis).map((e) => (
                    <Button variant="unstyled"
                      key={`${group.label}-${e}`}
                      type="button"
                      onClick={() => pick(e)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/10"
                      aria-label={`React ${e}`}
                    >
                      <AppleEmoji emoji={e} size={22} decorative />
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {presetsEditorOpen && (
        <div className="absolute inset-x-3 bottom-[10.5rem] z-20 max-h-[60%] overflow-hidden rounded-2xl border border-white/10 bg-chrome shadow-[0_18px_40px_rgb(0_0_0/0.45)]">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brass">
              Quick chats
            </span>
            <div className="flex items-center gap-2">
              {isOverridden ? (
                <Button
                  variant="unstyled"
                  type="button"
                  onClick={() => {
                    resetToAdminDefaults();
                    setPresetsEditorOpen(false);
                  }}
                  className="text-[10px] font-semibold uppercase tracking-wider text-white/60 hover:text-white"
                >
                  Reset
                </Button>
              ) : null}
              <Button
                variant="unstyled"
                type="button"
                onClick={() => setPresetsEditorOpen(false)}
                className="text-[10px] font-semibold uppercase tracking-wider text-white/60 hover:text-white"
              >
                Close
              </Button>
            </div>
          </div>
          <div className="max-h-[min(42vh,18rem)] space-y-2 overflow-y-auto p-3">
            {presetDrafts.map((val, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <TextField
                  variant="hud"
                  autoComplete="off"
                  maxLength={MAX_TABLE_CHAT_PRESET_CHARS}
                  value={val}
                  onChange={(e) =>
                    setPresetDrafts((list) => list.map((p, i) => (i === idx ? e.target.value : p)))
                  }
                  placeholder="Quick phrase…"
                  className="min-w-0 flex-1 rounded-lg border-white/20 bg-white/6 px-2.5 py-1.5 text-xs text-on-chrome placeholder:text-white/45"
                />
                <Button
                  variant="unstyled"
                  type="button"
                  disabled={presetDrafts.length <= 1}
                  onClick={() => setPresetDrafts((list) => list.filter((_, i) => i !== idx))}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white disabled:opacity-35"
                  aria-label="Remove preset"
                >
                  ×
                </Button>
              </div>
            ))}
            <div className="flex items-center gap-2 pt-1">
              <Button
                variant="unstyled"
                type="button"
                disabled={presetDrafts.length >= MAX_TABLE_CHAT_PRESETS}
                onClick={() => setPresetDrafts((list) => [...list, ''])}
                className="rounded-lg border border-white/15 bg-white/6 px-2.5 py-1.5 text-[11px] font-semibold text-white/80 hover:bg-white/12 disabled:opacity-40"
              >
                + Add
              </Button>
              <Button
                type="button"
                size="sm"
                className="ml-auto min-h-8 px-3 py-1 text-xs"
                onClick={() => {
                  const cleaned = presetDrafts.map((s) => s.trim()).filter(Boolean);
                  if (cleaned.length > 0) saveUserPresets(cleaned);
                  setPresetsEditorOpen(false);
                }}
              >
                Save
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="shrink-0 border-t border-white/10 px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2.5">
        <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {presets.map((phrase, idx) => (
            <Button
              variant="unstyled"
              key={`${phrase}-${idx}`}
              type="button"
              onClick={() => onSend(phrase)}
              className="shrink-0 rounded-full border border-white/15 bg-white/6 px-2.5 py-1 text-[11px] font-semibold text-white/85 transition hover:border-brass/50 hover:bg-white/12 hover:text-white"
            >
              {phrase}
            </Button>
          ))}
          <Button
            variant="unstyled"
            type="button"
            onClick={() => {
              setPickerOpen(false);
              setPresetDrafts([...presets]);
              setPresetsEditorOpen((open) => !open);
            }}
            className="ml-auto shrink-0 rounded-full border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white/60 hover:bg-white/12 hover:text-white"
            aria-label="Customize quick chats"
            title="Customize quick chats"
          >
            Edit
          </Button>
        </div>
        <div className="mb-2.5 flex items-center gap-1.5">
          {quick.map((e) => (
            <Button variant="unstyled"
              key={e}
              type="button"
              onClick={() => pick(e)}
              className="flex h-9 w-10 items-center justify-center rounded-[10px] bg-white/8 hover:bg-white/15"
              aria-label={`React ${e}`}
            >
              <AppleEmoji emoji={e} size={20} decorative />
            </Button>
          ))}
          <Button variant="unstyled"
            type="button"
            onClick={() => setPickerOpen((open) => !open)}
            className="ml-auto rounded-[10px] px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white/60 hover:text-white"
            aria-expanded={pickerOpen}
            aria-label="All emojis"
          >
            {pickerOpen ? 'Close' : 'More'}
          </Button>
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="relative min-w-0 flex-1">
            <TextField
              variant="hud"
              ref={inputRef}
              name="text"
              autoComplete="off"
              maxLength={280}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Message the table…"
              aria-label="Message the table"
              className="w-full rounded-xl border-white/25 bg-white/6 py-2.5 pl-3 pr-9 text-sm text-on-chrome placeholder:text-white/50 focus:border-brass/70 focus:outline-none"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 inline-flex h-5 min-w-5 -translate-y-1/2 items-center justify-center rounded border border-white/25 px-1 text-[10px] font-bold text-white/70">
              {formatShortcutKey(shortcuts.chat)}
            </span>
          </div>
          <Button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send"
            className="h-11 w-11 shrink-0 px-0 disabled:cursor-not-allowed"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="m22 2-7 20-4-9-9-4Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M22 2 11 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Button>
        </form>
      </div>
    </div>
  );
}
