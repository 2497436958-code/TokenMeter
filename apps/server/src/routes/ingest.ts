import { Hono } from 'hono';
import { z } from 'zod';
import type { IngestResponse } from '@token-meter/shared';
import type { TokenMeterDB } from '../db.js';

const eventSchema = z.object({
  eventId: z.string().trim().min(1).max(200),
  tool: z.string().trim().min(1).max(48),
  provider: z.string().trim().max(48).optional(),
  model: z.string().trim().min(1).max(160),
  inputTokens: z.coerce.number().min(0),
  outputTokens: z.coerce.number().min(0),
  cacheReadTokens: z.coerce.number().min(0).optional().default(0),
  cacheWriteTokens: z.coerce.number().min(0).optional().default(0),
  sessionId: z.string().trim().max(160).nullable().optional(),
  project: z.string().trim().max(160).nullable().optional(),
  recordedAt: z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'recordedAt 必须是合法的时间戳',
  }),
});

const ingestRequestSchema = z.object({
  hostname: z.string().trim().max(160).optional(),
  os: z.string().trim().max(48).optional(),
  events: z.array(eventSchema).max(1000),
});

function extractDeviceKey(authHeader?: string, altHeader?: string): string | null {
  if (altHeader && altHeader.trim()) {
    return altHeader.trim();
  }
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function createIngestRouter(db: TokenMeterDB): Hono {
  const router = new Hono();

  router.post('/', async (c) => {
    const apiKey = extractDeviceKey(
      c.req.header('Authorization'),
      c.req.header('X-Device-Key'),
    );
    if (!apiKey) {
      return c.json({ error: '缺少设备鉴权密钥（Authorization: Bearer <key>）' }, 401);
    }

    const device = db.findDeviceByApiKey(apiKey);
    if (!device) {
      return c.json({ error: '无效的设备密钥' }, 401);
    }

    const raw = await c.req.json().catch(() => null);
    const parsed = ingestRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: '上报数据格式不合法', details: parsed.error.flatten() },
        400,
      );
    }

    const { hostname, os, events } = parsed.data;
    const { inserted, updated } = db.ingestEvents(device.id, events, false);
    db.touchDeviceHeartbeat(device.id, {
      hostname: hostname ?? null,
      os: os ?? null,
      syncCount: events.length,
    });

    const response: IngestResponse = {
      deviceId: device.id,
      deviceName: device.name,
      received: events.length,
      inserted,
      updated,
      serverTime: new Date().toISOString(),
    };

    return c.json(response);
  });

  return router;
}
