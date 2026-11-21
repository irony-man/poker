import { describe, expect, it } from 'vitest';
import { formatCompactAmount } from './currency';

describe('formatCompactAmount', () => {
  it('keeps small values whole', () => {
    expect(formatCompactAmount(0)).toBe('0');
    expect(formatCompactAmount(212)).toBe('212');
    expect(formatCompactAmount(999)).toBe('999');
  });
  it('compacts thousands and millions to one decimal', () => {
    expect(formatCompactAmount(12345)).toBe('12.3K');
    expect(formatCompactAmount(24675)).toBe('24.7K');
    expect(formatCompactAmount(1_234_567)).toBe('1.2M');
    expect(formatCompactAmount(2_000_000)).toBe('2M');
  });
  it('coerces junk to 0', () => {
    expect(formatCompactAmount(null)).toBe('0');
    expect(formatCompactAmount(-5)).toBe('0');
  });
});
