'use client';

import { useEffect, useRef, useState } from 'react';
import { PlayingCard } from './PlayingCard';

/** Brief riffle-shuffle deck animation at the center of the felt when a new hand deals. */
export function ShuffleDeckOverlay({
  handId,
  street,
}: {
  handId?: string | null;
  street?: string | null;
}) {
  const [shuffleKey, setShuffleKey] = useState(0);
  const lastHandIdRef = useRef<string | null | undefined>(handId);

  useEffect(() => {
    const prev = lastHandIdRef.current;
    lastHandIdRef.current = handId;
    if (handId && handId !== prev && street === 'preflop') {
      setShuffleKey((k) => k + 1);
      const t = window.setTimeout(() => setShuffleKey(0), 620);
      return () => window.clearTimeout(t);
    }
  }, [handId, street]);

  if (!shuffleKey) return null;

  return (
    <div
      key={`shuffle-${shuffleKey}`}
      className="pointer-events-none absolute left-1/2 top-[44%] z-30 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center"
      aria-hidden
    >
      <div className="relative flex items-center justify-center">
        <div className="animate-card-shuffle-left -mr-5 drop-shadow-lg">
          <PlayingCard faceDown size="sm" />
        </div>
        <div className="animate-card-shuffle-right drop-shadow-lg">
          <PlayingCard faceDown size="sm" />
        </div>
      </div>
    </div>
  );
}
