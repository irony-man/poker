'use client';

import { useCallback, useRef, useState } from 'react';
import { BotChatPanel, type BotChatHandle } from '@/components/BotChatPanel';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { BOT_CHAT_STARTER_PROMPTS } from '@/lib/api/botChat';
import { useLobbySession } from '@/lib/useLobbySession';
import { usePageHeading } from '@/lib/usePageHeading';
import { Button } from '@/components/ui/Button';

export default function ChatPage() {
  const { authReady, signedIn } = useLobbySession();
  const pageHeading = usePageHeading('chat');
  const chatRef = useRef<BotChatHandle>(null);
  const [starters, setStarters] = useState<string[]>(() => [...BOT_CHAT_STARTER_PROMPTS]);

  const onStarters = useCallback((next: string[]) => {
    if (next.length) setStarters(next);
  }, []);

  if (!authReady) {
    return <PageSkeleton variant="default" label="Loading…" />;
  }

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth fillHeight>
      <div className="grid min-h-0 flex-1 overflow-hidden rounded-[24px] border border-line bg-panel lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
        <aside className="flex flex-col bg-[#1E0536] p-5 text-white lg:p-6">
          <div className="flex items-center justify-between gap-2 lg:hidden">
            <Button href="/messages" variant="iconOnChrome" size="icon" aria-label="Back to messages">
              ‹
            </Button>
            <Button
              variant="choiceOnChrome"
              type="button"
              className="px-3 py-1.5 text-xs"
              onClick={() => chatRef.current?.clear()}
            >
              Clear
            </Button>
          </div>
          <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[#E8C15A] lg:mt-0">BanterBot mode</p>
          <h1 className="mt-2 whitespace-pre-line font-display text-3xl font-bold leading-none lg:text-4xl">
            {pageHeading.heading}
          </h1>
          <p className="mt-3 text-sm text-white/75">
            {pageHeading.subtitle}
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/art/art-solo-bots.webp" alt="" className="mx-auto mt-4 max-h-36 object-contain lg:mt-auto lg:max-h-56" />
          {signedIn ? (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 lg:hidden" role="group" aria-label="Quick starters">
              {starters.slice(0, 3).map((prompt) => (
                <Button
                  variant="choiceOnChrome"
                  key={`m-${prompt}`}
                  type="button"
                  onClick={() => chatRef.current?.send(prompt)}
                  className="shrink-0 px-3 py-1.5 text-xs"
                >
                  {prompt.length > 28 ? `${prompt.slice(0, 26)}…` : prompt}
                </Button>
              ))}
            </div>
          ) : null}
          <div className="mt-4 hidden lg:block">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#E8C15A]">Quick starters</p>
            <div className="mt-2 flex flex-col gap-2">
              {starters.slice(0, 3).map((prompt) => (
                <Button
                  variant="choiceOnChrome"
                  key={prompt}
                  type="button"
                  disabled={!signedIn}
                  onClick={() => chatRef.current?.send(prompt)}
                  className="h-auto w-full justify-start rounded-xl px-3 py-2.5 text-left"
                >
                  {prompt}
                </Button>
              ))}
            </div>
          </div>
        </aside>
        <div className="bot-chat-page min-h-0 bg-panel">
          <BotChatPanel ref={chatRef} disabled={!signedIn} onStarters={onStarters} />
        </div>
      </div>
    </LobbyPageShell>
  );
}
