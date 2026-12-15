import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IngestEventPayload } from '@token-meter/shared';
import {
  makeEventId,
  toSafeInt,
  type FileCursorState,
  type LogParser,
} from './types.js';

type SqliteDatabaseSync = import('node:sqlite').DatabaseSync;
let DatabaseSyncCtor:
  | (new (location: string, options?: { readOnly?: boolean }) => SqliteDatabaseSync)
  | null = null;

try {
  const mod = await import('node:sqlite');
  DatabaseSyncCtor = mod.DatabaseSync;
} catch {
  DatabaseSyncCtor = null;
}

export function getCcSwitchDbPath(): string {
  return (
    process.env.CC_SWITCH_DB_PATH?.trim() ||
    path.join(os.homedir(), '.cc-switch', 'cc-switch.db')
  );
}

export function normalizeCcSwitchTool(appType: string): string {
  const norm = appType.trim().toLowerCase();
  if (norm === 'claude') return 'claude-code';
  if (norm === 'codex') return 'codex';
  if (norm === 'gemini') return 'gemini-cli';
  if (norm === 'agy') return 'antigravity';
  if (norm === 'opencode') return 'opencode';
  return norm || 'cc-switch';
}

function resolveUncachedInput(
  rawInput: number,
  cacheRead: number,
  semantics: number,
  appType: string,
): number {
  if (semantics === 1) {
    return Math.max(0, rawInput - cacheRead);
  }
  if (semantics === 2) {
    return rawInput;
  }
  const app = appType.trim().toLowerCase();
  if ((app === 'codex' || app === 'gemini') && rawInput >= cacheRead) {
    return Math.max(0, rawInput - cacheRead);
  }
  return rawInput;
}

function getDbSignature(dbPath: string): { size: number; mtimeMs: number } | null {
  if (!fs.existsSync(dbPath)) return null;
  try {
    const dbStat = fs.statSync(dbPath);
    let totalSize = dbStat.size;
    let maxMtimeMs = dbStat.mtimeMs;

    for (const suffix of ['-wal', '-shm']) {
      const sidePath = `${dbPath}${suffix}`;
      if (fs.existsSync(sidePath)) {
        try {
          const sideStat = fs.statSync(sidePath);
          totalSize += sideStat.size;
          if (sideStat.mtimeMs > maxMtimeMs) {
            maxMtimeMs = sideStat.mtimeMs;
          }
        } catch {
          // Ignore transient sidecar stat failure
        }
      }
    }

    return { size: totalSize, mtimeMs: maxMtimeMs };
  } catch {
    return null;
  }
}

function tableExists(db: SqliteDatabaseSync, tableName: string): boolean {
  const row = db
    .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName) as { ok: number } | undefined;
  return Boolean(row?.ok);
}

export interface CcSwitchCoverage {
  rawBySignature: Map<string, number[]>;
  rollupDatesByTool: Map<string, Set<string>>;
}

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCcSwitchCoverage(): CcSwitchCoverage {
  const rawBySignature = new Map<string, number[]>();
  const rollupDatesByTool = new Map<string, Set<string>>();
  if (!DatabaseSyncCtor) return { rawBySignature, rollupDatesByTool };

  const dbPath = getCcSwitchDbPath();
  if (!fs.existsSync(dbPath)) return { rawBySignature, rollupDatesByTool };

  let db: SqliteDatabaseSync | null = null;
  try {
    db = new DatabaseSyncCtor(dbPath, { readOnly: true });
    const rawLocalDates = new Set<string>();

    if (tableExists(db, 'proxy_request_logs')) {
      const rows = db
        .prepare(
          `SELECT app_type, input_tokens, output_tokens, cache_read_tokens, cache_creation_tokens, input_token_semantics, created_at
           FROM proxy_request_logs
           WHERE (COALESCE(input_tokens, 0) + COALESCE(output_tokens, 0) + COALESCE(cache_read_tokens, 0) + COALESCE(cache_creation_tokens, 0)) > 0`,
        )
        .all() as Array<{
        app_type: string;
        input_tokens: number;
        output_tokens: number;
        cache_read_tokens: number;
        cache_creation_tokens: number;
        input_token_semantics: number;
        created_at: number;
      }>;

      for (const r of rows) {
        if (!r.app_type) continue;
        const tool = normalizeCcSwitchTool(r.app_type);
        const cacheRead = toSafeInt(r.cache_read_tokens);
        const cacheWrite = toSafeInt(r.cache_creation_tokens);
        const output = toSafeInt(r.output_tokens);
        const input = resolveUncachedInput(
          toSafeInt(r.input_tokens),
          cacheRead,
          Number(r.input_token_semantics ?? 0),
          r.app_type,
        );
        const tsRaw = Number(r.created_at || 0);
        const tsSec = tsRaw > 1e12 ? Math.round(tsRaw / 1000) : Math.round(tsRaw);
        const sig = `${tool}|${input}|${output}|${cacheRead}|${cacheWrite}`;
        let list = rawBySignature.get(sig);
        if (!list) {
          list = [];
          rawBySignature.set(sig, list);
        }
        list.push(tsSec);
        if (tsSec > 0) {
          rawLocalDates.add(`${toLocalDateStr(new Date(tsSec * 1000))}|${tool}`);
        }
      }
    }

    if (tableExists(db, 'usage_daily_rollups')) {
      const rows = db
        .prepare('SELECT DISTINCT date, app_type FROM usage_daily_rollups')
        .all() as Array<{ date: string; app_type: string }>;
      for (const r of rows) {
        if (!r.date || !r.app_type) continue;
        const tool = normalizeCcSwitchTool(r.app_type);
        if (rawLocalDates.has(`${r.date}|${tool}`)) continue;
        let dates = rollupDatesByTool.get(tool);
        if (!dates) {
          dates = new Set<string>();
          rollupDatesByTool.set(tool, dates);
        }
        dates.add(r.date);
      }
    }
  } catch {
    // Ignore transient read errors
  } finally {
    db?.close();
  }

  return { rawBySignature, rollupDatesByTool };
}

