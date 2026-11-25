import { describe, expect, it } from 'vitest';
import { GAMES, filterCount, filterGames, isGamesPath } from './gamesCatalog';

describe('gamesCatalog', () => {
  it('lists exactly the four games in design order', () => {
    expect(GAMES.map((g) => g.title)).toEqual(['Ludo', 'Snakes & Ladders', 'Memory Match', 'Court Piece']);
  });
  it('filters Board vs Cards & Memory', () => {
    expect(filterCount('all')).toBe(4);
    expect(filterGames('board').map((g) => g.id)).toEqual(['ludo', 'snakes-ladders']);
    expect(filterGames('cards-memory').map((g) => g.id)).toEqual(['memory-match', 'court-piece']);
  });
  it('links Court Piece at its new route', () => {
    expect(GAMES.find((g) => g.id === 'court-piece')?.href).toBe('/court-piece');
  });
  it('never claims real money', () => {
    for (const g of GAMES) expect(`${g.description} ${g.meta.join(' ')}`).not.toMatch(/real money|cash/i);
  });
  it('recognises game routes', () => {
    expect(isGamesPath('/games')).toBe(true);
    expect(isGamesPath('/court-piece/abc')).toBe(true);
    expect(isGamesPath('/')).toBe(false);
  });
});
