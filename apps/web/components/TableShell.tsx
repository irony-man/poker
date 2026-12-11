'use client';
import { Button } from '@/components/ui';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { AppleEmoji } from './AppleEmoji';
import { ChatPanel } from './ChatPanel';
import { FloatingActionDock } from './FloatingActionDock';
import { MobileQuickReactions } from './MobileQuickReactions';
import { OnlineFriendsOverlay } from './OnlineFriends';
import { useSeatActionAutoClear, useTableNoticeToasts } from './TableActionToast';
import { useSession } from '@/lib/store';
import { useIsLandscapePhone, useIsNarrow } from '@/lib/tableLayout';
import { useSheetSwipe } from '@/lib/useSheetSwipe';

const STORAGE_KEY = 'felt-chat-open';
const CHAT_WIDTH_KEY = 'felt-chat-width';
const DEFAULT_CHAT_WIDTH = 336; // 21rem
const MIN_CHAT_WIDTH = 260;
const MAX_CHAT_WIDTH_CAP = 560;

function loadChatWidth(): number {
  try {
    const raw = localStorage.getItem(CHAT_WIDTH_KEY);
    if (!raw) return DEFAULT_CHAT_WIDTH;
    const n = Math.floor(Number(raw));
    if (!Number.isFinite(n)) return DEFAULT_CHAT_WIDTH;
    return Math.min(MAX_CHAT_WIDTH_CAP, Math.max(MIN_CHAT_WIDTH, n));
  } catch {
    return DEFAULT_CHAT_WIDTH;
  }
}

function saveChatWidth(width: number) {
  try {
    localStorage.setItem(CHAT_WIDTH_KEY, String(Math.round(width)));
  } catch {
    /* ignore */
  }
}

function maxChatWidth(): number {
  if (typeof window === 'undefined') return MAX_CHAT_WIDTH_CAP;
  // Leave at least ~420px for the felt table.
  return Math.min(MAX_CHAT_WIDTH_CAP, Math.max(MIN_CHAT_WIDTH, window.innerWidth - 420));
}

function clampChatWidth(width: number): number {
  return Math.min(maxChatWidth(), Math.max(MIN_CHAT_WIDTH, Math.round(width)));
}

function EmojiOverlay() {
  const burst = useSession((s) => s.emojiBurst);
  if (!burst) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center">
      <div className="flex flex-col items-center gap-2 animate-bounce">
        <span className="drop-shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
          <AppleEmoji emoji={burst.emoji} size={72} decorative />
        </span>
        <span className="rounded-full border border-subtle/40 bg-sidebar/90 px-3 py-1 text-xs font-display font-semibold uppercase tracking-wider text-on-chrome backdrop-blur">
          {burst.name}
        </span>
      </div>
    </div>
  );
}

