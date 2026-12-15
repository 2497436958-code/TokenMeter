import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IngestEventPayload } from '@token-meter/shared';
import {
  makeEventId,
  readAppendedLines,
  safeIsoTimestamp,
  toSafeInt,
  walkFiles,
  type FileCursorState,
  type LogParser,
} from './types.js';

function getCodexRoots(): string[] {
  const home = os.homedir();
  const candidates = [
    process.env.CODEX_HOME ? path.join(process.env.CODEX_HOME, 'sessions') : '',
    path.join(home, '.codex', 'sessions'),
  ].filter(Boolean);
  return Array.from(new Set(candidates));
}

function resolveCodexOutputTokens(usage: Record<string, unknown>): number {
  const out = toSafeInt(usage.output_tokens);
  const reasoning = toSafeInt(usage.reasoning_output_tokens);
  const inp = toSafeInt(usage.input_tokens);
  const tot = toSafeInt(usage.total_tokens);

  if (tot > 0 && inp + out >= tot) {
    return out;
  }
  if (tot > 0 && inp + out + reasoning === tot) {
    return out + reasoning;
  }
  return out;
}

export const codexParser: LogParser = {
  id: 'codex',
  displayName: 'OpenAI Codex CLI',

  parse(prevFiles) {
    const files: string[] = [];
    for (const root of getCodexRoots()) {
      files.push(...walkFiles(root, (_, name) => name.endsWith('.jsonl')));
    }

    const events: IngestEventPayload[] = [];
    const nextFiles: Record<string, FileCursorState> = {};
    let scannedFiles = 0;

    for (const filePath of files) {
      let stat: fs.Stats;
      try {
        stat = fs.statSync(filePath);
      } catch {
        continue;
      }

      const prev = prevFiles[filePath];
      if (prev && prev.size === stat.size && prev.mtimeMs === stat.mtimeMs) {
        nextFiles[filePath] = prev;
        continue;
      }

      scannedFiles += 1;
      const chunk = readAppendedLines(filePath, prev?.offset ?? 0);
      let currentModel = chunk.resetDetected
        ? 'gpt-5-codex'
        : prev?.lastModel || 'gpt-5-codex';
      let currentProject: string | null = chunk.resetDetected
        ? null
        : (prev?.lastProject ?? null);
      let sessionId = chunk.resetDetected
        ? path.basename(filePath, '.jsonl')
        : prev?.lastSessionId || path.basename(filePath, '.jsonl');
      let lastCumulative = chunk.resetDetected
        ? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
        : prev?.lastCumulative
          ? { ...prev.lastCumulative }
          : { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

      for (const { line, byteOffset } of chunk.lines) {
        let entry: Record<string, any>;
        try {
          entry = JSON.parse(line);
        } catch {
          continue;
        }

        if (entry.type === 'session_meta' && entry.payload) {
          if (typeof entry.payload.id === 'string') sessionId = entry.payload.id;
          if (typeof entry.payload.cwd === 'string' && entry.payload.cwd) {
            currentProject = path.basename(entry.payload.cwd);
          }
          if (typeof entry.payload.model === 'string' && entry.payload.model) {
            currentModel = entry.payload.model;
          }
          continue;
        }

        if (entry.type === 'turn_context' && entry.payload) {
          if (typeof entry.payload.model === 'string' && entry.payload.model) {
            currentModel = entry.payload.model;
          }
          if (typeof entry.payload.cwd === 'string' && entry.payload.cwd) {
            currentProject = path.basename(entry.payload.cwd);
          }
          continue;
        }

        if (entry.type !== 'event_msg' || entry.payload?.type !== 'token_count') {
          continue;
        }

        const info = entry.payload.info;
        if (!info || typeof info !== 'object') continue;

        let rawInput = 0;
        let outputTokens = 0;
        let cacheReadTokens = 0;
        let cacheWriteTokens = 0;

        if (info.last_token_usage && typeof info.last_token_usage === 'object') {
          const last = info.last_token_usage;
          rawInput = toSafeInt(last.input_tokens);
          outputTokens = resolveCodexOutputTokens(last);
          cacheReadTokens = toSafeInt(last.cached_input_tokens);
          cacheWriteTokens = toSafeInt(last.cache_write_input_tokens);

          if (info.total_token_usage && typeof info.total_token_usage === 'object') {
            const tot = info.total_token_usage;
            lastCumulative = {
              input: toSafeInt(tot.input_tokens),
              output: resolveCodexOutputTokens(tot),
              cacheRead: toSafeInt(tot.cached_input_tokens),
              cacheWrite: toSafeInt(tot.cache_write_input_tokens),
            };
          }
        } else if (info.total_token_usage && typeof info.total_token_usage === 'object') {
          const tot = info.total_token_usage;
          const nextCumInput = toSafeInt(tot.input_tokens);
          const nextCumOutput = resolveCodexOutputTokens(tot);
          const nextCumCached = toSafeInt(tot.cached_input_tokens);
          const nextCumCacheWrite = toSafeInt(tot.cache_write_input_tokens);

          rawInput = Math.max(0, nextCumInput - lastCumulative.input);
          outputTokens = Math.max(0, nextCumOutput - lastCumulative.output);
          cacheReadTokens = Math.max(0, nextCumCached - lastCumulative.cacheRead);
          cacheWriteTokens = Math.max(0, nextCumCacheWrite - lastCumulative.cacheWrite);

          lastCumulative = {
            input: nextCumInput,
            output: nextCumOutput,
            cacheRead: nextCumCached,
            cacheWrite: nextCumCacheWrite,
          };
        } else {
          continue;
        }

        // Codex input_tokens includes cached_input_tokens; subtract so cache reads aren't double-counted
        const inputTokens = Math.max(0, rawInput - cacheReadTokens);
        if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) {
          continue;
        }

        events.push({
          eventId: makeEventId('codex', filePath, byteOffset),
          tool: 'codex',
          provider: 'openai',
          model: String(info.model || entry.payload.model || currentModel),
          inputTokens,
          outputTokens,
          cacheReadTokens,
          cacheWriteTokens,
          sessionId,
          project: currentProject,
          recordedAt: safeIsoTimestamp(entry.timestamp, chunk.mtimeMs),
        });
      }

      nextFiles[filePath] = {
        size: chunk.size,
        mtimeMs: chunk.mtimeMs,
        offset: chunk.newOffset,
        lastModel: currentModel,
        lastProject: currentProject,
        lastSessionId: sessionId,
        lastCumulative,
      };
    }

    return { events, nextFiles, scannedFiles };
  },
};
