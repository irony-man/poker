import { describe, expect, it } from 'vitest';
import { isFeatureNew, markFeatureSeen, newFeatureStorageKey } from './newFeatures';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe('new feature badges', () => {
  it('stays new until the player opens the feature', () => {
    const storage = memoryStorage();
    expect(isFeatureNew('solo-bot-groups', storage)).toBe(true);
    markFeatureSeen('solo-bot-groups', storage);
    expect(isFeatureNew('solo-bot-groups', storage)).toBe(false);
    expect(isFeatureNew('host-bot-groups', storage)).toBe(true);
    expect(storage.data.get(newFeatureStorageKey('solo-bot-groups'))).toBe('1');
  });

  it('tracks the friend link invite badge on its own', () => {
    const storage = memoryStorage();
    expect(isFeatureNew('friends-link-invite', storage)).toBe(true);
    markFeatureSeen('friends-link-invite', storage);
    expect(isFeatureNew('friends-link-invite', storage)).toBe(false);
    expect(isFeatureNew('profile-theme', storage)).toBe(true);
  });

  it('tracks the recap badge on its own', () => {
    const storage = memoryStorage();
    expect(isFeatureNew('recap', storage)).toBe(true);
    markFeatureSeen('recap', storage);
    expect(isFeatureNew('recap', storage)).toBe(false);
  });

  it('shows no badge when storage is unavailable', () => {
    expect(isFeatureNew('profile-theme', null)).toBe(false);
    expect(() => markFeatureSeen('profile-theme', null)).not.toThrow();
  });

  it('shows no badge when storage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(isFeatureNew('profile-theme', broken)).toBe(false);
    expect(() => markFeatureSeen('profile-theme', broken)).not.toThrow();
  });
});
