import { describe, expect, it } from 'vitest';
import { shouldUseStreamingDeal } from './streaming-deal.js';

describe('shouldUseStreamingDeal', () => {
  const enabled = (userId: string) => userId === 'shivam';

  it('turns on for a private table when the streamer is dealt in', () => {
    expect(
      shouldUseStreamingDeal({
        tournament: false,
        matchmade: false,
        seatedUserIds: ['shivam', 'friend'],
        enabled,
      }),
    ).toBe(true);
  });

  it('stays off when the streamer is sitting out of the deal', () => {
    expect(
      shouldUseStreamingDeal({
        tournament: false,
        matchmade: false,
        seatedUserIds: ['friend', 'guest'],
        enabled,
      }),
    ).toBe(false);
  });

  it('stays off for contests and public matchmaking', () => {
    expect(
      shouldUseStreamingDeal({
        tournament: true,
        matchmade: false,
        seatedUserIds: ['shivam'],
        enabled,
      }),
    ).toBe(false);
    expect(
      shouldUseStreamingDeal({
        tournament: false,
        matchmade: true,
        seatedUserIds: ['shivam'],
        enabled,
      }),
    ).toBe(false);
  });
});
