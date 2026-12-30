'use client';

import { useEffect } from 'react';
import { StatusPage } from '@/components/StatusPage';

export default function Error({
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
    <StatusPage
      kind="server-error"
      onPrimary={reset}
      details={error.digest ? `Ref ${error.digest}` : null}
    />
  );
}
