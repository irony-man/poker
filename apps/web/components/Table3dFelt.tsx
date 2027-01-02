'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { TablePerspective } from '@/lib/tablePerspectivePref';

/**
 * Optional CSS-3D tilted poker oval under an upright content layer.
 * When perspective is `2d`, desktop children sit above the felt oval so seats are never clipped by the rim.
 */
export function Table3dStage({
  perspective,
  stacked = false,
  narrow = false,
  className,
  children,
}: {
  perspective: TablePerspective;
  /** Stacked mobile layout uses a looser oval. */
  stacked?: boolean;
  narrow?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const is3d = perspective === '3d';

  if (!is3d) {
    if (!stacked && !narrow) {
      return (
        <div className={cn('absolute inset-0', className)}>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-hidden felt-surface table-rim rounded-[999px] border-[8px] shadow-[0_24px_64px_rgb(0_0_0/0.55)]"
          />
          {children}
        </div>
      );
    }
    return (
      <div
        className={cn(
          stacked ? 'absolute inset-0 overflow-hidden' : 'absolute inset-0 overflow-hidden felt-surface',
          className,
        )}
      >
        {children}
      </div>
    );
  }

  return (
    <div className={cn('table3d-scene absolute inset-0 overflow-hidden', className)}>
      <div className="table3d-shadow" aria-hidden />
      <div className="table3d-oval" aria-hidden>
        <div className="table3d-oval-felt felt-surface relative">
          <div className="table3d-oval-line" />
        </div>
      </div>
      <div className="table3d-content">{children}</div>
    </div>
  );
}
