'use client';

import { Button } from '@/components/ui';
import { MessagesInbox } from './MessagesInbox';
import { MessageThread } from './MessageThread';

/**
 * Responsive messages layout:
 * - Desktop (`lg:`): side-by-side split view (inbox on left, active thread on right).
 * - Mobile (`< lg`): full-width single view (inbox on `/messages`, thread on `/messages/[peerUserId]`).
 */
export function MessagesWorkspace({
  peerUserId = null,
  disabled,
}: {
  peerUserId?: string | null;
  disabled: boolean;
}) {
  return (
    <div className="flex h-[calc(100dvh-10.5rem)] min-h-[32rem] w-full overflow-hidden rounded-[24px] border border-line bg-page shadow-elev-sm md:h-[calc(100dvh-7rem)] lg:rounded-none lg:border-0 lg:shadow-none">
      {/* Left pane: Inbox — 340px on desktop (sidebar + inbox + thread = 3-pane) */}
      <div
        className={`min-h-0 flex-col border-line bg-panel lg:flex lg:w-[340px] lg:shrink-0 lg:border-r ${
          peerUserId ? 'hidden' : 'flex w-full'
        }`}
      >
        <MessagesInbox disabled={disabled} activePeerUserId={peerUserId} embedded />
      </div>

      {/* Right pane: Thread — always visible on desktop; visible on mobile only when a thread is open */}
      <div
        className={`min-h-0 min-w-0 flex-1 flex-col ${
          peerUserId ? 'flex w-full' : 'hidden lg:flex'
        }`}
      >
        {peerUserId ? (
          <MessageThread peerUserId={peerUserId} disabled={disabled} embedded />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-sidebar">
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <div>
              <p className="font-display text-lg font-bold text-primary">
                Select a conversation
              </p>
              <p className="mt-1 max-w-xs text-sm text-muted">
                Pick a thread from the left or start a new message with a friend.
              </p>
            </div>
            <Button href="/messages/new" className="mt-1">
              New message
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
