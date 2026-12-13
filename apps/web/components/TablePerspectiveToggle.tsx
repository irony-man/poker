'use client';

import { Button } from '@/components/ui';
import {
  loadSavedTablePerspective,
  saveTablePerspective,
  type TablePerspective,
} from '@/lib/tablePerspectivePref';
import { useTablePerspective } from '@/lib/useTablePerspective';

/** Compact 2D / 3D view toggle for the in-hand top bar. */
export function TablePerspectiveToggle({ compact = false }: { compact?: boolean }) {
  const perspective = useTablePerspective();
  const next: TablePerspective = perspective === '3d' ? '2d' : '3d';

  return (
    <Button
      type="button"
      variant="chrome"
      size={compact ? 'icon' : 'sm'}
      onClick={() => saveTablePerspective(next)}
      aria-pressed={perspective === '3d'}
      aria-label={perspective === '3d' ? 'Switch to flat 2D table' : 'Switch to 3D tilted table'}
      title={perspective === '3d' ? 'View: 3D (tap for 2D)' : 'View: 2D (tap for 3D)'}
    >
      {compact ? (perspective === '3d' ? '3D' : '2D') : perspective === '3d' ? '3D view' : '2D view'}
    </Button>
  );
}

/** Ensure a saved preference is applied once on first table mount (SSR-safe). */
export function ensureTablePerspectiveHydrated(): TablePerspective {
  return loadSavedTablePerspective();
}
