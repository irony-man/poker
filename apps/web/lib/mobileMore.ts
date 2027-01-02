'use client';

import { create } from 'zustand';

type MobileMoreState = {
  open: boolean;
  setOpen: (open: boolean) => void;
};

/** Shared open state for the mobile More sheet (bottom-bar More tab). */
export const useMobileMore = create<MobileMoreState>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));
