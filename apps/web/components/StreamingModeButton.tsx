'use client';

import { canUseStreamingMode } from '@poker/protocol';
import { Button } from '@/components/ui/Button';
import { updateMe } from '@/lib/api';
import { useSession } from '@/lib/store';

/** Preference control for the account allowed to deal livelier hands. */
export function StreamingModeButton({ applies }: { applies: boolean }) {
  const username = useSession((s) => s.username);
  const enabled = useSession((s) => s.streamingMode);
  const setStreamingMode = useSession((s) => s.setStreamingMode);
  const token = useSession((s) => s.sessionToken);
  if (!canUseStreamingMode(username)) return null;

  const on = enabled === true;
  const title = !applies
    ? on
      ? 'Streaming mode is saved for private tables and offline play. This table keeps a fair deck.'
      : 'Streaming mode stays off here. Public matches and contests keep a fair deck.'
    : on
      ? 'Streaming mode on — more premium hands, draws, and coolers'
      : 'Turn on streaming mode for more exciting hands';

  return (
    <Button
      type="button"
      variant={on ? 'chromeActive' : 'chrome'}
      size="sm"
      aria-pressed={on}
      title={title}
      onClick={() => {
        if (!token) return;
        const next = !on;
        setStreamingMode(next);
        void updateMe(token, { streamingMode: next })
          .then((me) => setStreamingMode(me.streamingMode === true))
          .catch(() => setStreamingMode(on));
      }}
    >
      {on ? 'Live' : 'Stream'}
    </Button>
  );
}
