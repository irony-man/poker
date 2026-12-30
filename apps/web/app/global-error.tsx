'use client';

import { useEffect } from 'react';
import { StatusPageStandalone } from '@/components/StatusPage';
import './globals.css';

/**
 * Root-layout failure boundary. Must render its own <html>/<body> — AppChrome
 * is unavailable here. Reuses the same 5xx status layout as `error.tsx`.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-dvh">
        <StatusPageStandalone kind="server-error" onPrimary={reset} />
      </body>
    </html>
  );
}
