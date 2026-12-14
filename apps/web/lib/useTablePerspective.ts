'use client';

import { useEffect, useState } from 'react';
import {
  loadSavedTablePerspective,
  subscribeTablePerspective,
  type TablePerspective,
} from '@/lib/tablePerspectivePref';

/** Live 2D / 3D table perspective. Persisted in localStorage. */
export function useTablePerspective(): TablePerspective {
  const [perspective, setPerspective] = useState<TablePerspective>(loadSavedTablePerspective);
  useEffect(() => {
    setPerspective(loadSavedTablePerspective());
    return subscribeTablePerspective(setPerspective);
  }, []);
  return perspective;
}
