'use client';

import { create } from 'zustand';
import type { DmConversation, DmMessage } from '@poker/protocol';

interface DmsState {
  conversations: DmConversation[];
  /** Active thread messages keyed by peer user id. */
  threads: Record<string, DmMessage[]>;
  applyConversation: (conversation: DmConversation) => void;
  applyMessage: (message: DmMessage, conversation: DmConversation) => void;
  setConversations: (conversations: DmConversation[]) => void;
  setThread: (peerUserId: string, messages: DmMessage[]) => void;
  prependThread: (peerUserId: string, older: DmMessage[]) => void;
  reset: () => void;
}

function upsertConversation(
  list: DmConversation[],
  conversation: DmConversation,
): DmConversation[] {
  const without = list.filter((c) => c.id !== conversation.id);
  const next = [conversation, ...without];
  return next.sort((a, b) => {
    const at = a.lastMessageAt ?? '';
    const bt = b.lastMessageAt ?? '';
    return bt.localeCompare(at);
  });
}

export const useDms = create<DmsState>((set, get) => ({
  conversations: [],
  threads: {},

  setConversations: (conversations) => set({ conversations }),

  applyConversation: (conversation) =>
    set({ conversations: upsertConversation(get().conversations, conversation) }),

  applyMessage: (message, conversation) => {
    const peerUserId = conversation.peer.userId;
    const existing = get().threads[peerUserId] ?? [];
    const messages = existing.some((m) => m.id === message.id)
      ? existing
      : [...existing, message].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    set({
      conversations: upsertConversation(get().conversations, conversation),
      threads: { ...get().threads, [peerUserId]: messages },
    });
  },

  setThread: (peerUserId, messages) =>
    set({ threads: { ...get().threads, [peerUserId]: messages } }),

  prependThread: (peerUserId, older) => {
    const existing = get().threads[peerUserId] ?? [];
    const seen = new Set(existing.map((m) => m.id));
    const merged = [...older.filter((m) => !seen.has(m.id)), ...existing];
    set({ threads: { ...get().threads, [peerUserId]: merged } });
  },

  reset: () => set({ conversations: [], threads: {} }),
}));
