import { UsernameSchema } from '@poker/protocol';
import { isBotUserId } from '../bot.js';
import type { User } from '../auth/auth.types.js';

export type GiftWhuffiesDenial = {
  status: 400 | 404;
  error: string;
};

/**
 * HTTP-facing checks before a Whuffie gift. Hidden/blocked/unknown targets
 * return 404 to match public profile lookup.
 */
export function denyGiftWhuffies(input: {
  senderId: string;
  rawUsername: string;
  recipient: User | undefined;
  canSeeProfile: boolean;
}): GiftWhuffiesDenial | null {
  const parsed = UsernameSchema.safeParse(input.rawUsername);
  if (!parsed.success || !input.recipient || !input.canSeeProfile) {
    return { status: 404, error: 'User not found' };
  }
  if (input.recipient.id === input.senderId) {
    return { status: 400, error: 'You cannot gift Whuffies to yourself' };
  }
  if (isBotUserId(input.senderId) || isBotUserId(input.recipient.id)) {
    return { status: 400, error: 'Bots cannot send or receive Whuffie gifts' };
  }
  return null;
}
