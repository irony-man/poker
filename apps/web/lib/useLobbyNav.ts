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
let loadPromise: Promise<void> | null = null;

/** One shared /api/site read for sidebar, tab bar, and game catalog. */
function ensureSiteShell(): Promise<void> {
  if (lastLoaded && lastGames && lastMobileTabs) return Promise.resolve();
  if (loadPromise) return loadPromise;

  loadPromise = fetchPublicSite()
    .then((data) => {
      lastLoaded = normalizeLobbyNavConfig(data.lobbyNav);
      lastGames = normalizeGameCatalog(data.gameCatalog);
      lastMobileTabs = normalizeMobileTabBarConfig(data.mobileTabBar);
    })
    .catch(() => {
      /* Keep defaults so the shell can still render after a failed load. */
      lastLoaded ??= DEFAULT_LOBBY_NAV;
      lastGames ??= DEFAULT_GAME_CATALOG;
      lastMobileTabs ??= DEFAULT_MOBILE_TAB_BAR;
    })
    .finally(() => {
      loadPromise = null;
    });

  return loadPromise;
}

/** True once Admin → Sidebar config has resolved (or failed back to defaults). */
export function useLobbyShellReady(): boolean {
  const [ready, setReady] = useState(() => lastLoaded != null);

  useEffect(() => {
    if (lastLoaded != null) {
      setReady(true);
      return;
    }
    let cancelled = false;
    void ensureSiteShell().then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return ready;
}

/** Sidebar order + visibility from /api/site (Admin → Sidebar); defaults until it loads. */
export function useLobbyNav(): LobbyNavConfig {
  const [config, setConfig] = useState<LobbyNavConfig>(() => lastLoaded ?? DEFAULT_LOBBY_NAV);

  useEffect(() => {
    let cancelled = false;
    void ensureSiteShell().then(() => {
      if (!cancelled && lastLoaded) setConfig(lastLoaded);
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
    void ensureSiteShell().then(() => {
      if (!cancelled && lastMobileTabs) setConfig(lastMobileTabs);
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
    void ensureSiteShell().then(() => {
      if (!cancelled && lastGames) setConfig(lastGames);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return config;
}
