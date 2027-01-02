'use client';

import { Button } from '@/components/ui';
import { authHref } from '@/lib/authRedirect';
import { MessagesInbox } from './MessagesInbox';
import { MessageThread } from './MessageThread';

/**
 * Responsive messages layout:
 * - Desktop (`lg:`): side-by-side split view (inbox on left, active thread on right).
 * - Mobile (`< lg`): full-width single view (inbox on `/messages`, thread on `/messages/[peerUserId]`).
 *
 * Visual shell matches Host / Arcade: white paper card, ink outline, hard offset shadow via tokens.
 */
export function MessagesWorkspace({
  peerUserId = null,
  disabled,
}: {
  peerUserId?: string | null;
  disabled: boolean;
}) {
  return (
    <div className="messages-workspace flex h-full min-h-0 w-full flex-1 overflow-hidden bg-white">
      {disabled ? (
        <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-3 bg-[rgb(var(--lobby-card))]/40 px-6 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-line bg-white text-sidebar shadow-soft">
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
          <p className="font-display text-lg font-bold text-primary">Sign in to message friends</p>
          <p className="max-w-xs text-sm text-muted">
            Private chats and table invites unlock once you have an account.
          </p>
          <Button href={authHref('sign-in', '/messages')} variant="gold" className="mt-1">
            Sign in
          </Button>
        </div>
      ) : (
        <>
          <div
            className={`min-h-0 flex-col border-line bg-white lg:flex lg:w-[340px] lg:shrink-0 lg:border-r-2 xl:w-[380px] ${
              peerUserId ? 'hidden' : 'flex w-full'
            }`}
          >
            <MessagesInbox disabled={false} activePeerUserId={peerUserId} embedded />
          </div>

          <div
            className={`min-h-0 min-w-0 flex-1 flex-col bg-[rgb(var(--lobby-card))]/35 ${
              peerUserId ? 'flex w-full' : 'hidden lg:flex'
            }`}
          >
            {peerUserId ? (
              <MessageThread peerUserId={peerUserId} disabled={false} embedded />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-line bg-white text-sidebar shadow-soft">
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
                  <p className="font-display text-lg font-bold text-primary">Select a conversation</p>
                  <p className="mt-1 max-w-xs text-sm text-muted">
                    Pick a thread from the left or start a new message with a friend.
                  </p>
                </div>
                <Button href="/messages/new" variant="gold" className="mt-1">
                  New message
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
