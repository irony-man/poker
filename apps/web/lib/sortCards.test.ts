import { describe, expect, it } from 'vitest';
import { sortCards, sortHoleCards } from './sortCards';

describe('sortCards', () => {
  it('orders high to low with aces first', () => {
    expect(sortCards(['9h', 'Qd', 'Ad', 'Jc', '7c'])).toEqual(['Ad', 'Qd', 'Jc', '9h', '7c']);
  });

  it('breaks rank ties by suit and accepts preview tens', () => {
    expect(sortCards(['10d', 'Ts', '9c', 'Kc'])).toEqual(['Kc', 'Ts', '10d', '9c']);
  });

  it('leaves the input untouched and passes null through', () => {
    const pair: [string, string] = ['2c', 'Ah'];
    expect(sortHoleCards(pair)).toEqual(['Ah', '2c']);
    expect(pair).toEqual(['2c', 'Ah']);
    expect(sortHoleCards(null)).toBeNull();
  });
});