export function isEventCoveredByCcSwitch(
  ev: IngestEventPayload,
  coverage: CcSwitchCoverage,
): boolean {
  const dt = new Date(ev.recordedAt);
  const ms = dt.getTime();
  if (Number.isNaN(ms)) return false;

  const localDate = toLocalDateStr(dt);
  if (coverage.rollupDatesByTool.get(ev.tool)?.has(localDate)) {
    return true;
  }

  const sig = `${ev.tool}|${ev.inputTokens}|${ev.outputTokens}|${ev.cacheReadTokens ?? 0}|${ev.cacheWriteTokens ?? 0}`;
  const candidates = coverage.rawBySignature.get(sig);
  if (!candidates || candidates.length === 0) return false;

  const evSec = Math.round(ms / 1000);
  for (const ccSec of candidates) {
    if (Math.abs(evSec - ccSec) <= 30) {
      return true;
    }
  }
  return false;
}

export function getCcSwitchCoveredTools(): Set<string> {
  const covered = new Set<string>();
  if (!DatabaseSyncCtor) return covered;
  const dbPath = getCcSwitchDbPath();
  if (!fs.existsSync(dbPath)) return covered;

  let db: SqliteDatabaseSync | null = null;
  try {
    db = new DatabaseSyncCtor(dbPath, { readOnly: true });
    if (tableExists(db, 'proxy_request_logs')) {
      const rows = db
        .prepare('SELECT DISTINCT app_type FROM proxy_request_logs')
        .all() as Array<{ app_type: string }>;
      for (const r of rows) {
        if (r.app_type) covered.add(normalizeCcSwitchTool(r.app_type));
      }
    }
    if (tableExists(db, 'usage_daily_rollups')) {
      const rows = db
        .prepare('SELECT DISTINCT app_type FROM usage_daily_rollups')
        .all() as Array<{ app_type: string }>;
      for (const r of rows) {
        if (r.app_type) covered.add(normalizeCcSwitchTool(r.app_type));
      }
    }
  } catch {
    // Ignore transient read errors
  } finally {
    db?.close();
  }

  return covered;
}

