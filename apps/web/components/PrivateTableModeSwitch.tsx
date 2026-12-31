'use client';

import Link from 'next/link';
import { ShellIcon } from '@/components/ShellIcon';

/** Host / Join switcher for the Private Tables page. */
export function PrivateTableModeSwitch({
  mode,
  hostVisible,
  joinVisible,
}: {
  mode: 'host' | 'join';
  hostVisible: boolean;
  joinVisible: boolean;
}) {
  if (!hostVisible || !joinVisible) return null;

  return (
    <nav className="private-table-mode" aria-label="Private table mode">
      {mode === 'host' ? (
        <span className="private-table-mode-btn private-table-mode-btn-active" aria-current="page">
          <ShellIcon name="host" size={20} />
          Host a table
        </span>
      ) : (
        <Link href="/host" className="private-table-mode-btn private-table-mode-btn-idle">
          <ShellIcon name="host" size={20} />
          Host a table
        </Link>
      )}
      {mode === 'join' ? (
        <span className="private-table-mode-btn private-table-mode-btn-active" aria-current="page">
          <ShellIcon name="join" size={20} />
          Join with code
        </span>
      ) : (
        <Link href="/join" className="private-table-mode-btn private-table-mode-btn-idle">
          <ShellIcon name="join" size={20} />
          Join with code
        </Link>
      )}
    </nav>
  );
}
