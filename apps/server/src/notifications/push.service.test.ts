import { describe, expect, it, vi } from 'vitest';

vi.mock('web-push', () => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));

import { sendNotification } from 'web-push';
import { PushService } from './push.service.js';

function makePush(opts: { keys?: boolean; subs?: unknown[] } = {}) {
  const rows = [...(opts.subs ?? [])] as Array<Record<string, unknown>>;
  const repo = {
    findOne: vi.fn(async ({ where }: { where: { endpoint: string } }) =>
      rows.find((r) => r.endpoint === where.endpoint) ?? null,
    ),
    find: vi.fn(async () => rows),
    create: vi.fn((x: unknown) => x),
    save: vi.fn(async (x: Record<string, unknown>) => {
      if (!rows.includes(x)) rows.push(x);
      return x;
    }),
    delete: vi.fn(async (where: { id?: string; userId?: string; endpoint?: string }) => {
      const idx = rows.findIndex(
        (r) =>
          (where.id ? r.id === where.id : true) &&
          (where.userId ? r.userId === where.userId : true) &&
          (where.endpoint ? r.endpoint === where.endpoint : true),
      );
      if (idx >= 0) rows.splice(idx, 1);
      return { affected: idx >= 0 ? 1 : 0 };
    }),
  };
  const config = {
    get: (key: string) =>
      opts.keys
        ? {
            WEB_PUSH_VAPID_PUBLIC_KEY: 'pub',
            WEB_PUSH_VAPID_PRIVATE_KEY: 'priv',
            WEB_PUSH_SUBJECT: 'mailto:a@b.c',
          }[key]
        : undefined,
  };
  const dataSource = { getRepository: () => repo };
  const service = new PushService(config as never, dataSource as never);
  return { service, repo, rows };
}

describe('PushService', () => {
  it('is disabled without VAPID keys and sends nothing', async () => {
    const { service } = makePush();
    expect(service.isEnabled()).toBe(false);
    expect(service.vapidPublicKey()).toBeNull();
    await expect(
      service.sendToUser('u1', { title: 't', body: 'b', href: '/', type: 'welcome', notificationId: 'n1' }),
    ).resolves.toEqual({ sent: 0, removed: 0 });
  });

  it('subscribes (upsert by endpoint) and unsubscribes', async () => {
    const { service, rows } = makePush({ keys: true });
    await service.subscribe('u1', { endpoint: 'https://push.example/1', p256dh: 'k', auth: 'a' });
    await service.subscribe('u1', { endpoint: 'https://push.example/1', p256dh: 'k2', auth: 'a' });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.p256dh).toBe('k2');
    await service.unsubscribe('u1', 'https://push.example/1');
    expect(rows).toHaveLength(0);
  });

  it('removes dead subscriptions on 410 and counts sends', async () => {
    const send = sendNotification as unknown as ReturnType<typeof vi.fn>;
    send.mockReset();
    send
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }))
      .mockRejectedValueOnce(Object.assign(new Error('boom'), { statusCode: 500 }));
    const { service, rows } = makePush({
      keys: true,
      subs: [
        { id: 's1', userId: 'u1', endpoint: 'https://push.example/1', p256dh: 'k', auth: 'a' },
        { id: 's2', userId: 'u1', endpoint: 'https://push.example/2', p256dh: 'k', auth: 'a' },
        { id: 's3', userId: 'u1', endpoint: 'https://push.example/3', p256dh: 'k', auth: 'a' },
      ],
    });
    const result = await service.sendToUser('u1', {
      title: 'Your turn',
      body: 'Act now',
      href: '/table/t1',
      type: 'your_turn',
      notificationId: 'n1',
    });
    expect(result).toEqual({ sent: 1, removed: 1 });
    expect(rows.map((r) => r.id)).toEqual(['s1', 's3']);
    const payload = JSON.parse(send.mock.calls[0]?.[1] as string) as { title: string };
    expect(payload.title).toBe('Your turn');
  });
});
