import { describe, expect, it } from 'vitest';
import type { BotGroup } from '@/lib/api';
import {
  applyBotGroupsImport,
  capHotOfflineNav,
  defaultBotGroups,
  parseBotGroupsJson,
  serializeBotGroupsJson,
} from './botRoster';

const classic: BotGroup = {
  id: 'classic',
  name: 'Classic',
  names: ['AceBot', 'FoldBot'],
  isDefault: true,
  labelId: 'groups',
  description: 'Classic mixed table',
  defaultPersonality: null,
  namePersonalities: { AceBot: 'aggro', FoldBot: 'nit' },
  winWhuffies: 0,
  hotOfflineNav: false,
};

describe('parseBotGroupsJson', () => {
  it('parses an array of groups', () => {
    const res = parseBotGroupsJson(
      JSON.stringify([
        {
          id: 'tight-table',
          name: 'Tight Table',
          labelId: 'groups',
          description: 'Nits',
          isDefault: false,
          defaultPersonality: null,
          names: ['StoneWall', 'LockBox'],
          namePersonalities: { StoneWall: 'nit', LockBox: 'tight' },
        },
      ]),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.groups).toHaveLength(1);
    expect(res.groups[0]!.id).toBe('tight-table');
    expect(res.groups[0]!.labelId).toBe('groups');
    expect(res.groups[0]!.description).toBe('Nits');
    expect(res.groups[0]!.namePersonalities.StoneWall).toBe('nit');
    expect(res.groups[0]!.isDefault).toBe(false);
  });

  it('parses labels array + movies labelId from wrapped JSON', () => {
    const res = parseBotGroupsJson(
      JSON.stringify({
        labels: [
          { id: 'level', name: 'Level' },
          { id: 'groups', name: 'Groups' },
          { id: 'movies', name: 'Movies' },
        ],
        groups: [
          {
            id: 'rounders',
            name: 'Rounders',
            labelId: 'movies',
            description: 'Poker movie icons',
            names: ['MikeMcDermott'],
            namePersonalities: { MikeMcDermott: 'humanoid' },
          },
        ],
      }),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.labels?.find((l) => l.id === 'movies')?.name).toBe('Movies');
    expect(res.groups[0]!.labelId).toBe('movies');
    expect(res.groups[0]!.description).toBe('Poker movie icons');
  });

  it('maps legacy kind + object labels', () => {
    const res = parseBotGroupsJson(
      JSON.stringify({
        labels: { level: 'Level', groups: 'Groups', movies: 'Cinema' },
        groups: [
          {
            id: 'rounders',
            name: 'Rounders',
            kind: 'movies',
            names: ['MikeMcDermott'],
            namePersonalities: { MikeMcDermott: 'humanoid' },
          },
        ],
      }),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.labels?.find((l) => l.id === 'movies')?.name).toBe('Cinema');
    expect(res.groups[0]!.labelId).toBe('movies');
  });

  it('infers level labelId for Easy/Medium/Hard when omitted', () => {
    const res = parseBotGroupsJson(
      JSON.stringify({
        id: 'easy',
        name: 'Easy',
        names: ['SoftCall'],
        namePersonalities: { SoftCall: 'caller' },
      }),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.groups[0]!.labelId).toBe('level');
  });

  it('accepts { groups: [...] } and a single object', () => {
    const wrapped = parseBotGroupsJson(
      JSON.stringify({
        groups: [
          {
            id: 'a',
            name: 'A',
            names: ['BotA'],
            namePersonalities: {},
          },
        ],
      }),
    );
    expect(wrapped.ok).toBe(true);

    const single = parseBotGroupsJson(
      JSON.stringify({
        id: 'b',
        name: 'B',
        names: ['BotB'],
        defaultPersonality: 'maniac',
      }),
    );
    expect(single.ok).toBe(true);
    if (!single.ok) return;
    expect(single.groups[0]!.defaultPersonality).toBe('maniac');
  });

  it('rejects invalid JSON and bad personalities', () => {
    expect(parseBotGroupsJson('{nope').ok).toBe(false);
    const bad = parseBotGroupsJson(
      JSON.stringify([{ id: 'x', name: 'X', names: ['A'], namePersonalities: { A: 'yolo' } }]),
    );
    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    expect(bad.errors[0]).toMatch(/unknown personality/i);
  });

  it('rejects empty names and duplicate ids', () => {
    expect(
      parseBotGroupsJson(JSON.stringify([{ id: 'x', name: 'X', names: [] }])).ok,
    ).toBe(false);
    const dup = parseBotGroupsJson(
      JSON.stringify([
        { id: 'same', name: 'One', names: ['A'] },
        { id: 'same', name: 'Two', names: ['B'] },
      ]),
    );
    expect(dup.ok).toBe(false);
  });
});

