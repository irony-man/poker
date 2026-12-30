'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  clearOfflineSession,
  loadOfflineSession,
  type OfflineSessionSnapshot,
} from '@/lib/offlineSession';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { BotCatalog } from '@/features/offline/BotCatalog';
import { OfflineArena } from '@/features/offline/OfflineArena';
import { defaultBotGroupId } from '@/lib/botCatalog';
import {
  fetchPublicBotGroupsWithLabels,
  type BotGroupLabels,
  type PublicBotGroup,
  type PublicBotGroupsResult,
} from '@/lib/api';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { useHydratedSearchParams } from '@/lib/useHydratedSearchParams';
import { useLobbySession } from '@/lib/useLobbySession';
import { useSession } from '@/lib/store';
import { markFeatureSeen } from '@/lib/newFeatures';

export function SoloLobby({
  initialBots,
  guide,
}: {
  /** Server-rendered lineups; refreshed on the client after hydration. */
  initialBots: PublicBotGroupsResult;
  guide?: ReactNode;
}) {
  const router = useRouter();
  const searchParams = useHydratedSearchParams();
  const { signedIn, name } = useLobbySession();
  const userId = useSession((s) => s.userId);
  const [offlineSeats, setOfflineSeats] = useState(6);
  const [botGroups, setBotGroups] = useState<PublicBotGroup[]>(initialBots.groups);
  const [botGroupLabels, setBotGroupLabels] = useState<BotGroupLabels>(initialBots.labels);
  const [botGroupId, setBotGroupId] = useState<string | null>(() => defaultBotGroupId(initialBots.groups));
  const [groupsReady, setGroupsReady] = useState(initialBots.groups.length > 0);
  const [savedSession, setSavedSession] = useState<OfflineSessionSnapshot | null>(null);
  const [playerName, setPlayerName] = useState('');

  useEffect(() => {
    setSavedSession(loadOfflineSession());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicBotGroupsWithLabels()
      .then((live) => {
        if (cancelled) return;
        const { groups, labels } = live.groups.length > 0 ? live : initialBots;
        setBotGroups(groups);
        setBotGroupLabels(labels);
        const fromUrl = searchParams.get('botGroup');
        setBotGroupId((current) => {
          if (fromUrl && groups.some((group) => group.id === fromUrl)) return fromUrl;
          if (current && groups.some((group) => group.id === current)) return current;
          return defaultBotGroupId(groups);
        });
      })
      .finally(() => {
        if (!cancelled) setGroupsReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams, initialBots]);

  useEffect(() => {
    if (botGroups.length > 0) markFeatureSeen('solo-bot-groups');
  }, [botGroups.length]);

  const displayName = name.trim() || 'Player';

  useEffect(() => {
    setPlayerName((current) => (current.trim() ? current : displayName));
  }, [displayName]);

  function goOffline(opts: {
    resume?: boolean;
    seats?: number;
    botGroup?: string | null;
    name?: string;
  }) {
    enterMobileFullscreen();
    const params = new URLSearchParams({
      name: (opts.name ?? playerName).trim() || displayName,
      seats: String(opts.seats ?? offlineSeats),
    });
    const group = opts.botGroup !== undefined ? opts.botGroup : botGroupId;
    if (group) params.set('botGroup', group);
    if (opts.resume) params.set('resume', '1');
    router.push(`/offline?${params.toString()}`);
  }

  function selectBotGroup(id: string) {
    setBotGroupId(id);
    const params = new URLSearchParams(searchParams.toString());
    params.set('botGroup', id);
    router.replace(`/solo?${params.toString()}`, { scroll: false });
  }

  function onStart() {
    clearOfflineSession();
    setSavedSession(null);
    goOffline({});
  }

  function onPlayGroup(id: string) {
    clearOfflineSession();
    setSavedSession(null);
    setBotGroupId(id);
    goOffline({ botGroup: id });
  }

  function onResume() {
    if (!savedSession) return;
    goOffline({
      resume: true,
      seats: savedSession.seats,
      botGroup: savedSession.botGroupId,
      name: playerName.trim() || displayName || savedSession.playerName,
    });
  }

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth={false}>
      <OfflineArena
        signedIn={signedIn}
        displayName={playerName}
        onNameChange={setPlayerName}
        heroUserId={signedIn ? userId : null}
        seats={offlineSeats}
        onSeats={setOfflineSeats}
        groups={botGroups}
        labels={botGroupLabels}
        groupsReady={groupsReady}
        selectedId={botGroupId}
        onSelectGroup={selectBotGroup}
        savedSession={savedSession}
        onStart={onStart}
        onResume={onResume}
      >
        <BotCatalog groups={botGroups} labels={botGroupLabels} onPlay={onPlayGroup} />
        {guide}
      </OfflineArena>
    </LobbyPageShell>
  );
}
