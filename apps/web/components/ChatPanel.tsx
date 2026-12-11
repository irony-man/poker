'use client';

import { useEffect, useRef, useState } from 'react';
import { isBotUserId } from '@poker/engine';
import { AppleEmoji, AppleEmojiText } from '@/components/AppleEmoji';
import { Button, TextField } from '@/components/ui';
import { ALL_EMOJIS, FREQUENT } from '@/lib/emojiCatalog';
import { useSession } from '@/lib/store';
import { formatShortcutKey, useKeyboardShortcuts } from '@/lib/keyboardShortcuts';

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
  const [draft, setDraft] = useState('');
  const [tab, setTab] = useState<'chat' | 'log'>('chat');
  const [usersOnly, setUsersOnly] = useState(false);
  const talk = chat.filter(
    (m) => m.userId !== 'system' && (!usersOnly || !isBotUserId(m.userId)),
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

      <div className="shrink-0 border-t border-white/10 px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3">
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