/** Table + full-height chat sidebar (drawer on phone portrait/landscape). */
export function TableShell({
  children,
  onSend,
  onEmoji,
  chatOpen,
  onChatOpenChange,
  actions,
  actionsExpanded = false,
  tableColorId = 0,
  dockActions = true,
  voice,
  chatEmptyHint,
  chatFocusRequestId = 0,
  lobbyMode = false,
}: {
  children: ReactNode;
  onSend: (text: string) => void;
  onEmoji: (emoji: string) => void;
  /** Controlled mobile chat drawer (optional). */
  chatOpen?: boolean;
  onChatOpenChange?: (open: boolean) => void;
  /** Action controls (ActionControls). Always floated over the table — never docked in chat. */
  actions?: ReactNode;
  actionsExpanded?: boolean;
  /** Viewer table theme preset (0–8). Scopes `.table-theme` CSS tokens. */
  tableColorId?: number;
  /** When false, actions are rendered by the table (stacked HUD) instead of the dock. */
  dockActions?: boolean;
  /** Compact voice controls for the phone comms strip (online tables). */
  voice?: ReactNode;
  chatEmptyHint?: string;
  /** Increment to open chat and focus the composer. */
  chatFocusRequestId?: number;
  /** When true, host layout owns desktop chat & bottom strip (waiting lobby). */
  lobbyMode?: boolean;
}) {
  const narrow = useIsNarrow();
  const landscape = useIsLandscapePhone();
  const sessionToken = useSession((s) => s.sessionToken);
  const playerChatCount = useSession((s) =>
    s.chat.reduce((n, m) => n + (m.userId === 'system' ? 0 : 1), 0),
  );
  const [seenChat, setSeenChat] = useState(0);
  const signedIn = !!sessionToken;
  const [internalMobileOpen, setInternalMobileOpen] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [chatWidth, setChatWidth] = useState(DEFAULT_CHAT_WIDTH);
  const [resizing, setResizing] = useState(false);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const mobileOpen = chatOpen ?? internalMobileOpen;
  const setMobileOpen = onChatOpenChange ?? setInternalMobileOpen;
  const chatSwipe = useSheetSwipe({
    enabled: narrow && mobileOpen,
    onClose: () => setMobileOpen(false),
    maxSheetWidth: 1101,
  });
  useSeatActionAutoClear();
  useTableNoticeToasts();

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === '0') setDesktopOpen(false);
      if (raw === '1') setDesktopOpen(true);
    } catch {
      /* ignore */
    }
    // Actions used to be dockable inside chat; that placement is gone, so
    // drop the stale preference instead of resurrecting the squeezed dock.
    try {
      localStorage.removeItem('felt-action-placement');
    } catch {
      /* ignore */
    }
    setChatWidth(loadChatWidth());
  }, []);

  // Clamp when the viewport shrinks so chat never eats the whole table.
  useEffect(() => {
    if (narrow) return;
    const onResize = () => setChatWidth((w) => clampChatWidth(w));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [narrow]);

  function setChatVisible(visible: boolean) {
    setDesktopOpen(visible);
    try {
      localStorage.setItem(STORAGE_KEY, visible ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (!chatFocusRequestId) return;
    if (narrow) {
      setMobileOpen(true);
    } else {
      setChatVisible(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open chat on hotkey bump
  }, [chatFocusRequestId, narrow, setMobileOpen]);

  const onResizePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { startX: e.clientX, startWidth: chatWidth };
      setResizing(true);
    },
    [chatWidth],
  );

  const onResizePointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    // Dragging the left edge: move left → wider chat.
    const next = clampChatWidth(drag.startWidth + (drag.startX - e.clientX));
    setChatWidth(next);
  }, []);

  const endResize = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setResizing(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    setChatWidth((w) => {
      const clamped = clampChatWidth(w);
      saveChatWidth(clamped);
      return clamped;
    });
  }, []);

  /** Actions always float over the table; the chat column is chat-only. */
  const showFloat = dockActions && !!actions;
  const chatVisible = narrow ? mobileOpen : desktopOpen;
  const [dockHeight, setDockHeight] = useState(0);
  const onDockHeight = useCallback((h: number) => {
    setDockHeight((prev) => (Math.abs(prev - h) < 1 ? prev : Math.ceil(h)));
  }, []);
  /**
   * Safe area under the felt for the floating dock, so the hero seat (bottom
   * centre) is never covered. The dock measures itself (idle, sizing and
   * roster states are all different heights); the class is only the
   * first-paint fallback before that measurement lands.
   */
  const floatSafeArea =
    showFloat && !landscape
      ? actionsExpanded
        ? 'pb-[9.25rem] sm:pb-[8.75rem]'
        : 'pb-[5.25rem] sm:pb-[4.75rem]'
      : '';
  const floatSafeStyle =
    showFloat && !landscape && dockHeight > 0
      ? { paddingBottom: dockHeight + 16 }
      : undefined;
  const unreadChat = Math.max(0, playerChatCount - seenChat);

  useEffect(() => {
    if (chatVisible) setSeenChat(playerChatCount);
  }, [chatVisible, playerChatCount]);

  return (
    <div
      className={`table-theme relative flex h-full min-h-0 flex-1 overflow-hidden ${
        resizing ? 'select-none' : ''
      }`}
      data-table-color={tableColorId}
    >
      <EmojiOverlay />

      <div
        className={`relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-chrome [--on-chrome:255_255_255] ${
          landscape && showFloat ? 'flex-row' : 'flex-col'
        }`}
        style={{
          backgroundImage:
            'radial-gradient(ellipse at 42% 40%, rgb(var(--felt-mid) / 0.55), rgb(var(--bg-chrome)) 68%)',
        }}
      >
        <div
          className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${floatSafeArea}`}
          style={floatSafeStyle}
        >
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
          {narrow && !lobbyMode && !mobileOpen ? (
            <div className="flex shrink-0 items-center gap-2 px-3 pb-1.5">
              <Button variant="unstyled"
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-[13px] font-semibold text-on-chrome"
                aria-label="Open chat"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path
                    d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                {unreadChat > 0 ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
                    {unreadChat > 9 ? '9+' : unreadChat}
                  </span>
                ) : null}
              </Button>
              {voice ? <div className="ml-auto shrink-0">{voice}</div> : null}
            </div>
          ) : null}
          {narrow && !lobbyMode ? <MobileQuickReactions onEmoji={onEmoji} /> : null}
          {!lobbyMode ? <OnlineFriendsOverlay signedIn={signedIn} /> : null}
        </div>
        {showFloat ? (
          <FloatingActionDock expanded={actionsExpanded} label="Actions" onHeightChange={onDockHeight}>
            {actions}
          </FloatingActionDock>
        ) : null}
      </div>

      {!narrow && !lobbyMode && desktopOpen ? (
        <aside
          className="play-chat-column relative flex shrink-0 flex-col overflow-hidden border-l border-white/10 bg-chrome text-on-chrome shadow-[-8px_0_28px_rgb(0_0_0/0.35)] [--on-chrome:255_255_255]"
          style={{ width: chatWidth }}
        >
          {/* Drag handle on the left edge — laptop resize */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chat panel"
            aria-valuenow={chatWidth}
            aria-valuemin={MIN_CHAT_WIDTH}
            aria-valuemax={maxChatWidth()}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setChatWidth((w) => {
                  const next = clampChatWidth(w + 16);
                  saveChatWidth(next);
                  return next;
                });
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                setChatWidth((w) => {
                  const next = clampChatWidth(w - 16);
                  saveChatWidth(next);
                  return next;
                });
              } else if (e.key === 'Home') {
                e.preventDefault();
                setChatWidth(MIN_CHAT_WIDTH);
                saveChatWidth(MIN_CHAT_WIDTH);
              } else if (e.key === 'End') {
                e.preventDefault();
                const max = maxChatWidth();
                setChatWidth(max);
                saveChatWidth(max);
              }
            }}
            onPointerDown={onResizePointerDown}
            onPointerMove={onResizePointerMove}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            className={`absolute inset-y-0 left-0 z-20 w-3 -translate-x-1.5 cursor-col-resize touch-none ${
              resizing ? 'bg-sidebar/15' : 'bg-transparent hover:bg-sidebar/10'
            }`}
            title="Drag to resize chat"
          >
            <span
              className={`pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition ${
                resizing ? 'bg-sidebar/50' : 'bg-sidebar/20'
              }`}
              aria-hidden
            />
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <ChatPanel
              onSend={onSend}
              onEmoji={onEmoji}
              onClose={() => setChatVisible(false)}
              closeLabel="Hide"
              emptyHint={chatEmptyHint}
              focusRequestId={chatFocusRequestId}
            />
          </div>
        </aside>
      ) : null}

      {!narrow && !lobbyMode && !desktopOpen ? (
        <Button variant="unstyled"
          type="button"
          onClick={() => setChatVisible(true)}
          className="play-chat-toggle fixed right-4 top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-2 rounded-full border border-white/20 bg-chrome px-3 py-5 text-[10px] font-display font-bold uppercase tracking-[0.18em] text-on-chrome shadow-[0_10px_28px_rgb(0_0_0/0.35)] [--on-chrome:255_255_255]"
          style={{ writingMode: 'vertical-rl' }}
          title="Show chat"
        >
          Chat
        </Button>
      ) : null}

      {/* Floating Chat CTA only when not controlled by table overflow */}
      {narrow && chatOpen === undefined && (
        <Button variant="unstyled"
          type="button"
          onClick={() => setMobileOpen(true)}
          className="play-chat-toggle fixed right-2 top-2 z-40 flex h-11 min-w-11 items-center justify-center rounded-full border border-white/20 bg-chrome px-3.5 text-[10px] font-display font-bold uppercase tracking-wider text-on-chrome [--on-chrome:255_255_255]"
        >
          Chat
        </Button>
      )}

      {narrow && mobileOpen && (
        <div className="fixed inset-0 z-50 flex items-end">
          <Button variant="unstyled"
            type="button"
            aria-label="Close chat"
            className="absolute inset-0 bg-black/55"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            {...chatSwipe.panelProps}
            style={chatSwipe.sheetStyle}
            className="play-chat-column relative z-10 flex max-h-[min(78dvh,36rem)] w-full flex-col overflow-hidden rounded-t-[22px] border border-white/10 bg-chrome text-on-chrome shadow-[0_-16px_40px_rgb(0_0_0/0.45)] [--on-chrome:255_255_255] pb-[env(safe-area-inset-bottom)]"
          >
            <div
              {...chatSwipe.handleProps}
              className="mx-auto flex w-full shrink-0 cursor-grab touch-none justify-center pb-1 pt-2 active:cursor-grabbing"
              aria-hidden
            >
              <span className="h-1 w-10 rounded-full bg-white/30" />
            </div>
            <ChatPanel
              onSend={onSend}
              onEmoji={onEmoji}
              onClose={() => setMobileOpen(false)}
              closeLabel="Close"
              emptyHint={chatEmptyHint}
              focusRequestId={chatFocusRequestId}
            />
          </aside>
        </div>
      )}
    </div>
  );
}
