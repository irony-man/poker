import { describe, expect, it } from 'vitest';
import { SOCIAL_TOAST_VISIBLE_CAP, capSocialToasts } from './socialToastStack';

describe('capSocialToasts', () => {
  it('caps the visible stack at 2 by default', () => {
    expect(SOCIAL_TOAST_VISIBLE_CAP).toBe(2);
    expect(capSocialToasts(['a', 'b', 'c', 'd', 'e'])).toEqual({ visible: ['a', 'b'], extraCount: 3 });
  });
  it('has no overflow at or under the cap', () => {
    expect(capSocialToasts(['a', 'b'])).toEqual({ visible: ['a', 'b'], extraCount: 0 });
    expect(capSocialToasts(['a'])).toEqual({ visible: ['a'], extraCount: 0 });
    expect(capSocialToasts([])).toEqual({ visible: [], extraCount: 0 });
  });
  it('respects a custom cap and clamps bad input', () => {
    expect(capSocialToasts([1, 2, 3], 1)).toEqual({ visible: [1], extraCount: 2 });
    expect(capSocialToasts([1, 2], -3)).toEqual({ visible: [], extraCount: 2 });
  });
});
