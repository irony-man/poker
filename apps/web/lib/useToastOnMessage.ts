'use client';

import { useEffect } from 'react';
import { toast, type ToastKind } from '@/lib/toast';

/** Forward a one-shot screen message to the global toast stack. */
export function useToastOnMessage(
  message: string | null | undefined,
  kind: ToastKind = 'error',
) {
  useEffect(() => {
    const text = message?.trim();
    if (!text) return;
    toast[kind](text);
  }, [message, kind]);
}
