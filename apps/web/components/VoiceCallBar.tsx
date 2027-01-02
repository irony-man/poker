'use client';

import { Button } from '@/components/ui/Button';
import { useToastOnMessage } from '@/lib/useToastOnMessage';

function MicIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
      <rect x="9" y="3.5" width="6" height="10" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {muted ? (
        <path d="M5 5.5 19 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      ) : null}
    </svg>
  );
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
      <path
        d="M4.5 9.5h3.2L12 6.2v11.6L7.7 14.5H4.5A1.5 1.5 0 0 1 3 13V11a1.5 1.5 0 0 1 1.5-1.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {muted ? (
        <path
          d="M15.2 9.2 20 14m0-4.8-4.8 4.8"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M15.4 9.2a4.2 4.2 0 0 1 0 5.6M17.8 7a7.2 7.2 0 0 1 0 10"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function VoiceCallBar({
  inVoice,
  state,
  muted,
  deafened,
  error,
  onJoinVoice,
  onToggleMute,
  onToggleDeafen,
  compact = false,
}: {
  inVoice: boolean;
  state: 'idle' | 'joining' | 'connected' | 'error';
  muted: boolean;
  deafened: boolean;
  peers?: { userId: string; name: string }[];
  error: string | null;
  onJoinVoice: () => void | Promise<void>;
  onLeave?: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  compact?: boolean;
}) {
  useToastOnMessage(error);
  const joining = state === 'joining';
  const micMuted = !inVoice || muted;
  const callMuted = deafened;

  async function handleMic() {
    if (!inVoice) {
      await onJoinVoice();
      return;
    }
    onToggleMute();
  }

  async function handleSound() {
    if (!inVoice) {
      await onJoinVoice();
      return;
    }
    onToggleDeafen();
  }

  return (
    <div
      className={`flex items-center gap-1 ${
        compact ? 'shrink-0 flex-nowrap' : 'min-w-0 flex-wrap'
      }`}
    >
      <Button
        type="button"
        variant={micMuted ? 'chrome' : 'chromeActive'}
        size="icon"
        disabled={joining}
        aria-pressed={!micMuted}
        aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
        title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
        onClick={() => void handleMic()}
      >
        <MicIcon muted={micMuted} />
      </Button>
      <Button
        type="button"
        variant={callMuted ? 'chrome' : 'chromeActive'}
        size="icon"
        disabled={joining}
        aria-pressed={!callMuted}
        aria-label={callMuted ? 'Turn on call sound' : 'Mute call sound'}
        title={callMuted ? 'Turn on call sound' : 'Mute call sound'}
        onClick={() => void handleSound()}
      >
        <SpeakerIcon muted={callMuted} />
      </Button>
    </div>
  );
}
