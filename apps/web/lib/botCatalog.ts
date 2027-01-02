import {
  DEFAULT_BOT_GROUP_DEFS,
  isBotPersonalityId,
  partitionBotGroupsByLabel,
  resolveBotPersonalityId,
  type BotPersonalityId,
} from '@poker/engine';
import type { BotGroupLabels, PublicBotGroup } from '@/lib/api/admin';

export type BotDifficultyLabel = 'Easy' | 'Medium' | 'Hard';

type Persona = {
  style: string;
  difficulty: BotDifficultyLabel;
  blurb: string;
};

/** Display copy for each engine personality. */
export const BOT_PERSONAS: Record<BotPersonalityId, Persona> = {
  passive: { style: 'Passive', difficulty: 'Easy', blurb: 'Checks and calls more than it bets.' },
  caller: { style: 'Calling station', difficulty: 'Easy', blurb: 'Calls down with almost anything.' },
  loose: { style: 'Loose', difficulty: 'Easy', blurb: 'Plays a wide range of starting hands.' },
  nit: { style: 'Nit', difficulty: 'Easy', blurb: 'Waits for premium hands and folds the rest.' },
  maniac: { style: 'Maniac', difficulty: 'Medium', blurb: 'Raises and shoves with wild frequency.' },
  balanced: { style: 'Balanced', difficulty: 'Medium', blurb: 'Mixes value bets and bluffs evenly.' },
  tight: { style: 'Tight', difficulty: 'Medium', blurb: 'Picks strong hands and plays them carefully.' },
  aggro: { style: 'Aggressive', difficulty: 'Hard', blurb: 'Bets big and keeps the pressure on.' },
  lag: { style: 'Loose-aggressive', difficulty: 'Hard', blurb: 'Plays many hands and attacks with them.' },
  humanoid: { style: 'Human-like', difficulty: 'Hard', blurb: 'Traps, bluffs and adjusts like a live player.' },
  exploiter: { style: 'Exploiter', difficulty: 'Hard', blurb: 'Reads your habits and punishes them.' },
};

export type BotCatalogEntry = {
  id: string;
  name: string;
  category: string;
  difficulty: BotDifficultyLabel;
  style: string;
  description: string;
  bots: { name: string; style: string }[];
};

/** Bundled lineups used when the API is unreachable during rendering. */
export function fallbackBotGroups(): PublicBotGroup[] {
  return DEFAULT_BOT_GROUP_DEFS.map((group) => ({
    ...group,
    names: [...group.names],
    namePersonalities: { ...group.namePersonalities },
    nameCount: group.names.length,
  }));
}

/** Lineup selected when `/solo` opens without a `?botGroup=`. */
export function defaultBotGroupId(groups: readonly PublicBotGroup[]): string | null {
  return (
    groups.find((group) => group.id === 'medium')?.id ??
    groups.find((group) => group.hotOfflineNav)?.id ??
    groups.find((group) => group.isDefault)?.id ??
    groups[0]?.id ??
    null
  );
}

const LEVEL_DIFFICULTY: Record<string, BotDifficultyLabel> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

const RANK: Record<BotDifficultyLabel, number> = { Easy: 0, Medium: 1, Hard: 2 };

function averageDifficulty(ids: BotPersonalityId[]): BotDifficultyLabel {
  if (ids.length === 0) return 'Medium';
  const mean = ids.reduce((sum, id) => sum + RANK[BOT_PERSONAS[id].difficulty], 0) / ids.length;
  return mean < 0.67 ? 'Easy' : mean < 1.34 ? 'Medium' : 'Hard';
}

/** Every published lineup, in picker order, with persona details for the catalog. */
export function buildBotCatalog(
  groups: readonly PublicBotGroup[],
  labels: BotGroupLabels,
): BotCatalogEntry[] {
  return partitionBotGroupsByLabel(groups, labels).flatMap(({ label, groups: row }) =>
    row.map((group) => {
      const names = (group.names ?? []).map((name) => name.trim()).filter(Boolean);
      const styles = names.map((name) =>
        resolveBotPersonalityId(name, name, {
          namePersonalities: group.namePersonalities,
          defaultPersonality: group.defaultPersonality,
        }),
      );
      const lead = isBotPersonalityId(group.defaultPersonality) ? BOT_PERSONAS[group.defaultPersonality] : null;
      const level = LEVEL_DIFFICULTY[group.id.toLowerCase()] ?? LEVEL_DIFFICULTY[group.name.toLowerCase()];
      return {
        id: group.id,
        name: group.name,
        category: label.name,
        difficulty: level ?? lead?.difficulty ?? averageDifficulty(styles),
        style: lead?.style ?? 'Mixed styles',
        description:
          group.description?.trim() || lead?.blurb || 'A table of bots with a mix of playing styles.',
        bots: names.map((name, i) => ({ name, style: BOT_PERSONAS[styles[i]!].style })),
      };
    }),
  );
}
