'use client';

import { useEffect, useState } from 'react';
import { loadSavedTableColorId, subscribeTableColorId } from '@/lib/tableColors';

/** Live felt color preference. Updates when Profile or table settings save. */
export function useTableColorId(): number {
  const [id, setId] = useState(0);
  useEffect(() => {
    setId(loadSavedTableColorId());
    return subscribeTableColorId(setId);
  }, []);
  return id;
}