describe('applyBotGroupsImport', () => {
  it('merges by id and appends new groups', () => {
    const imported: BotGroup[] = [
      {
        id: 'classic',
        name: 'Classic Updated',
        names: ['AceBot'],
        isDefault: true,
        labelId: 'groups',
        description: '',
        defaultPersonality: null,
        namePersonalities: { AceBot: 'balanced' },
      },
      {
        id: 'chaos-crew',
        name: 'Chaos Crew',
        names: ['AllInAnnie'],
        isDefault: false,
        labelId: 'groups',
        description: '',
        defaultPersonality: 'maniac',
        namePersonalities: {},
      },
    ];
    const res = applyBotGroupsImport([classic], imported, 'merge');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.replaced).toBe(1);
    expect(res.added).toBe(1);
    expect(res.groups).toHaveLength(2);
    expect(res.groups[0]!.name).toBe('Classic Updated');
    expect(res.groups[0]!.isDefault).toBe(true);
    expect(res.groups[1]!.id).toBe('chaos-crew');
  });

  it('keeps existing default when merge import omits isDefault', () => {
    const imported: BotGroup[] = [
      {
        id: 'chaos-crew',
        name: 'Chaos Crew',
        names: ['AllInAnnie'],
        isDefault: false,
        labelId: 'groups',
        description: '',
        defaultPersonality: 'maniac',
        namePersonalities: {},
      },
    ];
    const res = applyBotGroupsImport([classic], imported, 'merge');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.groups.find((g) => g.id === 'classic')?.isDefault).toBe(true);
    expect(res.groups.find((g) => g.id === 'chaos-crew')?.isDefault).toBe(false);
  });

  it('replaces the full list', () => {
    const imported: BotGroup[] = [
      {
        id: 'soft-school',
        name: 'Soft School',
        names: ['CallCart'],
        isDefault: true,
        labelId: 'groups',
        description: 'Soft players',
        defaultPersonality: 'passive',
        namePersonalities: { CallCart: 'caller' },
      },
    ];
    const res = applyBotGroupsImport([classic], imported, 'replace');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.groups).toHaveLength(1);
    expect(res.groups[0]!.id).toBe('soft-school');
  });
});

describe('serializeBotGroupsJson', () => {
  it('round-trips through parse including labelId and description', () => {
    const text = serializeBotGroupsJson([classic], [
      { id: 'level', name: 'Level' },
      { id: 'groups', name: 'Groups' },
    ]);
    const res = parseBotGroupsJson(text);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.groups[0]!.id).toBe('classic');
    expect(res.groups[0]!.labelId).toBe('groups');
    expect(res.groups[0]!.description).toBe('Classic mixed table');
    expect(res.groups[0]!.namePersonalities.AceBot).toBe('aggro');
    expect(res.labels?.map((l) => l.id)).toEqual(['level', 'groups']);
  });
});

describe('defaultBotGroups', () => {
  it('matches curated Easy/Medium/Hard defaults', () => {
    const groups = defaultBotGroups();
    expect(groups.find((g) => g.isDefault)?.id).toBe('medium');
    expect(groups.filter((g) => g.labelId === 'level').map((g) => g.id).sort()).toEqual([
      'easy',
      'hard',
      'medium',
    ]);
    expect(groups.find((g) => g.id === 'easy')?.description).toMatch(/call light/i);
  });
});

describe('capHotOfflineNav', () => {
  it('keeps at most five hot flags in list order', () => {
    const groups: BotGroup[] = Array.from({ length: 7 }, (_, i) => ({
      ...classic,
      id: `g-${i}`,
      hotOfflineNav: true,
    }));
    const capped = capHotOfflineNav(groups);
    expect(capped.filter((g) => g.hotOfflineNav)).toHaveLength(5);
    expect(capped.slice(0, 5).every((g) => g.hotOfflineNav)).toBe(true);
    expect(capped[5]!.hotOfflineNav).toBe(false);
  });
});

describe('hotOfflineNav JSON', () => {
  it('round-trips hotOfflineNav in export/import', () => {
    const text = serializeBotGroupsJson([{ ...classic, hotOfflineNav: true }]);
    const res = parseBotGroupsJson(text);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.groups[0]!.hotOfflineNav).toBe(true);
  });
});
