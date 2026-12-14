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

function getClaudeRoots(): string[] {
  const home = os.homedir();
  const candidates = [
    process.env.CLAUDE_CONFIG_DIR ? path.join(process.env.CLAUDE_CONFIG_DIR, 'projects') : '',
    path.join(home, '.claude', 'projects'),
    path.join(home, '.config', 'claude', 'projects'),
  ].filter(Boolean);
  return Array.from(new Set(candidates));
}

function projectFromPath(filePath: string, cwd?: unknown): string | null {
  if (typeof cwd === 'string' && cwd.trim()) {
    return path.basename(cwd.trim()) || cwd.trim();
  }
  const parent = path.basename(path.dirname(filePath));
  if (!parent) return null;
  const cleaned = parent.replace(/^-+/, '').split('-').pop();
  return cleaned || parent;
}

export const claudeParser: LogParser = {
  id: 'claude-code',
  displayName: 'Claude Code',

  parse(prevFiles) {
    const files: string[] = [];
    for (const root of getClaudeRoots()) {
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
      nextFiles[filePath] = {
        size: chunk.size,
        mtimeMs: chunk.mtimeMs,
        offset: chunk.newOffset,
      };

      for (const { line, byteOffset } of chunk.lines) {
        let entry: Record<string, any>;
        try {
          entry = JSON.parse(line);
        } catch {
          continue;
        }

        const msg = entry.message && typeof entry.message === 'object' ? entry.message : null;
        const usage = msg?.usage ?? entry.usage;
        if (!usage || typeof usage !== 'object') continue;

        const model = String(msg?.model ?? entry.model ?? '').trim();
        if (!model || model === '<synthetic>') continue;

        const inputTokens = toSafeInt(usage.input_tokens);
        const outputTokens = toSafeInt(usage.output_tokens);
        const cacheReadTokens = toSafeInt(usage.cache_read_input_tokens);
        const cacheWriteTokens = toSafeInt(usage.cache_creation_input_tokens);

        if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) {
          continue;
        }

        const uniqueKey =
          entry.requestId || msg?.id || entry.uuid || `${filePath}:${byteOffset}`;
        const sessionId =
          typeof entry.sessionId === 'string' ? entry.sessionId : path.basename(filePath, '.jsonl');

        events.push({
          eventId: makeEventId('claude-code', String(uniqueKey)),
          tool: 'claude-code',
          provider: 'anthropic',
          model,
          inputTokens,
          outputTokens,
          cacheReadTokens,
          cacheWriteTokens,
          sessionId,
          project: projectFromPath(filePath, entry.cwd),
          recordedAt: safeIsoTimestamp(entry.timestamp, chunk.mtimeMs),
        });
      }
    }

    return { events, nextFiles, scannedFiles };
  },
};
