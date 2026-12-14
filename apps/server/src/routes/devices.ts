import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import type { TokenMeterDB } from '../db.js';

const createDeviceSchema = z.object({
  name: z.string().trim().min(1, '设备名称不能为空').max(64),
  hostname: z.string().trim().max(128).optional(),
  os: z.string().trim().max(32).optional(),
});

const updateDeviceSchema = z.object({
  name: z.string().trim().min(1, '设备名称不能为空').max(64).optional(),
  hostname: z.string().trim().max(128).nullable().optional(),
  os: z.string().trim().max(32).nullable().optional(),
});

const manualEventSchema = z.object({
  tool: z.string().trim().min(1).max(40).default('custom'),
  provider: z.string().trim().max(40).optional(),
  model: z.string().trim().min(1, '模型名称不能为空').max(120),
  inputTokens: z.coerce.number().int().min(0),
  outputTokens: z.coerce.number().int().min(0),
  cacheReadTokens: z.coerce.number().int().min(0).default(0),
  cacheWriteTokens: z.coerce.number().int().min(0).default(0),
  project: z.string().trim().max(120).optional(),
  recordedAt: z.string().datetime({ offset: true }).optional(),
});

export function createDevicesRouter(db: TokenMeterDB): Hono {
  const router = new Hono();

  router.get('/', (c) => {
    return c.json({ devices: db.listDevices() });
  });

  router.post('/', async (c) => {
    const raw = await c.req.json().catch(() => null);
    const parsed = createDeviceSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: '请求参数不合法', details: parsed.error.flatten() },
        400,
      );
    }

    const result = db.createDevice(parsed.data);
    return c.json(result, 201);
  });

  router.patch('/:id', async (c) => {
    const id = c.req.param('id');
    const raw = await c.req.json().catch(() => null);
    const parsed = updateDeviceSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: '请求参数不合法', details: parsed.error.flatten() },
        400,
      );
    }

    const updated = db.updateDevice(id, parsed.data);
    if (!updated) {
      return c.json({ error: '未找到该设备' }, 404);
    }
    return c.json({ device: updated });
  });

  router.post('/:id/rotate-key', (c) => {
    const id = c.req.param('id');
    const result = db.rotateDeviceKey(id);
    if (!result) {
      return c.json({ error: '未找到该设备' }, 404);
    }
    return c.json(result);
  });

  router.delete('/:id', (c) => {
    const id = c.req.param('id');
    const deleted = db.deleteDevice(id);
    if (!deleted) {
      return c.json({ error: '未找到该设备' }, 404);
    }
    return c.json({ deleted: true, id });
  });

  router.post('/:id/manual-events', async (c) => {
    const id = c.req.param('id');
    const device = db.getDeviceById(id);
    if (!device) {
      return c.json({ error: '未找到该设备' }, 404);
    }

    const raw = await c.req.json().catch(() => null);
    const parsed = manualEventSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: '录入参数不合法', details: parsed.error.flatten() },
        400,
      );
    }

    const ev = parsed.data;
    const eventId = `manual_${randomUUID()}`;
    const result = db.ingestEvents(device.id, [
      {
        eventId,
        tool: ev.tool,
        provider: ev.provider,
        model: ev.model,
        inputTokens: ev.inputTokens,
        outputTokens: ev.outputTokens,
        cacheReadTokens: ev.cacheReadTokens,
        cacheWriteTokens: ev.cacheWriteTokens,
        project: ev.project ?? null,
        recordedAt: ev.recordedAt ?? new Date().toISOString(),
      },
    ]);

    db.touchDeviceHeartbeat(device.id, { syncCount: 1 });

    return c.json(
      {
        deviceId: device.id,
        eventId,
        ...result,
      },
      201,
    );
  });

  return router;
}
