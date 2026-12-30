'use client';

import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import {
  actionIdForShortcutKey,
  eventShortcutKey,
  isTypingTarget,
  useKeyboardShortcuts,
  type KeyboardShortcutActionId,
} from '@/lib/keyboardShortcuts';

export type PlayHotkeyHandlers = {
  fold: () => void;
  call: () => void;
  check: () => void;
  betRaise: () => void;
  allIn: () => void;
  potThird?: () => void;
  potThreeQuarter?: () => void;
  potFull?: () => void;
  /** When true, letter play hotkeys are ignored (confirm dialog owns Enter). */
  confirmOpen: boolean;
};

export type TableHotkeyHandlers = {
  voiceToggle?: () => void;
  micMute?: () => void;
  chat?: () => void;
  emote?: () => void;
  sfxMute?: () => void;
  help?: () => void;
  ready?: () => void;
  sitOut?: () => void;
  sitIn?: () => void;
  showCards?: () => void;
  handHistory?: () => void;
  niceHand?: () => void;
  leave?: () => void;
};

/**
 * Table-wide remappable hotkeys. Play actions go through {@link playRef};
 * chrome actions use the provided callbacks.
 */
export function useTableHotkeys({
  enabled = true,
  playRef,
  chrome,
}: {
  enabled?: boolean;
  playRef?: RefObject<PlayHotkeyHandlers | null> | MutableRefObject<PlayHotkeyHandlers | null>;
  chrome?: TableHotkeyHandlers;
}) {
  const shortcuts = useKeyboardShortcuts();
  const chromeRef = useRef(chrome);
  chromeRef.current = chrome;

  useEffect(() => {
    if (!enabled) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.repeat) return;
      if (isTypingTarget(e.target)) return;
      if (document.querySelector('[data-table-settings]')) return;

      const key = eventShortcutKey(e);
      if (!key) return;

      const play = playRef?.current;
      if (play?.confirmOpen) return;

      const action = actionIdForShortcutKey(shortcuts, key);
      if (!action) return;

      const runChrome = (id: KeyboardShortcutActionId, fn?: () => void) => {
        if (!fn) return false;
        e.preventDefault();
        fn();
        return true;
      };

      switch (action) {
        case 'fold':
          if (!play) return;
          e.preventDefault();
          play.fold();
          return;
        case 'call':
          if (!play) return;
          e.preventDefault();
          play.call();
          return;
        case 'check':
          if (!play) return;
          e.preventDefault();
          play.check();
          return;
        case 'betRaise':
          if (!play) return;
          e.preventDefault();
          play.betRaise();
          return;
        case 'allIn':
          if (!play) return;
          e.preventDefault();
          play.allIn();
          return;
        case 'potThird':
          if (!play?.potThird) return;
          e.preventDefault();
          play.potThird();
          return;
        case 'potThreeQuarter':
          if (!play?.potThreeQuarter) return;
          e.preventDefault();
          play.potThreeQuarter();
          return;
        case 'potFull':
          if (!play?.potFull) return;
          e.preventDefault();
          play.potFull();
          return;
        case 'voiceToggle':
          runChrome(action, chromeRef.current?.voiceToggle);
          return;
        case 'micMute':
          runChrome(action, chromeRef.current?.micMute);
          return;
        case 'chat':
          runChrome(action, chromeRef.current?.chat);
          return;
        case 'emote':
          runChrome(action, chromeRef.current?.emote);
          return;
        case 'sfxMute':
          runChrome(action, chromeRef.current?.sfxMute);
          return;
        case 'help':
          runChrome(action, chromeRef.current?.help);
          return;
        case 'ready':
          runChrome(action, chromeRef.current?.ready);
          return;
        case 'sitOut':
          runChrome(action, chromeRef.current?.sitOut);
          return;
        case 'sitIn':
          runChrome(action, chromeRef.current?.sitIn);
          return;
        case 'showCards':
          runChrome(action, chromeRef.current?.showCards);
          return;
        case 'handHistory':
          runChrome(action, chromeRef.current?.handHistory);
          return;
        case 'niceHand':
          runChrome(action, chromeRef.current?.niceHand);
          return;
        case 'leave':
          runChrome(action, chromeRef.current?.leave);
          return;
        default:
          return;
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, playRef, shortcuts]);
}
