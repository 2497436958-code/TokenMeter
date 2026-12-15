import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IngestEventPayload } from '@token-meter/shared';
import {
  makeEventId,
  readAppendedLines,
  safeIsoTimestamp,
  toSafeInt,
  type FileCursorState,
  type LogParser,
} from './types.js';

function getAntigravityBrainRoots(): string[] {
  const candidates = [
    process.env.ANTIGRAVITY_BRAIN_DIR?.trim() || '',
    path.join(os.homedir(), '.gemini', 'antigravity', 'brain'),
  ].filter(Boolean);
  return Array.from(new Set(candidates));
}

function findTranscriptFiles(): Array<{ conversationId: string; filePath: string }> {
  const found: Array<{ conversationId: string; filePath: string }> = [];
  for (const root of getAntigravityBrainRoots()) {
    if (!fs.existsSync(root)) continue;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const transcriptPath = path.join(root, entry.name, '.system_generated', 'logs', 'transcript.jsonl');
      if (fs.existsSync(transcriptPath)) {
        found.push({ conversationId: entry.name, filePath: transcriptPath });
      }
    }
  }
  return found;
}

export const antigravityParser: LogParser = {
  id: 'antigravity',
  displayName: 'Antigravity',

  parse(prevFiles) {
    const targets = findTranscriptFiles();
    const events: IngestEventPayload[] = [];
    const nextFiles: Record<string, FileCursorState> = {};
    let scannedFiles = 0;

    for (const { conversationId, filePath } of targets) {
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
        let entry: Record<string, unknown>;
        try {
          entry = JSON.parse(line) as Record<string, unknown>;
        } catch {
          continue;
        }

        const inputTokens = toSafeInt(entry.input_tokens);
        const outputTokens = toSafeInt(entry.output_tokens);
        const cacheReadTokens = toSafeInt(entry.cache_read_tokens);
        const cacheWriteTokens = toSafeInt(
          entry.cache_creation_tokens ?? entry.cache_write_tokens,
        );

        if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) {
          continue;
        }

        const model = String(entry.model || 'unknown').trim() || 'unknown';
        const hasStepIndex = entry.step_index !== undefined && entry.step_index !== null;
        // Match CC-Switch's request_id format ("agy:<conversationId>:<step_index>") so existing rows deduplicate by primary key
        const eventId = hasStepIndex
          ? makeEventId('cc-switch', `agy:${conversationId}:${String(entry.step_index)}`)
          : makeEventId('antigravity', conversationId, byteOffset);

        events.push({
          eventId,
          tool: 'antigravity',
          model,
          inputTokens,
          outputTokens,
          cacheReadTokens,
          cacheWriteTokens,
          sessionId: conversationId,
          project: 'antigravity',
          recordedAt: safeIsoTimestamp(entry.created_at, chunk.mtimeMs),
        });
      }
    }

    return { events, nextFiles, scannedFiles };
  },
};
