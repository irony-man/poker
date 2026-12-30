import { describe, expect, it } from 'vitest';
import type { User } from '../auth/auth.types.js';
import { denyGiftWhuffies } from './gift-whuffies.js';

function user(partial: Pick<User, 'id' | 'username'>): User {
  return {
    id: partial.id,
    username: partial.username,
    name: partial.username,
    avatarId: 0,
    avatarUrl: null,
    tableColorId: 0,
    cardThemeId: 'classic',
    uiTheme: 'v1',
    tableLayout: 'v1',
    sfxMuted: false,
    streamingMode: false,
    keyboardShortcuts: {},
    passwordHash: null,
    email: null,
    emailVerified: false,
    googleSub: null,
    googleEmail: null,
    instagramId: null,
    instagramUsername: null,
    chipBalance: 0,
    whuffieBalance: 5,
    handsPlayed: 0,
    isAdmin: false,
    role: 'player',
    createdAt: 0,
  };
}

describe('denyGiftWhuffies', () => {
  const recipient = user({ id: 'u2', username: 'bob' });

  it('allows a visible recipient', () => {
    expect(
      denyGiftWhuffies({
        senderId: 'u1',
        rawUsername: 'bob',
        recipient,
        canSeeProfile: true,
      }),
    ).toBeNull();
  });

  it('hides unknown, invalid, and unseen profiles', () => {
    expect(
      denyGiftWhuffies({
        senderId: 'u1',
        rawUsername: 'nobody',
        recipient: undefined,
        canSeeProfile: false,
      }),
    ).toEqual({ status: 404, error: 'User not found' });
    expect(
      denyGiftWhuffies({
        senderId: 'u1',
        rawUsername: 'bob',
        recipient,
        canSeeProfile: false,
      }),
    ).toEqual({ status: 404, error: 'User not found' });
    expect(
      denyGiftWhuffies({
        senderId: 'u1',
        rawUsername: 'not a username',
        recipient,
        canSeeProfile: true,
      }),
    ).toEqual({ status: 404, error: 'User not found' });
  });

  it('rejects gifting yourself', () => {
    expect(
      denyGiftWhuffies({
        senderId: 'u2',
        rawUsername: 'bob',
        recipient,
        canSeeProfile: true,
      }),
    ).toEqual({ status: 400, error: 'You cannot gift Whuffies to yourself' });
  });
});
