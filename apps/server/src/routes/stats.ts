import { Hono } from 'hono';
import { z } from 'zod';
import type { TimeRangeKey } from '@token-meter/shared';
import type { StatsFilters, TokenMeterDB } from '../db.js';

const filtersQuerySchema = z.object({
  range: z.enum(['today', '7d', '30d', 'all', 'custom']).default('7d'),
  tzOffset: z.coerce.number().int().min(-840).max(840).default(0),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  deviceId: z.string().trim().optional(),
  tool: z.string().trim().optional(),
  model: z.string().trim().optional(),
});

const eventsQuerySchema = filtersQuerySchema.extend({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

const heatmapQuerySchema = z.object({
  days: z.coerce.number().int().min(30).max(366).default(365),
  tzOffset: z.coerce.number().int().min(-840).max(840).default(0),
  deviceId: z.string().trim().optional(),
  tool: z.string().trim().optional(),
  model: z.string().trim().optional(),
});

function toStatsFilters(q: z.infer<typeof filtersQuerySchema>): StatsFilters {
  return {
    range: q.range as TimeRangeKey,
    tzOffsetMinutes: q.tzOffset,
    from: q.from || undefined,
    to: q.to || undefined,
    deviceId: q.deviceId || undefined,
    tool: q.tool || undefined,
    model: q.model || undefined,
  };
}

export function createStatsRouter(db: TokenMeterDB): Hono {
  const router = new Hono();

  router.get('/overview', (c) => {
    const parsed = filtersQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: '查询参数不合法', details: parsed.error.flatten() }, 400);
    }
    return c.json(db.getOverview(toStatsFilters(parsed.data)));
  });

  router.get('/timeseries', (c) => {
    const parsed = filtersQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: '查询参数不合法', details: parsed.error.flatten() }, 400);
    }
    return c.json(db.getTimeSeries(toStatsFilters(parsed.data)));
  });

  router.get('/devices', (c) => {
    const parsed = filtersQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: '查询参数不合法', details: parsed.error.flatten() }, 400);
    }
    return c.json({ devices: db.getDeviceStats(toStatsFilters(parsed.data)) });
  });

  router.get('/models', (c) => {
    const parsed = filtersQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: '查询参数不合法', details: parsed.error.flatten() }, 400);
    }
    return c.json({ models: db.getModelBreakdown(toStatsFilters(parsed.data)) });
  });

  router.get('/tools', (c) => {
    const parsed = filtersQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: '查询参数不合法', details: parsed.error.flatten() }, 400);
    }
    return c.json({ tools: db.getToolBreakdown(toStatsFilters(parsed.data)) });
  });

  router.get('/events', (c) => {
    const parsed = eventsQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: '查询参数不合法', details: parsed.error.flatten() }, 400);
    }
    const q = parsed.data;
    return c.json(db.getEvents(toStatsFilters(q), q.page, q.pageSize));
  });

  router.get('/heatmap', (c) => {
    const parsed = heatmapQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: '查询参数不合法', details: parsed.error.flatten() }, 400);
    }
    const q = parsed.data;
    return c.json(
      db.getHeatmap({
        days: q.days,
        tzOffsetMinutes: q.tzOffset,
        deviceId: q.deviceId || undefined,
        tool: q.tool || undefined,
        model: q.model || undefined,
      }),
    );
  });

  return router;
}
