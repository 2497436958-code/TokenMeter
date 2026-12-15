import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  calculateTokenCostUsd,
  inferProviderFromModel,
  normalizeModelIdentity,
  type BreakdownRow,
  type CreateDeviceResponse,
  type DeviceRecord,
  type DeviceWithStats,
  type HeatmapDay,
  type HeatmapResponse,
  type IngestEventPayload,
  type ModelEffortBreakdown,
  type OverviewResponse,
  type PaginatedEventsResponse,
  type TimeRangeKey,
  type TimeSeriesBucket,
  type TimeSeriesResponse,
  type TokenBreakdown,
  type UsageEventRow,
} from '@token-meter/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface StatsFilters {
  range: TimeRangeKey;
  tzOffsetMinutes?: number;
  from?: string;
  to?: string;
  deviceId?: string;
  tool?: string;
  model?: string;
}

interface DeviceRow {
  id: string;
  name: string;
  hostname: string | null;
  os: string | null;
  api_key_hash: string;
  api_key_prefix: string;
  is_demo: number;
  created_at: string;
  last_seen_at: string | null;
  last_sync_count: number;
}

interface AggRow {
  input_tokens: number | null;
  output_tokens: number | null;
  cache_read_tokens: number | null;
  cache_write_tokens: number | null;
  total_tokens: number | null;
  event_count: number | null;
}

export function hashApiKey(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

export function generateDeviceKey(): { apiKey: string; hash: string; prefix: string } {
  const apiKey = `tm_dev_${randomBytes(24).toString('hex')}`;
  return {
    apiKey,
    hash: hashApiKey(apiKey),
    prefix: `${apiKey.slice(0, 14)}...`,
  };
}

function toInt(value: unknown): number {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.round(n));
}

function calcCacheHitRate(input: number, cacheRead: number, cacheWrite: number): number {
  const denom = input + cacheRead + cacheWrite;
  if (denom <= 0) return 0;
  return Math.round((cacheRead / denom) * 1000) / 10;
}

function rowToDevice(row: DeviceRow): DeviceRecord {
  return {
    id: row.id,
    name: row.name,
    hostname: row.hostname,
    os: row.os,
    apiKeyPrefix: row.api_key_prefix,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    lastSyncCount: row.last_sync_count,
  };
}

function mapAggToBreakdown(row: AggRow | undefined, estimatedCostUsd = 0): TokenBreakdown {
  return {
    inputTokens: toInt(row?.input_tokens),
    outputTokens: toInt(row?.output_tokens),
    cacheReadTokens: toInt(row?.cache_read_tokens),
    cacheWriteTokens: toInt(row?.cache_write_tokens),
    totalTokens: toInt(row?.total_tokens),
    eventCount: toInt(row?.event_count),
    estimatedCostUsd,
  };
}

function formatDayKey(date: Date, tzOffsetMinutes: number): string {
  // tzOffsetMinutes follows Date.prototype.getTimezoneOffset() (UTC - local, e.g. -480 for UTC+8)
  const localMs = date.getTime() - tzOffsetMinutes * 60_000;
  const local = new Date(localMs);
  const y = local.getUTCFullYear();
  const m = String(local.getUTCMonth() + 1).padStart(2, '0');
  const d = String(local.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatHourKey(date: Date, tzOffsetMinutes: number): { key: string; label: string } {
  const localMs = date.getTime() - tzOffsetMinutes * 60_000;
  const local = new Date(localMs);
  const y = local.getUTCFullYear();
  const m = String(local.getUTCMonth() + 1).padStart(2, '0');
  const d = String(local.getUTCDate()).padStart(2, '0');
  const h = String(local.getUTCHours()).padStart(2, '0');
  return {
    key: `${y}-${m}-${d}T${h}:00`,
    label: `${h}:00`,
  };
}

export function resolveRange(
  range: TimeRangeKey,
  tzOffsetMinutes = 0,
  customFrom?: string,
  customTo?: string,
): { from: string | null; to: string } {
  const now = new Date();
  const to = now.toISOString();

  if (range === 'custom') {
    const parsedTo = customTo && !Number.isNaN(Date.parse(customTo)) ? new Date(customTo) : now;
    const parsedFrom =
      customFrom && !Number.isNaN(Date.parse(customFrom))
        ? new Date(customFrom)
        : new Date(parsedTo.getTime() - 86_400_000);
    return {
      from: parsedFrom.toISOString(),
      to: parsedTo.toISOString(),
    };
  }

  if (range === 'all') {
    return { from: null, to };
  }

  if (range === 'today') {
    const localMs = now.getTime() - tzOffsetMinutes * 60_000;
    const local = new Date(localMs);
    const midnightLocalUtcMs = Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate(),
      0,
      0,
      0,
      0,
    );
    const utcMidnightMs = midnightLocalUtcMs + tzOffsetMinutes * 60_000;
    return { from: new Date(utcMidnightMs).toISOString(), to };
  }

  const days = range === '7d' ? 7 : 30;
  const fromDate = new Date(now.getTime() - (days - 1) * 86_400_000);
  const localMs = fromDate.getTime() - tzOffsetMinutes * 60_000;
  const local = new Date(localMs);
  const startUtcMs =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 0, 0, 0, 0) +
    tzOffsetMinutes * 60_000;
  return { from: new Date(startUtcMs).toISOString(), to };
}

