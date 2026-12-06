import { describe, expect, it } from 'vitest';

function pairKey(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

describe('dm conversation pair key', () => {
  it('orders user ids lexicographically', () => {
    expect(pairKey('b', 'a')).toEqual(['a', 'b']);
    expect(pairKey('a', 'b')).toEqual(['a', 'b']);
    expect(pairKey('same', 'same')).toEqual(['same', 'same']);
  });
});
