'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_GAME_CATALOG,
  DEFAULT_LOBBY_NAV,
  DEFAULT_MOBILE_TAB_BAR,
  isLobbyNavVisible,
  normalizeGameCatalog,
  normalizeLobbyNavConfig,
  normalizeMobileTabBarConfig,
  type GameCatalogConfig,
  type LobbyNavConfig,
  type LobbyNavId,
  type MobileTabBarConfig,
} from '@poker/protocol';
import { fetchPublicSite } from '@/lib/api';

let lastLoaded: LobbyNavConfig | null = null;
let lastGames: GameCatalogConfig | null = null;
let lastMobileTabs: MobileTabBarConfig | null = null;

/** Sidebar order + visibility from /api/site (Admin → Sidebar); defaults until it loads. */
export function useLobbyNav(): LobbyNavConfig {
  const [config, setConfig] = useState<LobbyNavConfig>(() => lastLoaded ?? DEFAULT_LOBBY_NAV);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicSite()
      .then((data) => {
        const next = normalizeLobbyNavConfig(data.lobbyNav);
        lastLoaded = next;
        if (!cancelled) setConfig(next);
      })
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return config;
}

export function useLobbyNavVisible(id: LobbyNavId): boolean {
  return isLobbyNavVisible(useLobbyNav(), id);
}

/** Mobile tab-bar shortcuts from /api/site (Admin → Sidebar); defaults until it loads. */
export function useMobileTabBar(): MobileTabBarConfig {
  const [config, setConfig] = useState<MobileTabBarConfig>(
    () => lastMobileTabs ?? DEFAULT_MOBILE_TAB_BAR,
  );

  useEffect(() => {
    let cancelled = false;
    void fetchPublicSite()
      .then((data) => {
        const next = normalizeMobileTabBarConfig(data.mobileTabBar);
        lastMobileTabs = next;
        if (!cancelled) setConfig(next);
      })
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return config;
}

/** Game catalog visibility from /api/site (Admin → Sidebar). All visible until it loads. */
export function useGameCatalog(): GameCatalogConfig {
  const [config, setConfig] = useState<GameCatalogConfig>(() => lastGames ?? DEFAULT_GAME_CATALOG);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicSite()
      .then((data) => {
        const next = normalizeGameCatalog(data.gameCatalog);
        lastGames = next;
        if (!cancelled) setConfig(next);
      })
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return config;
}