export const ccSwitchParser: LogParser = {
  id: 'cc-switch',
  displayName: 'CC-Switch SQLite',

  parse(prevFiles) {
    if (!DatabaseSyncCtor) {
      return { events: [], nextFiles: {}, scannedFiles: 0 };
    }
    const dbPath = getCcSwitchDbPath();
    const sig = getDbSignature(dbPath);
    if (!sig) {
      return { events: [], nextFiles: {}, scannedFiles: 0 };
    }

    const prev = prevFiles[dbPath];
    if (prev && prev.size === sig.size && prev.mtimeMs === sig.mtimeMs) {
      return {
        events: [],
        nextFiles: { [dbPath]: prev },
        scannedFiles: 0,
      };
    }

    const events: IngestEventPayload[] = [];
    let nextRowid = prev?.offset ?? 0;

    let db: SqliteDatabaseSync | null = null;
    try {
      db = new DatabaseSyncCtor(dbPath, { readOnly: true });

      const rawDates = new Set<string>();

      if (tableExists(db, 'proxy_request_logs')) {
        const maxRow = db
          .prepare('SELECT COALESCE(MAX(rowid), 0) AS max_rowid FROM proxy_request_logs')
          .get() as { max_rowid: number };
        const maxRowid = toSafeInt(maxRow?.max_rowid);
        if (maxRowid < nextRowid) {
          nextRowid = 0;
        }

        const logRows = db
          .prepare(
            `SELECT
               rowid,
               request_id,
               app_type,
               model,
               request_model,
               pricing_model,
               input_tokens,
               output_tokens,
               cache_read_tokens,
               cache_creation_tokens,
               input_token_semantics,
               session_id,
               created_at
             FROM proxy_request_logs
             WHERE rowid > ?
             ORDER BY rowid ASC`,
          )
          .all(nextRowid) as Array<{
          rowid: number;
          request_id: string;
          app_type: string;
          model: string | null;
          request_model: string | null;
          pricing_model: string | null;
          input_tokens: number;
          output_tokens: number;
          cache_read_tokens: number;
          cache_creation_tokens: number;
          input_token_semantics: number;
          session_id: string | null;
          created_at: number;
        }>;

        for (const row of logRows) {
          if (row.rowid > nextRowid) {
            nextRowid = row.rowid;
          }
          const cacheReadTokens = toSafeInt(row.cache_read_tokens);
          const cacheWriteTokens = toSafeInt(row.cache_creation_tokens);
          const outputTokens = toSafeInt(row.output_tokens);
          const inputTokens = resolveUncachedInput(
            toSafeInt(row.input_tokens),
            cacheReadTokens,
            Number(row.input_token_semantics ?? 0),
            row.app_type,
          );

          if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) {
            continue;
          }

          const tsRaw = Number(row.created_at || 0);
          const tsMs = tsRaw > 1e12 ? tsRaw : tsRaw * 1000;
          const recordedAt = new Date(tsMs || sig.mtimeMs).toISOString();
          const model =
            (row.model || row.request_model || row.pricing_model || 'unknown').trim() ||
            'unknown';

          events.push({
            eventId: makeEventId('cc-switch', row.request_id),
            tool: normalizeCcSwitchTool(row.app_type),
            model,
            inputTokens,
            outputTokens,
            cacheReadTokens,
            cacheWriteTokens,
            sessionId: row.session_id ?? null,
            project: 'cc-switch',
            recordedAt,
          });
        }

        const dateRows = db
          .prepare(
            "SELECT DISTINCT date(created_at, 'unixepoch', 'localtime') AS d, app_type FROM proxy_request_logs",
          )
          .all() as Array<{ d: string | null; app_type: string }>;
        for (const r of dateRows) {
          if (r.d && r.app_type) {
            rawDates.add(`${r.d}|${r.app_type.trim().toLowerCase()}`);
          }
        }
      }

      if (tableExists(db, 'usage_daily_rollups')) {
        const rollupRows = db
          .prepare(
            `SELECT
               date,
               app_type,
               provider_id,
               model,
               request_model,
               pricing_model,
               input_tokens,
               output_tokens,
               cache_read_tokens,
               cache_creation_tokens,
               input_token_semantics
             FROM usage_daily_rollups`,
          )
          .all() as Array<{
          date: string;
          app_type: string;
          provider_id: string;
          model: string;
          request_model: string;
          pricing_model: string;
          input_tokens: number;
          output_tokens: number;
          cache_read_tokens: number;
          cache_creation_tokens: number;
          input_token_semantics: number;
        }>;

        for (const r of rollupRows) {
          const key = `${r.date}|${r.app_type.trim().toLowerCase()}`;
          if (rawDates.has(key)) {
            continue;
          }

          const cacheReadTokens = toSafeInt(r.cache_read_tokens);
          const cacheWriteTokens = toSafeInt(r.cache_creation_tokens);
          const outputTokens = toSafeInt(r.output_tokens);
          const inputTokens = resolveUncachedInput(
            toSafeInt(r.input_tokens),
            cacheReadTokens,
            Number(r.input_token_semantics ?? 0),
            r.app_type,
          );

          if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) {
            continue;
          }

          const model =
            (r.model || r.request_model || r.pricing_model || 'unknown').trim() ||
            'unknown';

          events.push({
            eventId: makeEventId(
              'cc-switch-rollup',
              r.date,
              r.app_type,
              r.provider_id,
              r.model,
              r.request_model,
              r.pricing_model,
            ),
            tool: normalizeCcSwitchTool(r.app_type),
            model,
            inputTokens,
            outputTokens,
            cacheReadTokens,
            cacheWriteTokens,
            sessionId: null,
            project: 'cc-switch (历史汇总)',
            recordedAt: `${r.date}T12:00:00.000Z`,
          });
        }
      }
    } catch {
      // Do not advance cursor if read failed transiently
      return {
        events: [],
        nextFiles: prev ? { [dbPath]: prev } : {},
        scannedFiles: 0,
      };
    } finally {
      db?.close();
    }

    const nextState: FileCursorState = {
      size: sig.size,
      mtimeMs: sig.mtimeMs,
      offset: nextRowid,
    };

    return {
      events,
      nextFiles: { [dbPath]: nextState },
      scannedFiles: 1,
    };
  },
};