export class TokenMeterDB {
  private readonly db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath?: string) {
    const resolved =
      dbPath ||
      process.env.DB_PATH ||
      path.resolve(__dirname, '../../../data/token-meter.db');
    this.dbPath = resolved;
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    this.db = new DatabaseSync(resolved);
    this.init();
  }

  private init(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA synchronous = NORMAL;

      CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        hostname TEXT,
        os TEXT,
        api_key_hash TEXT NOT NULL UNIQUE,
        api_key_prefix TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        last_seen_at TEXT,
        last_sync_count INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS usage_events (
        event_id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
        tool TEXT NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        input_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        cache_read_tokens INTEGER NOT NULL DEFAULT 0,
        cache_write_tokens INTEGER NOT NULL DEFAULT 0,
        total_tokens INTEGER NOT NULL DEFAULT 0,
        session_id TEXT,
        project TEXT,
        recorded_at TEXT NOT NULL,
        ingested_at TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_events_recorded_at ON usage_events(recorded_at);
      CREATE INDEX IF NOT EXISTS idx_events_device_recorded ON usage_events(device_id, recorded_at);
      CREATE INDEX IF NOT EXISTS idx_events_tool_recorded ON usage_events(tool, recorded_at);
      CREATE INDEX IF NOT EXISTS idx_events_model_recorded ON usage_events(model, recorded_at);
    `);
  }

  close(): void {
    this.db.close();
  }

  listDevices(): DeviceRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM devices ORDER BY is_demo ASC, created_at DESC')
      .all() as unknown as DeviceRow[];
    return rows.map(rowToDevice);
  }

  getDeviceById(id: string): DeviceRecord | null {
    const row = this.db
      .prepare('SELECT * FROM devices WHERE id = ?')
      .get(id) as unknown as DeviceRow | undefined;
    return row ? rowToDevice(row) : null;
  }

  findDeviceByApiKey(apiKey: string): DeviceRecord | null {
    const hash = hashApiKey(apiKey);
    const row = this.db
      .prepare('SELECT * FROM devices WHERE api_key_hash = ?')
      .get(hash) as unknown as DeviceRow | undefined;
    return row ? rowToDevice(row) : null;
  }

  createDevice(input: {
    name: string;
    hostname?: string | null;
    os?: string | null;
    isDemo?: boolean;
  }): CreateDeviceResponse {
    const id = `dev_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const { apiKey, hash, prefix } = generateDeviceKey();
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO devices (id, name, hostname, os, api_key_hash, api_key_prefix, is_demo, created_at, last_seen_at, last_sync_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 0)`,
      )
      .run(
        id,
        input.name.trim(),
        input.hostname ?? null,
        input.os ?? null,
        hash,
        prefix,
        input.isDemo ? 1 : 0,
        now,
      );

    const device = this.getDeviceById(id)!;
    return { device, apiKey };
  }

  updateDevice(
    id: string,
    patch: { name?: string; hostname?: string | null; os?: string | null },
  ): DeviceRecord | null {
    const existing = this.getDeviceById(id);
    if (!existing) return null;

    const name = patch.name !== undefined ? patch.name.trim() : existing.name;
    const hostname = patch.hostname !== undefined ? patch.hostname : existing.hostname;
    const os = patch.os !== undefined ? patch.os : existing.os;

    this.db
      .prepare('UPDATE devices SET name = ?, hostname = ?, os = ? WHERE id = ?')
      .run(name, hostname, os, id);

    return this.getDeviceById(id);
  }

  rotateDeviceKey(id: string): CreateDeviceResponse | null {
    const existing = this.getDeviceById(id);
    if (!existing) return null;
    const { apiKey, hash, prefix } = generateDeviceKey();

    this.db
      .prepare('UPDATE devices SET api_key_hash = ?, api_key_prefix = ? WHERE id = ?')
      .run(hash, prefix, id);

    const device = this.getDeviceById(id)!;
    return { device, apiKey };
  }

  deleteDevice(id: string): boolean {
    const res = this.db.prepare('DELETE FROM devices WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  touchDeviceHeartbeat(
    id: string,
    info: { hostname?: string | null; os?: string | null; syncCount: number; seenAt?: string },
  ): void {
    const seenAt = info.seenAt ?? new Date().toISOString();
    this.db
      .prepare(
        `UPDATE devices
         SET last_seen_at = ?,
             last_sync_count = ?,
             hostname = COALESCE(?, hostname),
             os = COALESCE(?, os)
         WHERE id = ?`,
      )
      .run(seenAt, info.syncCount, info.hostname ?? null, info.os ?? null, id);
  }

  ingestEvents(
    deviceId: string,
    events: IngestEventPayload[],
    isDemo = false,
  ): { inserted: number; updated: number } {
    if (events.length === 0) {
      return { inserted: 0, updated: 0 };
    }

    const now = new Date().toISOString();
    const checkStmt = this.db.prepare(
      'SELECT device_id FROM usage_events WHERE event_id = ?',
    );
    const crossSourceStmt = this.db.prepare(`
      SELECT event_id FROM usage_events
      WHERE device_id = ?
        AND tool = ?
        AND input_tokens = ?
        AND output_tokens = ?
        AND cache_read_tokens = ?
        AND cache_write_tokens = ?
        AND recorded_at >= ?
        AND recorded_at <= ?
      LIMIT 1
    `);
    const upsertStmt = this.db.prepare(`
      INSERT INTO usage_events (
        event_id, device_id, tool, provider, model,
        input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, total_tokens,
        session_id, project, recorded_at, ingested_at, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(event_id) DO UPDATE SET
        tool = excluded.tool,
        provider = excluded.provider,
        model = excluded.model,
        input_tokens = excluded.input_tokens,
        output_tokens = excluded.output_tokens,
        cache_read_tokens = excluded.cache_read_tokens,
        cache_write_tokens = excluded.cache_write_tokens,
        total_tokens = excluded.total_tokens,
        session_id = excluded.session_id,
        project = excluded.project,
        recorded_at = excluded.recorded_at,
        ingested_at = excluded.ingested_at
      WHERE usage_events.device_id = excluded.device_id
    `);

    let inserted = 0;
    let updated = 0;

    this.db.exec('BEGIN');
    try {
      for (const ev of events) {
        const inputTokens = toInt(ev.inputTokens);
        const outputTokens = toInt(ev.outputTokens);
        const cacheReadTokens = toInt(ev.cacheReadTokens);
        const cacheWriteTokens = toInt(ev.cacheWriteTokens);
        const totalTokens = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens;
        const tool = ev.tool.trim() || 'custom';
        const model = ev.model.trim() || 'unknown';
        const provider = (ev.provider?.trim() || inferProviderFromModel(model, tool)).toLowerCase();
        const recordedMs = Date.parse(ev.recordedAt);
        const recordedAt = new Date(recordedMs).toISOString();

        const existing = checkStmt.get(ev.eventId) as { device_id: string } | undefined;
        if (!existing && Number.isFinite(recordedMs)) {
          const minIso = new Date(recordedMs - 30_000).toISOString();
          const maxIso = new Date(recordedMs + 30_000).toISOString();
          const candidate = crossSourceStmt.get(
            deviceId,
            tool,
            inputTokens,
            outputTokens,
            cacheReadTokens,
            cacheWriteTokens,
            minIso,
            maxIso,
          ) as { event_id: string } | undefined;
          if (candidate) {
            const incomingIsCcSwitch = ev.eventId.startsWith('cc-switch_');
            const existingIsCcSwitch = candidate.event_id.startsWith('cc-switch_');
            if (incomingIsCcSwitch !== existingIsCcSwitch) {
              continue;
            }
          }
        }

        upsertStmt.run(
          ev.eventId,
          deviceId,
          tool,
          provider,
          model,
          inputTokens,
          outputTokens,
          cacheReadTokens,
          cacheWriteTokens,
          totalTokens,
          ev.sessionId ?? null,
          ev.project ?? null,
          recordedAt,
          now,
          isDemo ? 1 : 0,
        );

        if (!existing) {
          inserted += 1;
        } else if (existing.device_id === deviceId) {
          updated += 1;
        }
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { inserted, updated };
  }

  private resolveMatchingRawModels(filterModel?: string): string[] | null {
    if (!filterModel) return null;
    const targetCanonical = normalizeModelIdentity(filterModel).canonicalId;
    const distinctRows = this.db
      .prepare('SELECT DISTINCT model, tool FROM usage_events')
      .all() as unknown as Array<{ model: string; tool: string }>;
    const matched = new Set<string>();
    for (const r of distinctRows) {
      if (
        r.model === filterModel ||
        normalizeModelIdentity(r.model, r.tool).canonicalId === targetCanonical
      ) {
        matched.add(r.model);
      }
    }
    return Array.from(matched);
  }

  private buildEventWhere(
    filters: StatsFilters,
    alias = 'e',
    options?: { skipDeviceFilter?: boolean },
  ): { sql: string; params: string[]; from: string | null; to: string } {
    const { from, to } = resolveRange(
      filters.range,
      filters.tzOffsetMinutes ?? 0,
      filters.from,
      filters.to,
    );
    const clauses: string[] = [];
    const params: string[] = [];

    if (from) {
      clauses.push(`${alias}.recorded_at >= ?`);
      params.push(from);
    }
    if (filters.range === 'custom' && to) {
      clauses.push(`${alias}.recorded_at <= ?`);
      params.push(to);
    }
    if (!options?.skipDeviceFilter && filters.deviceId) {
      clauses.push(`${alias}.device_id = ?`);
      params.push(filters.deviceId);
    }
    if (filters.tool) {
      clauses.push(`${alias}.tool = ?`);
      params.push(filters.tool);
    }
    const matchedModels = this.resolveMatchingRawModels(filters.model);
    if (matchedModels !== null) {
      if (matchedModels.length === 0) {
        clauses.push('1 = 0');
      } else {
        clauses.push(`${alias}.model IN (${matchedModels.map(() => '?').join(', ')})`);
        params.push(...matchedModels);
      }
    }

    return {
      sql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
      params,
      from,
      to,
    };
  }

  getOverview(filters: StatsFilters): OverviewResponse {
    const where = this.buildEventWhere(filters, 'e');
    const agg = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(e.input_tokens), 0) AS input_tokens,
           COALESCE(SUM(e.output_tokens), 0) AS output_tokens,
           COALESCE(SUM(e.cache_read_tokens), 0) AS cache_read_tokens,
           COALESCE(SUM(e.cache_write_tokens), 0) AS cache_write_tokens,
           COALESCE(SUM(e.total_tokens), 0) AS total_tokens,
           COUNT(*) AS event_count
         FROM usage_events e ${where.sql}`,
      )
      .get(...where.params) as unknown as AggRow | undefined;

    const counts = this.db
      .prepare(
        `SELECT
           COUNT(DISTINCT e.device_id) AS active_device_count,
           COUNT(DISTINCT e.tool) AS tool_count
         FROM usage_events e ${where.sql}`,
      )
      .get(...where.params) as unknown as
      | { active_device_count: number; tool_count: number }
      | undefined;

    const modelGroups = this.db
      .prepare(
        `SELECT
           e.model,
           e.tool,
           COALESCE(SUM(e.input_tokens), 0) AS input_tokens,
           COALESCE(SUM(e.output_tokens), 0) AS output_tokens,
           COALESCE(SUM(e.cache_read_tokens), 0) AS cache_read_tokens,
           COALESCE(SUM(e.cache_write_tokens), 0) AS cache_write_tokens
         FROM usage_events e ${where.sql}
         GROUP BY e.model, e.tool`,
      )
      .all(...where.params) as unknown as Array<{
      model: string;
      tool: string;
      input_tokens: number;
      output_tokens: number;
      cache_read_tokens: number;
      cache_write_tokens: number;
    }>;

    let estimatedCostUsd = 0;
    const canonicalModels = new Set<string>();
    for (const g of modelGroups) {
      canonicalModels.add(normalizeModelIdentity(g.model, g.tool).canonicalId);
      estimatedCostUsd += calculateTokenCostUsd(
        g.model,
        toInt(g.input_tokens),
        toInt(g.output_tokens),
        toInt(g.cache_read_tokens),
        toInt(g.cache_write_tokens),
        g.tool,
      );
    }

    const deviceTotal = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM devices')
      .get() as unknown as { cnt: number };

    const totals = mapAggToBreakdown(agg, estimatedCostUsd);
    return {
      range: filters.range,
      from: where.from,
      to: where.to,
      totals,
      cacheHitRate: calcCacheHitRate(
        totals.inputTokens,
        totals.cacheReadTokens,
        totals.cacheWriteTokens,
      ),
      deviceCount: toInt(deviceTotal.cnt),
      activeDeviceCount: toInt(counts?.active_device_count),
      modelCount: canonicalModels.size,
      toolCount: toInt(counts?.tool_count),
    };
  }

  getTimeSeries(filters: StatsFilters): TimeSeriesResponse {
    const tzOffset = filters.tzOffsetMinutes ?? 0;
    const where = this.buildEventWhere(filters, 'e');
    const customSpanMs =
      filters.range === 'custom' && where.from
        ? Math.max(0, new Date(where.to).getTime() - new Date(where.from).getTime())
        : 0;
    const granularity: 'hour' | 'day' =
      filters.range === 'today' ||
      (filters.range === 'custom' && customSpanMs <= 72 * 3_600_000)
        ? 'hour'
        : 'day';

    const rows = this.db
      .prepare(
        `SELECT
           e.device_id,
           d.name AS device_name,
           e.tool,
           e.model,
           e.input_tokens,
           e.output_tokens,
           e.cache_read_tokens,
           e.cache_write_tokens,
           e.total_tokens,
           e.recorded_at
         FROM usage_events e
         JOIN devices d ON d.id = e.device_id
         ${where.sql}
         ORDER BY e.recorded_at ASC`,
      )
      .all(...where.params) as unknown as Array<{
      device_id: string;
      device_name: string;
      tool: string;
      model: string;
      input_tokens: number;
      output_tokens: number;
      cache_read_tokens: number;
      cache_write_tokens: number;
      total_tokens: number;
      recorded_at: string;
    }>;

    const devicesMap = new Map<string, string>();
    for (const dev of this.listDevices()) {
      if (!filters.deviceId || dev.id === filters.deviceId) {
        devicesMap.set(dev.id, dev.name);
      }
    }

    const bucketMap = new Map<string, TimeSeriesBucket>();

    const ensureBucket = (key: string, label: string): TimeSeriesBucket => {
      let existing = bucketMap.get(key);
      if (!existing) {
        existing = {
          bucket: key,
          label,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          totalTokens: 0,
          eventCount: 0,
          estimatedCostUsd: 0,
          byDevice: {},
        };
        bucketMap.set(key, existing);
      }
      return existing;
    };

    const now = new Date();
    if (filters.range === 'today') {
      const startMs = new Date(where.from!).getTime();
      for (let h = 0; h < 24; h += 1) {
        const dt = new Date(startMs + h * 3_600_000);
        const { key, label } = formatHourKey(dt, tzOffset);
        ensureBucket(key, label);
      }
    } else if (filters.range === 'custom' && granularity === 'hour') {
      const startMs = new Date(where.from!).getTime();
      const endMs = new Date(where.to).getTime();
      let cursorMs = Math.floor(startMs / 3_600_000) * 3_600_000;
      let guard = 0;
      while (cursorMs <= endMs && guard < 96) {
        const dt = new Date(cursorMs);
        const { key, label } = formatHourKey(dt, tzOffset);
        const showDate = customSpanMs > 24 * 3_600_000;
        ensureBucket(key, showDate ? `${key.slice(5, 10)} ${label}` : label);
        cursorMs += 3_600_000;
        guard += 1;
      }
    } else if (filters.range === 'custom' && granularity === 'day') {
      const firstDay = formatDayKey(new Date(where.from!), tzOffset);
      const lastDay = formatDayKey(new Date(where.to), tzOffset);
      const cursor = new Date(`${firstDay}T00:00:00.000Z`);
      const end = new Date(`${lastDay}T00:00:00.000Z`);
      let guard = 0;
      while (cursor <= end && guard < 366) {
        const dayKey = cursor.toISOString().slice(0, 10);
        ensureBucket(dayKey, dayKey.slice(5));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        guard += 1;
      }
    } else if (filters.range === '7d' || filters.range === '30d') {
      const days = filters.range === '7d' ? 7 : 30;
      const startMs = new Date(where.from!).getTime();
      for (let d = 0; d < days; d += 1) {
        const dt = new Date(startMs + d * 86_400_000);
        const dayKey = formatDayKey(dt, tzOffset);
        ensureBucket(dayKey, dayKey.slice(5));
      }
    } else if (rows.length > 0) {
      const firstDate = new Date(rows[0].recorded_at);
      const firstDay = formatDayKey(firstDate, tzOffset);
      const lastDay = formatDayKey(now, tzOffset);
      const cursor = new Date(`${firstDay}T00:00:00.000Z`);
      const end = new Date(`${lastDay}T00:00:00.000Z`);
      let guard = 0;
      while (cursor <= end && guard < 366) {
        const dayKey = cursor.toISOString().slice(0, 10);
        ensureBucket(dayKey, dayKey.slice(5));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        guard += 1;
      }
    }

    for (const row of rows) {
      devicesMap.set(row.device_id, row.device_name);
      const dt = new Date(row.recorded_at);
      const bucketInfo =
        granularity === 'hour'
          ? formatHourKey(dt, tzOffset)
          : (() => {
              const key = formatDayKey(dt, tzOffset);
              return { key, label: key.slice(5) };
            })();
      const bucket = ensureBucket(bucketInfo.key, bucketInfo.label);
      const inTok = toInt(row.input_tokens);
      const outTok = toInt(row.output_tokens);
      const crTok = toInt(row.cache_read_tokens);
      const cwTok = toInt(row.cache_write_tokens);
      const totTok = toInt(row.total_tokens);
      bucket.inputTokens += inTok;
      bucket.outputTokens += outTok;
      bucket.cacheReadTokens += crTok;
      bucket.cacheWriteTokens += cwTok;
      bucket.totalTokens += totTok;
      bucket.eventCount += 1;
      bucket.estimatedCostUsd += calculateTokenCostUsd(
        row.model,
        inTok,
        outTok,
        crTok,
        cwTok,
        row.tool,
      );
      bucket.byDevice[row.device_id] = (bucket.byDevice[row.device_id] ?? 0) + totTok;
    }

    const buckets = Array.from(bucketMap.values()).sort((a, b) =>
      a.bucket.localeCompare(b.bucket),
    );
    const devices = Array.from(devicesMap.entries()).map(([id, name]) => ({ id, name }));

    return { granularity, buckets, devices };
  }

  getDeviceStats(filters: StatsFilters): DeviceWithStats[] {
    const devices = this.listDevices();
    const where = this.buildEventWhere(filters, 'e', { skipDeviceFilter: true });

    const aggRows = this.db
      .prepare(
        `SELECT
           e.device_id,
           COALESCE(SUM(e.input_tokens), 0) AS input_tokens,
           COALESCE(SUM(e.output_tokens), 0) AS output_tokens,
           COALESCE(SUM(e.cache_read_tokens), 0) AS cache_read_tokens,
           COALESCE(SUM(e.cache_write_tokens), 0) AS cache_write_tokens,
           COALESCE(SUM(e.total_tokens), 0) AS total_tokens,
           COUNT(*) AS event_count
         FROM usage_events e
         ${where.sql}
         GROUP BY e.device_id`,
      )
      .all(...where.params) as unknown as Array<AggRow & { device_id: string }>;

    const modelRows = this.db
      .prepare(
        `SELECT
           e.device_id,
           e.model,
           e.tool,
           COALESCE(SUM(e.input_tokens), 0) AS input_tokens,
           COALESCE(SUM(e.output_tokens), 0) AS output_tokens,
           COALESCE(SUM(e.cache_read_tokens), 0) AS cache_read_tokens,
           COALESCE(SUM(e.cache_write_tokens), 0) AS cache_write_tokens,
           COALESCE(SUM(e.total_tokens), 0) AS tokens
         FROM usage_events e
         ${where.sql}
         GROUP BY e.device_id, e.model, e.tool`,
      )
      .all(...where.params) as unknown as Array<{
      device_id: string;
      model: string;
      tool: string;
      input_tokens: number;
      output_tokens: number;
      cache_read_tokens: number;
      cache_write_tokens: number;
      tokens: number;
    }>;

    const toolRows = this.db
      .prepare(
        `SELECT e.device_id, e.tool, SUM(e.total_tokens) AS tokens
         FROM usage_events e
         ${where.sql}
         GROUP BY e.device_id, e.tool
         ORDER BY tokens DESC`,
      )
      .all(...where.params) as unknown as Array<{
      device_id: string;
      tool: string;
      tokens: number;
    }>;

    const costByDevice = new Map<string, number>();
    const canonicalModelsByDevice = new Map<string, Map<string, { name: string; tokens: number }>>();
    for (const r of modelRows) {
      const cost = calculateTokenCostUsd(
        r.model,
        toInt(r.input_tokens),
        toInt(r.output_tokens),
        toInt(r.cache_read_tokens),
        toInt(r.cache_write_tokens),
        r.tool,
      );
      costByDevice.set(r.device_id, (costByDevice.get(r.device_id) ?? 0) + cost);

      const idInfo = normalizeModelIdentity(r.model, r.tool);
      let devModels = canonicalModelsByDevice.get(r.device_id);
      if (!devModels) {
        devModels = new Map();
        canonicalModelsByDevice.set(r.device_id, devModels);
      }
      const prev = devModels.get(idInfo.canonicalId);
      if (prev) {
        prev.tokens += toInt(r.tokens);
      } else {
        devModels.set(idInfo.canonicalId, {
          name: idInfo.displayName,
          tokens: toInt(r.tokens),
        });
      }
    }

    const aggByDevice = new Map<string, TokenBreakdown>();
    let grandTotal = 0;
    for (const row of aggRows) {
      const b = mapAggToBreakdown(row, costByDevice.get(row.device_id) ?? 0);
      aggByDevice.set(row.device_id, b);
      grandTotal += b.totalTokens;
    }

    const modelsByDevice = new Map<string, string[]>();
    for (const [devId, map] of canonicalModelsByDevice.entries()) {
      const top = Array.from(map.values())
        .sort((a, b) => b.tokens - a.tokens)
        .slice(0, 3)
        .map((m) => m.name);
      modelsByDevice.set(devId, top);
    }

    const toolsByDevice = new Map<string, string[]>();
    for (const r of toolRows) {
      const list = toolsByDevice.get(r.device_id) ?? [];
      list.push(r.tool);
      toolsByDevice.set(r.device_id, list);
    }

    const emptyStats: TokenBreakdown = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      totalTokens: 0,
      eventCount: 0,
      estimatedCostUsd: 0,
    };

    return devices
      .filter((dev) => !filters.deviceId || dev.id === filters.deviceId)
      .map((dev) => {
        const stats = aggByDevice.get(dev.id) ?? { ...emptyStats };
        const sharePercent =
          grandTotal > 0 ? Math.round((stats.totalTokens / grandTotal) * 1000) / 10 : 0;
        return {
          ...dev,
          stats,
          sharePercent,
          topModels: modelsByDevice.get(dev.id) ?? [],
          tools: toolsByDevice.get(dev.id) ?? [],
        };
      })
      .sort((a, b) => {
        if (b.stats.totalTokens !== a.stats.totalTokens) {
          return b.stats.totalTokens - a.stats.totalTokens;
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
  }

  getModelBreakdown(filters: StatsFilters): BreakdownRow[] {
    const where = this.buildEventWhere(filters, 'e');
    const rows = this.db
      .prepare(
        `SELECT
           e.model,
           e.tool,
           e.device_id,
           COALESCE(SUM(e.input_tokens), 0) AS input_tokens,
           COALESCE(SUM(e.output_tokens), 0) AS output_tokens,
           COALESCE(SUM(e.cache_read_tokens), 0) AS cache_read_tokens,
           COALESCE(SUM(e.cache_write_tokens), 0) AS cache_write_tokens,
           COALESCE(SUM(e.total_tokens), 0) AS total_tokens,
           COUNT(*) AS event_count
         FROM usage_events e
         ${where.sql}
         GROUP BY e.model, e.tool, e.device_id`,
      )
      .all(...where.params) as unknown as Array<
      AggRow & { model: string; tool: string; device_id: string }
    >;

    interface EffortAcc {
      effort: string;
      label: string;
      inputTokens: number;
      outputTokens: number;
      cacheReadTokens: number;
      cacheWriteTokens: number;
      totalTokens: number;
      eventCount: number;
      estimatedCostUsd: number;
      rawModels: Set<string>;
    }

    interface ModelAcc {
      canonicalId: string;
      displayName: string;
      provider: string;
      inputTokens: number;
      outputTokens: number;
      cacheReadTokens: number;
      cacheWriteTokens: number;
      totalTokens: number;
      eventCount: number;
      estimatedCostUsd: number;
      deviceIds: Set<string>;
      rawModels: Set<string>;
      efforts: Map<string, EffortAcc>;
    }

    const grouped = new Map<string, ModelAcc>();
    let grandTotal = 0;

    for (const r of rows) {
      const idInfo = normalizeModelIdentity(r.model, r.tool);
      const inTok = toInt(r.input_tokens);
      const outTok = toInt(r.output_tokens);
      const crTok = toInt(r.cache_read_tokens);
      const cwTok = toInt(r.cache_write_tokens);
      const totTok = toInt(r.total_tokens);
      const evCnt = toInt(r.event_count);
      const cost = calculateTokenCostUsd(r.model, inTok, outTok, crTok, cwTok, r.tool);

      grandTotal += totTok;

      let acc = grouped.get(idInfo.canonicalId);
      if (!acc) {
        acc = {
          canonicalId: idInfo.canonicalId,
          displayName: idInfo.displayName,
          provider: idInfo.provider,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          totalTokens: 0,
          eventCount: 0,
          estimatedCostUsd: 0,
          deviceIds: new Set(),
          rawModels: new Set(),
          efforts: new Map(),
        };
        grouped.set(idInfo.canonicalId, acc);
      }

      acc.inputTokens += inTok;
      acc.outputTokens += outTok;
      acc.cacheReadTokens += crTok;
      acc.cacheWriteTokens += cwTok;
      acc.totalTokens += totTok;
      acc.eventCount += evCnt;
      acc.estimatedCostUsd += cost;
      acc.deviceIds.add(r.device_id);
      acc.rawModels.add(r.model);

      const effortKey = idInfo.effort ?? 'default';
      const effortLabel = idInfo.effortLabel ?? '标准 / 默认';
      let eff = acc.efforts.get(effortKey);
      if (!eff) {
        eff = {
          effort: effortKey,
          label: effortLabel,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          totalTokens: 0,
          eventCount: 0,
          estimatedCostUsd: 0,
          rawModels: new Set(),
        };
        acc.efforts.set(effortKey, eff);
      }
      eff.inputTokens += inTok;
      eff.outputTokens += outTok;
      eff.cacheReadTokens += crTok;
      eff.cacheWriteTokens += cwTok;
      eff.totalTokens += totTok;
      eff.eventCount += evCnt;
      eff.estimatedCostUsd += cost;
      eff.rawModels.add(r.model);
    }

    return Array.from(grouped.values())
      .map((acc) => {
        const efforts: ModelEffortBreakdown[] = Array.from(acc.efforts.values())
          .map((e) => ({
            effort: e.effort,
            label: e.label,
            inputTokens: e.inputTokens,
            outputTokens: e.outputTokens,
            cacheReadTokens: e.cacheReadTokens,
            cacheWriteTokens: e.cacheWriteTokens,
            totalTokens: e.totalTokens,
            eventCount: e.eventCount,
            estimatedCostUsd: e.estimatedCostUsd,
            sharePercent:
              acc.totalTokens > 0
                ? Math.round((e.totalTokens / acc.totalTokens) * 1000) / 10
                : 0,
            rawModels: Array.from(e.rawModels),
          }))
          .sort((a, b) => b.totalTokens - a.totalTokens);

        return {
          key: acc.canonicalId,
          label: acc.displayName,
          provider: acc.provider,
          inputTokens: acc.inputTokens,
          outputTokens: acc.outputTokens,
          cacheReadTokens: acc.cacheReadTokens,
          cacheWriteTokens: acc.cacheWriteTokens,
          totalTokens: acc.totalTokens,
          eventCount: acc.eventCount,
          estimatedCostUsd: acc.estimatedCostUsd,
          sharePercent:
            grandTotal > 0 ? Math.round((acc.totalTokens / grandTotal) * 1000) / 10 : 0,
          cacheHitRate: calcCacheHitRate(
            acc.inputTokens,
            acc.cacheReadTokens,
            acc.cacheWriteTokens,
          ),
          deviceCount: acc.deviceIds.size,
          efforts,
          rawModels: Array.from(acc.rawModels),
        };
      })
      .sort((a, b) => b.totalTokens - a.totalTokens);
  }

  getToolBreakdown(filters: StatsFilters): BreakdownRow[] {
    const where = this.buildEventWhere(filters, 'e');
    const rows = this.db
      .prepare(
        `SELECT
           e.tool AS key,
           COALESCE(SUM(e.input_tokens), 0) AS input_tokens,
           COALESCE(SUM(e.output_tokens), 0) AS output_tokens,
           COALESCE(SUM(e.cache_read_tokens), 0) AS cache_read_tokens,
           COALESCE(SUM(e.cache_write_tokens), 0) AS cache_write_tokens,
           COALESCE(SUM(e.total_tokens), 0) AS total_tokens,
           COUNT(*) AS event_count,
           COUNT(DISTINCT e.device_id) AS device_count
         FROM usage_events e
         ${where.sql}
         GROUP BY e.tool
         ORDER BY total_tokens DESC`,
      )
      .all(...where.params) as unknown as Array<
      AggRow & { key: string; device_count: number }
    >;

    const costGroups = this.db
      .prepare(
        `SELECT
           e.tool,
           e.model,
           COALESCE(SUM(e.input_tokens), 0) AS input_tokens,
           COALESCE(SUM(e.output_tokens), 0) AS output_tokens,
           COALESCE(SUM(e.cache_read_tokens), 0) AS cache_read_tokens,
           COALESCE(SUM(e.cache_write_tokens), 0) AS cache_write_tokens
         FROM usage_events e
         ${where.sql}
         GROUP BY e.tool, e.model`,
      )
      .all(...where.params) as unknown as Array<{
      tool: string;
      model: string;
      input_tokens: number;
      output_tokens: number;
      cache_read_tokens: number;
      cache_write_tokens: number;
    }>;

    const costByTool = new Map<string, number>();
    for (const cg of costGroups) {
      const c = calculateTokenCostUsd(
        cg.model,
        toInt(cg.input_tokens),
        toInt(cg.output_tokens),
        toInt(cg.cache_read_tokens),
        toInt(cg.cache_write_tokens),
        cg.tool,
      );
      costByTool.set(cg.tool, (costByTool.get(cg.tool) ?? 0) + c);
    }

    const grandTotal = rows.reduce((sum, r) => sum + toInt(r.total_tokens), 0);
    return rows.map((r) => {
      const b = mapAggToBreakdown(r, costByTool.get(r.key) ?? 0);
      return {
        ...b,
        key: r.key,
        label: r.key,
        sharePercent: grandTotal > 0 ? Math.round((b.totalTokens / grandTotal) * 1000) / 10 : 0,
        cacheHitRate: calcCacheHitRate(b.inputTokens, b.cacheReadTokens, b.cacheWriteTokens),
        deviceCount: toInt(r.device_count),
      };
    });
  }

  getEvents(filters: StatsFilters, page = 1, pageSize = 25): PaginatedEventsResponse {
    const safePage = Math.max(1, page);
    const safePageSize = Math.min(100, Math.max(1, pageSize));
    const offset = (safePage - 1) * safePageSize;
    const where = this.buildEventWhere(filters, 'e');

    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM usage_events e ${where.sql}`)
      .get(...where.params) as unknown as { cnt: number };

    const rows = this.db
      .prepare(
        `SELECT
           e.event_id,
           e.device_id,
           d.name AS device_name,
           e.tool,
           e.provider,
           e.model,
           e.input_tokens,
           e.output_tokens,
           e.cache_read_tokens,
           e.cache_write_tokens,
           e.total_tokens,
           e.session_id,
           e.project,
           e.recorded_at,
           e.ingested_at
         FROM usage_events e
         JOIN devices d ON d.id = e.device_id
         ${where.sql}
         ORDER BY e.recorded_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...where.params, safePageSize, offset) as unknown as Array<{
      event_id: string;
      device_id: string;
      device_name: string;
      tool: string;
      provider: string;
      model: string;
      input_tokens: number;
      output_tokens: number;
      cache_read_tokens: number;
      cache_write_tokens: number;
      total_tokens: number;
      session_id: string | null;
      project: string | null;
      recorded_at: string;
      ingested_at: string;
    }>;

    const items: UsageEventRow[] = rows.map((r) => {
      const inTok = toInt(r.input_tokens);
      const outTok = toInt(r.output_tokens);
      const crTok = toInt(r.cache_read_tokens);
      const cwTok = toInt(r.cache_write_tokens);
      const idInfo = normalizeModelIdentity(r.model, r.tool);
      return {
        eventId: r.event_id,
        deviceId: r.device_id,
        deviceName: r.device_name,
        tool: r.tool,
        provider: idInfo.provider || r.provider,
        model: r.model,
        modelDisplayName: idInfo.displayName,
        thinkingEffort: idInfo.effortLabel,
        inputTokens: inTok,
        outputTokens: outTok,
        cacheReadTokens: crTok,
        cacheWriteTokens: cwTok,
        totalTokens: toInt(r.total_tokens),
        estimatedCostUsd: calculateTokenCostUsd(r.model, inTok, outTok, crTok, cwTok, r.tool),
        sessionId: r.session_id,
        project: r.project,
        recordedAt: r.recorded_at,
        ingestedAt: r.ingested_at,
      };
    });

    return {
      items,
      total: toInt(countRow.cnt),
      page: safePage,
      pageSize: safePageSize,
    };
  }

  getHeatmap(filters: {
    tzOffsetMinutes?: number;
    days?: number;
    deviceId?: string;
    tool?: string;
    model?: string;
  }): HeatmapResponse {
    const tzOffset = filters.tzOffsetMinutes ?? 0;
    const totalDays = Math.min(366, Math.max(30, Math.round(filters.days ?? 365)));
    const now = new Date();
    const todayKey = formatDayKey(now, tzOffset);
    const [ty, tm, td] = todayKey.split('-').map(Number);

    const endUtcDay = new Date(Date.UTC(ty, tm - 1, td));
    const startUtcDay = new Date(endUtcDay);
    startUtcDay.setUTCDate(startUtcDay.getUTCDate() - (totalDays - 1));

    const fromKey = startUtcDay.toISOString().slice(0, 10);
    const fromIso = new Date(startUtcDay.getTime() + tzOffset * 60_000).toISOString();

    const clauses: string[] = ['e.recorded_at >= ?'];
    const params: string[] = [fromIso];
    if (filters.deviceId) {
      clauses.push('e.device_id = ?');
      params.push(filters.deviceId);
    }
    if (filters.tool) {
      clauses.push('e.tool = ?');
      params.push(filters.tool);
    }
    const matchedModels = this.resolveMatchingRawModels(filters.model);
    if (matchedModels !== null) {
      if (matchedModels.length === 0) {
        clauses.push('1 = 0');
      } else {
        clauses.push(`e.model IN (${matchedModels.map(() => '?').join(', ')})`);
        params.push(...matchedModels);
      }
    }

    const rows = this.db
      .prepare(
        `SELECT
           e.recorded_at,
           e.input_tokens,
           e.output_tokens,
           e.cache_read_tokens,
           e.cache_write_tokens,
           e.total_tokens
         FROM usage_events e
         WHERE ${clauses.join(' AND ')}`,
      )
      .all(...params) as unknown as Array<{
      recorded_at: string;
      input_tokens: number;
      output_tokens: number;
      cache_read_tokens: number;
      cache_write_tokens: number;
      total_tokens: number;
    }>;

    const byDay = new Map<
      string,
      {
        inputTokens: number;
        outputTokens: number;
        cacheReadTokens: number;
        cacheWriteTokens: number;
        totalTokens: number;
        eventCount: number;
      }
    >();

    for (const r of rows) {
      const dayKey = formatDayKey(new Date(r.recorded_at), tzOffset);
      let entry = byDay.get(dayKey);
      if (!entry) {
        entry = {
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          totalTokens: 0,
          eventCount: 0,
        };
        byDay.set(dayKey, entry);
      }
      entry.inputTokens += toInt(r.input_tokens);
      entry.outputTokens += toInt(r.output_tokens);
      entry.cacheReadTokens += toInt(r.cache_read_tokens);
      entry.cacheWriteTokens += toInt(r.cache_write_tokens);
      entry.totalTokens += toInt(r.total_tokens);
      entry.eventCount += 1;
    }

    const dayList: Array<Omit<HeatmapDay, 'level'>> = [];
    const cursor = new Date(startUtcDay);
    for (let i = 0; i < totalDays; i += 1) {
      const key = cursor.toISOString().slice(0, 10);
      const agg = byDay.get(key);
      dayList.push({
        date: key,
        totalTokens: agg?.totalTokens ?? 0,
        inputTokens: agg?.inputTokens ?? 0,
        outputTokens: agg?.outputTokens ?? 0,
        cacheReadTokens: agg?.cacheReadTokens ?? 0,
        cacheWriteTokens: agg?.cacheWriteTokens ?? 0,
        eventCount: agg?.eventCount ?? 0,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    const nonZero = dayList
      .map((d) => d.totalTokens)
      .filter((v) => v > 0)
      .sort((a, b) => a - b);

    const q1 = nonZero.length > 0 ? nonZero[Math.floor(nonZero.length * 0.25)] : 0;
    const q2 = nonZero.length > 0 ? nonZero[Math.floor(nonZero.length * 0.5)] : 0;
    const q3 = nonZero.length > 0 ? nonZero[Math.floor(nonZero.length * 0.75)] : 0;

    let totalTokens = 0;
    let activeDays = 0;
    let maxDayTokens = 0;
    let longestStreak = 0;
    let runningStreak = 0;

    const days: HeatmapDay[] = dayList.map((d) => {
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (d.totalTokens > 0) {
        activeDays += 1;
        totalTokens += d.totalTokens;
        if (d.totalTokens > maxDayTokens) maxDayTokens = d.totalTokens;
        runningStreak += 1;
        if (runningStreak > longestStreak) longestStreak = runningStreak;

        if (nonZero.length === 1 || d.totalTokens >= q3) level = 4;
        else if (d.totalTokens >= q2) level = 3;
        else if (d.totalTokens >= q1) level = 2;
        else level = 1;
      } else {
        runningStreak = 0;
      }
      return { ...d, level };
    });

    // Current streak: consecutive active days ending today, or ending yesterday if today is still 0
    let currentStreak = 0;
    let idx = days.length - 1;
    if (idx >= 0 && days[idx].totalTokens === 0) {
      idx -= 1;
    }
    while (idx >= 0 && days[idx].totalTokens > 0) {
      currentStreak += 1;
      idx -= 1;
    }

    return {
      from: fromKey,
      to: todayKey,
      days,
      totalTokens,
      activeDays,
      maxDayTokens,
      currentStreak,
      longestStreak,
    };
  }
}
