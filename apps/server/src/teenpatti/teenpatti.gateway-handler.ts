import { Injectable } from '@nestjs/common';
import { TeenpattiClientMessageSchema, type TeenpattiClientMessage } from './teenpatti.schema.js';
import { TeenpattiRoomsService } from './teenpatti.service.js';

type Send = (payload: unknown) => void;

/**
 * Socket entry for Teen Patti. The poker gateway can call [handle] for any
 * message whose type contains "teenpatti" and [disconnect] when the socket drops.
 * This class is not wired in poker.gateway.ts.
 */
@Injectable()
export class TeenpattiGatewayHandler {
  constructor(private readonly teenpatti: TeenpattiRoomsService) {}

  /**
   * Returns true when the message is a teen patti message and was consumed.
   * Client types: join_teenpatti, leave_teenpatti, teenpatti_sit, teenpatti_stand,
   * teenpatti_set_ready, teenpatti_look, teenpatti_chaal, teenpatti_blind,
   * teenpatti_pack, teenpatti_sideshow, teenpatti_sideshow_answer, teenpatti_show,
   * teenpatti_add_bot, teenpatti_remove_bot, teenpatti_chat.
   */
  handle(userId: string, name: string, msg: unknown, send: Send): boolean {
    const type = messageType(msg);
    if (!type.includes('teenpatti')) return false;
    const parsed = TeenpattiClientMessageSchema.safeParse(msg);
    if (!parsed.success) {
      send({ type: 'error', message: 'Invalid teen patti message' });
      return true;
    }
    this.dispatch(userId, name, parsed.data, send);
    return true;
  }

  disconnect(userId: string): void {
    this.teenpatti.disconnect(userId);
  }

  private dispatch(userId: string, name: string, msg: TeenpattiClientMessage, send: Send): void {
    if (msg.type === 'join_teenpatti') {
      const room = this.teenpatti.get(msg.teenpattiId);
      if (!room) {
        send({
          type: 'error',
          message: 'Table not found. Create a new one from the lobby.',
          code: 'not_found',
        });
        return;
      }
      room.attach({ userId, name, send });
      if (!msg.spectate) {
        const seated = room.autoSit(userId, name);
        if (!seated.ok && seated.error && seated.error !== 'Table full') {
          send({ type: 'error', message: seated.error, code: 'sit_failed' });
        }
      }
      return;
    }

    if (msg.type === 'leave_teenpatti') {
      this.teenpatti.get(msg.teenpattiId)?.leave(userId);
      return;
    }

    const room = this.teenpatti.get(msg.teenpattiId);
    if (!room) {
      send({ type: 'error', message: 'Table not found', code: 'not_found' });
      return;
    }

    let result: { ok: boolean; error?: string } = { ok: true };
    switch (msg.type) {
      case 'teenpatti_sit':
        result = room.sit(userId, name, msg.seat);
        break;
      case 'teenpatti_stand':
        result = room.stand(userId, msg.seat);
        break;
      case 'teenpatti_set_ready':
        result = room.setReady(userId, msg.ready);
        break;
      case 'teenpatti_look':
        result = room.look(userId, msg.seq);
        break;
      case 'teenpatti_chaal':
        result = room.chaal(userId, msg.seq);
        break;
      case 'teenpatti_blind':
        result = room.blind(userId, msg.seq);
        break;
      case 'teenpatti_pack':
        result = room.pack(userId, msg.seq);
        break;
      case 'teenpatti_sideshow':
        result = room.sideshow(userId, msg.seq);
        break;
      case 'teenpatti_sideshow_answer':
        result = room.answerSideshow(userId, msg.accept, msg.seq);
        break;
      case 'teenpatti_show':
        result = room.show(userId, msg.seq);
        break;
      case 'teenpatti_add_bot':
        result = room.addBot(userId, msg.seat, msg.difficulty);
        break;
      case 'teenpatti_remove_bot':
        result = room.removeBot(userId, msg.seat);
        break;
      case 'teenpatti_chat':
        result = room.chat(userId, name, msg.text);
        break;
      default:
        break;
    }
    if (!result.ok) send({ type: 'error', message: result.error ?? 'Action failed' });
  }
}

function messageType(msg: unknown): string {
  if (!msg || typeof msg !== 'object' || !('type' in msg)) return '';
  const type = (msg as { type?: unknown }).type;
  return typeof type === 'string' ? type : '';
}
