import { Injectable } from '@nestjs/common';
import { GadhaRoomsService } from './gadha.service.js';

/**
 * Parent calls this from poker.gateway.ts. Do not register the socket here.
 *
 * Client message types:
 * join_gadha, leave_gadha, gadha_sit, gadha_stand, gadha_set_ready, gadha_play,
 * gadha_add_bot, gadha_remove_bot, gadha_chat, gadha_pause.
 *
 * Server pushes gadha_state_sync and gadha_chat.
 *
 * On socket close, call `onSocketClosed(userId, session.gadhaId, send)` the same
 * way Court Piece calls detachIfActive + scheduleDisconnect. Before join_gadha,
 * leave any poker, ludo, snakes, memory, or court piece room this socket is in.
 * This handler only leaves the previous Gadha table.
 */
export const GADHA_CLIENT_TYPES = [
  'join_gadha',
  'leave_gadha',
  'gadha_sit',
  'gadha_stand',
  'gadha_set_ready',
  'gadha_play',
  'gadha_add_bot',
  'gadha_remove_bot',
  'gadha_chat',
  'gadha_pause',
] as const;

export type GadhaClientType = (typeof GADHA_CLIENT_TYPES)[number];

export interface GadhaSocketSession {
  gadhaId: string | null;
}

export interface GadhaGatewayHandleArgs {
  userId: string;
  name: string;
  avatarId?: number;
  avatarUrl?: string | null;
  send: (msg: unknown) => void;
  msg: {
    type: string;
    gadhaId?: string;
    spectate?: boolean;
    seat?: number;
    ready?: boolean;
    card?: string;
    seq?: number;
    text?: string;
    paused?: boolean;
  };
  session: GadhaSocketSession;
}

function isGadhaType(type: string): type is GadhaClientType {
  return (GADHA_CLIENT_TYPES as readonly string[]).includes(type);
}

@Injectable()
export class GadhaGatewayHandler {
  constructor(private readonly gadha: GadhaRoomsService) {}

  /** Returns true when the message was a Gadha client message. */
  handle(args: GadhaGatewayHandleArgs): boolean {
    const { userId, name, send, msg, session } = args;
    if (!isGadhaType(msg.type)) return false;
    const gadhaId = msg.gadhaId;
    if (!gadhaId) {
      send({ type: 'error', message: 'Missing table', code: 'bad_schema' });
      return true;
    }

    if (msg.type === 'join_gadha') {
      const room = this.gadha.get(gadhaId);
      if (!room) {
        send({
          type: 'error',
          message: 'Table not found — server may have restarted. Create a new table from the lobby.',
          code: 'not_found',
        });
        return true;
      }
      if (session.gadhaId && session.gadhaId !== gadhaId) {
        this.gadha.get(session.gadhaId)?.leave(userId);
      }
      session.gadhaId = gadhaId;
      room.attach({
        userId,
        name,
        avatarId: args.avatarId ?? 0,
        avatarUrl: args.avatarUrl ?? null,
        send,
      });
      if (!msg.spectate) {
        const seated = room.autoSit(userId, name);
        if (!seated.ok && seated.error && seated.error !== 'Table full') {
          send({ type: 'error', message: seated.error, code: 'sit_failed' });
        }
      }
      return true;
    }

    if (msg.type === 'leave_gadha') {
      this.gadha.get(gadhaId)?.leave(userId);
      if (session.gadhaId === gadhaId) session.gadhaId = null;
      return true;
    }

    const room = this.gadha.get(gadhaId);
    if (!room) {
      send({ type: 'error', message: 'Table not found', code: 'not_found' });
      return true;
    }

    switch (msg.type) {
      case 'gadha_sit': {
        if (msg.seat == null) {
          send({ type: 'error', message: 'Missing seat', code: 'bad_schema' });
          break;
        }
        const result = room.sit(userId, name, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Sit failed' });
        break;
      }
      case 'gadha_stand': {
        if (msg.seat == null) {
          send({ type: 'error', message: 'Missing seat', code: 'bad_schema' });
          break;
        }
        const result = room.stand(userId, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Stand failed' });
        break;
      }
      case 'gadha_set_ready': {
        const result = room.setReady(userId, msg.ready !== false);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Ready failed' });
        break;
      }
      case 'gadha_play': {
        if (!msg.card) {
          send({ type: 'error', message: 'Missing card', code: 'bad_schema' });
          break;
        }
        const result = room.play(userId, msg.card, msg.seq);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Play failed' });
        break;
      }
      case 'gadha_add_bot': {
        const seating = this.gadha.botSeating();
        const result = room.addBot(userId, msg.seat, 1, seating?.names, seating);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Add bot failed' });
        break;
      }
      case 'gadha_remove_bot': {
        if (msg.seat == null) {
          send({ type: 'error', message: 'Missing seat', code: 'bad_schema' });
          break;
        }
        const result = room.removeBot(msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Remove bot failed' });
        break;
      }
      case 'gadha_chat':
        room.chat(userId, name, msg.text ?? '');
        break;
      case 'gadha_pause':
        {
          const result = room.pause(userId, msg.paused);
          if (!result.ok) send({ type: 'error', message: result.error ?? 'Pause failed' });
        }
        break;
      default:
        break;
    }
    return true;
  }

  /**
   * Socket dropped. Detach only if this send function is still the active one,
   * then start the 48s reclaim window (a bot covers the seat during a deal).
   */
  onSocketClosed(userId: string, gadhaId: string | null, send: (msg: unknown) => void): void {
    if (!userId || !gadhaId) return;
    const room = this.gadha.get(gadhaId);
    if (room?.detachIfActive(userId, send)) room.scheduleDisconnect(userId);
  }
}
