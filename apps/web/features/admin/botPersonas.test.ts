import { describe, expect, it } from 'vitest';
import type { BotPersona } from '@/lib/api';
import {
  applyBotPersonasImport,
  defaultBotPersonas,
  parseBotPersonasJson,
  serializeBotPersonasJson,
} from './botPersonas';

const maya: BotPersona = {
  id: 'maya',
  name: 'Maya',
  personality: 'passive',
  enabled: true,
};

const helen: BotPersona = {
  id: 'helen',
  name: 'Helen',
  personality: 'nit',
  enabled: true,
};

describe('parseBotPersonasJson', () => {
  it('round-trips the default roster', () => {
    const text = serializeBotPersonasJson(defaultBotPersonas());
    const parsed = parseBotPersonasJson(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.personas.map((p) => p.id)).toEqual(defaultBotPersonas().map((p) => p.id));
  });

  it('accepts a bare array, wrapped object, and a single bot', () => {
    const wrapped = parseBotPersonasJson(
      JSON.stringify({
        personas: [{ id: 'maya', name: 'Maya', personality: 'passive', enabled: false }],
      }),
    );
    expect(wrapped.ok).toBe(true);
    if (wrapped.ok) {
      expect(wrapped.personas).toEqual([{ ...maya, enabled: false }]);
    }

    const many = parseBotPersonasJson(
      JSON.stringify([
        { name: 'Maya', personality: 'passive' },
        { id: 'Helen-1', name: 'Helen', personality: 'nit' },
      ]),
    );
    expect(many.ok).toBe(true);
    if (many.ok) {
      expect(many.personas[0]?.id).toBe('maya');
      expect(many.personas[1]?.id).toBe('helen-1');
      expect(many.personas[1]?.enabled).toBe(true);
    }

    const one = parseBotPersonasJson(JSON.stringify({ name: 'Blake', personality: 'aggro' }));
    expect(one.ok).toBe(true);
    if (one.ok) expect(one.personas[0]?.id).toBe('blake');
  });

  it('rejects invalid JSON, unknown styles, and duplicate names', () => {
    expect(parseBotPersonasJson('{nope').ok).toBe(false);
    expect(
      parseBotPersonasJson(JSON.stringify([{ name: 'Maya', personality: 'wild' }])).ok,
    ).toBe(false);
    const dup = parseBotPersonasJson(
      JSON.stringify([
        { id: 'maya', name: 'Maya', personality: 'passive' },
        { id: 'maya-2', name: 'maya', personality: 'nit' },
      ]),
    );
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.errors[0]).toMatch(/duplicate name/i);
  });
});

describe('applyBotPersonasImport', () => {
  it('merges by id and appends new bots', () => {
    const applied = applyBotPersonasImport(
      [maya],
      [{ ...maya, personality: 'nit' }, helen],
      'merge',
    );
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    expect(applied.added).toBe(1);
    expect(applied.replaced).toBe(1);
    expect(applied.personas).toEqual([{ ...maya, personality: 'nit' }, helen]);
  });

  it('replaces the whole roster', () => {
    const applied = applyBotPersonasImport([maya, helen], [helen], 'replace');
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    expect(applied.personas).toEqual([helen]);
    expect(applied.replaced).toBe(2);
  });

  it('rejects a merge that would duplicate a name on a different id', () => {
    const applied = applyBotPersonasImport(
      [maya],
      [{ id: 'maya-2', name: 'Maya', personality: 'nit', enabled: true }],
      'merge',
    );
    expect(applied.ok).toBe(false);
  });
});
