'use client';

import { useMemo } from 'react';
import { isLobbyNavVisible } from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ArtImage } from '@/components/ArtImage';
import { Button } from '@/components/ui/Button';
import { Typography } from '@/components/ui/Typography';
import type { BotGroupLabels, PublicBotGroup } from '@/lib/api/admin';
import { buildBotCatalog, type BotCatalogEntry, type BotDifficultyLabel } from '@/lib/botCatalog';
import { cn } from '@/lib/cn';
import { useLobbyNav } from '@/lib/useLobbyNav';

const DIFFICULTY_CLASS: Record<BotDifficultyLabel, string> = {
  Easy: 'bg-positive/15 text-positive',
  Medium: 'bg-brass/20 text-primary',
  Hard: 'bg-danger/15 text-danger',
};

/** Browsable catalog of every published bot lineup, plus the Learn coach. */
export function BotCatalog({
  groups,
  labels,
  onPlay,
}: {
  groups: PublicBotGroup[];
  labels: BotGroupLabels;
  onPlay: (id: string) => void;
}) {
  const entries = useMemo(() => buildBotCatalog(groups, labels), [groups, labels]);
  const learnVisible = isLobbyNavVisible(useLobbyNav(), 'learn');
  const categories = useMemo(() => {
    const byCategory = new Map<string, BotCatalogEntry[]>();
    for (const entry of entries) {
      byCategory.set(entry.category, [...(byCategory.get(entry.category) ?? []), entry]);
    }
    return [...byCategory];
  }, [entries]);

  return (
    <section id="bot-catalog" aria-labelledby="bot-catalog-title" className="flex flex-col gap-5">
      <div>
        <Typography as="h2" id="bot-catalog-title" variant="section" color="primary">
          Poker bot catalog
        </Typography>
        <Typography variant="body" color="muted" className="mt-1">
          Browse every lineup by difficulty and playstyle, then deal in with practice chips.
        </Typography>
      </div>

      {categories.map(([category, rows]) => (
        <div key={category} className="flex flex-col gap-3">
          <Typography as="h3" variant="kicker" color="muted">
            {category}
          </Typography>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((entry) => (
              <li key={entry.id} id={`bot-${entry.id}`} className="surface-card flex flex-col gap-3 !p-4">
                <div className="flex items-start gap-3">
                  {entry.bots[0] ? (
                    <PlayerAvatar userId={`offline-bot:${entry.bots[0].name}`} size="md" />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <Typography as="h4" variant="title" color="primary">
                      {entry.name}
                    </Typography>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className={cn('rounded-full px-2 py-0.5 font-semibold', DIFFICULTY_CLASS[entry.difficulty])}>
                        {entry.difficulty}
                      </span>
                      <span className="rounded-full bg-brand-soft px-2 py-0.5 font-semibold text-muted">
                        {entry.style}
                      </span>
                    </p>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-muted">{entry.description}</p>
                {entry.bots.length > 0 ? (
                  <details className="text-xs text-muted">
                    <summary className="cursor-pointer font-semibold text-primary">
                      {entry.bots.length} bots in this lineup
                    </summary>
                    <ul className="mt-2 flex flex-col gap-1">
                      {entry.bots.map((bot, i) => (
                        <li key={`${bot.name}-${i}`}>
                          <span className="font-semibold text-primary">{bot.name}</span> · {bot.style}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
                <Button
                  type="button"
                  variant="gold"
                  size="sm"
                  className="mt-auto w-full"
                  aria-label={`Play ${entry.name}`}
                  onClick={() => onPlay(entry.id)}
                >
                  Play
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {learnVisible ? (
        <div className="flex flex-col gap-3">
          <Typography as="h3" variant="kicker" color="muted">
            Coach
          </Typography>
          <div className="surface-card flex flex-wrap items-center gap-4 !p-4">
            <ArtImage src="/art/art-learn.webp" alt="" sizes="96px" className="h-16 w-20 object-contain" />
            <div className="min-w-0 flex-1 basis-48">
              <Typography as="h4" variant="title" color="primary">
                Meera
              </Typography>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                <span className={cn('rounded-full px-2 py-0.5 font-semibold', DIFFICULTY_CLASS.Easy)}>Beginner</span>
                <span className="rounded-full bg-brand-soft px-2 py-0.5 font-semibold text-muted">Poker coach</span>
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Learn hand rankings, betting and a coached practice hand in about 10 minutes.
              </p>
            </div>
            <Button href="/learn" variant="ink" size="sm">
              Learn with Meera
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
