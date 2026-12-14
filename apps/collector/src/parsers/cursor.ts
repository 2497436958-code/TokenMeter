import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IngestEventPayload } from '@token-meter/shared';
import { getCustomEventsDir } from '../config.js';
import {
  makeEventId,
  readAppendedLines,
  safeIsoTimestamp,
  toSafeInt,
  walkFiles,
  type FileCursorState,
  type LogParser,
} from './types.js';

function getVsCodeGlobalStorageDirs(): string[] {
  const home = os.homedir();
  const dirs: string[] = [];

  if (process.platform === 'win32' && process.env.APPDATA) {
    dirs.push(path.join(process.env.APPDATA, 'Code', 'User', 'globalStorage'));
    dirs.push(path.join(process.env.APPDATA, 'Cursor', 'User', 'globalStorage'));
  } else if (process.platform === 'darwin') {
    dirs.push(path.join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage'));
    dirs.push(path.join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage'));
  } else {
    dirs.push(path.join(home, '.config', 'Code', 'User', 'globalStorage'));
    dirs.push(path.join(home, '.config', 'Cursor', 'User', 'globalStorage'));
  }

  const extIds = ['saoudrizwan.claude-dev', 'rooveterinaryinc.roo-cline'];
  const taskRoots: string[] = [];
  for (const base of dirs) {
    for (const ext of extIds) {
      taskRoots.push(path.join(base, ext, 'tasks'));
    }
  }
  return Array.from(new Set(taskRoots));
}

export const cursorCustomParser: LogParser = {
  id: 'cursor',
  displayName: 'Cursor / Cline / 自定义 JSONL',

  parse(prevFiles, options) {
    const events: IngestEventPayload[] = [];
    const nextFiles: Record<string, FileCursorState> = {};
    let scannedFiles = 0;

    // 1. Cline / Roo Code task ui_messages.json inside VS Code & Cursor globalStorage
    for (const root of getVsCodeGlobalStorageDirs()) {
      const files = walkFiles(root, (_, name) => name === 'ui_messages.json');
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
        nextFiles[filePath] = {
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          offset: stat.size,
        };

        let messages: any[];
        try {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          messages = Array.isArray(parsed) ? parsed : [];
        } catch {
          continue;
        }

        const taskId = path.basename(path.dirname(filePath));
        const toolName = filePath.includes('roo-cline') ? 'roo-code' : 'cline';

        messages.forEach((msg, idx) => {
          if (!msg || msg.say !== 'api_req_started' || typeof msg.text !== 'string') return;
          let info: Record<string, any>;
          try {
            info = JSON.parse(msg.text);
          } catch {
            return;
          }

          const inputTokens = toSafeInt(info.tokensIn);
          const outputTokens = toSafeInt(info.tokensOut);
          const cacheReadTokens = toSafeInt(info.cacheReads);
          const cacheWriteTokens = toSafeInt(info.cacheWrites);
          if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) return;

          events.push({
            eventId: makeEventId(toolName, taskId, msg.ts ?? idx),
            tool: toolName,
            model: String(info.model || 'claude-sonnet-4-20250514'),
            inputTokens,
            outputTokens,
            cacheReadTokens,
            cacheWriteTokens,
            sessionId: taskId,
            project: null,
            recordedAt: safeIsoTimestamp(msg.ts, stat.mtimeMs),
          });
        });
      }
    }

    // 2. Drop-in custom/Cursor JSONL files in ~/.token-meter/events and configured customDirs
    const jsonlDirs = Array.from(
      new Set([getCustomEventsDir(), ...(options?.customDirs ?? [])].filter(Boolean)),
    );

    for (const dir of jsonlDirs) {
      const files = walkFiles(dir, (_, name) => name.endsWith('.jsonl'));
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
          let row: Record<string, any>;
          try {
            row = JSON.parse(line);
          } catch {
            continue;
          }

          const inputTokens = toSafeInt(row.inputTokens ?? row.input_tokens);
          const outputTokens = toSafeInt(row.outputTokens ?? row.output_tokens);
          const cacheReadTokens = toSafeInt(row.cacheReadTokens ?? row.cache_read_tokens);
          const cacheWriteTokens = toSafeInt(row.cacheWriteTokens ?? row.cache_write_tokens);
          if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) continue;

          const tool = String(row.tool || 'cursor').trim() || 'cursor';
          const eventId =
            typeof row.eventId === 'string' && row.eventId.trim()
              ? row.eventId.trim()
              : makeEventId(tool, filePath, byteOffset);

          events.push({
            eventId,
            tool,
            provider: typeof row.provider === 'string' ? row.provider : undefined,
            model: String(row.model || 'unknown'),
            inputTokens,
            outputTokens,
            cacheReadTokens,
            cacheWriteTokens,
            sessionId: typeof row.sessionId === 'string' ? row.sessionId : null,
            project: typeof row.project === 'string' ? row.project : null,
            recordedAt: safeIsoTimestamp(row.recordedAt ?? row.timestamp, chunk.mtimeMs),
          });
        }
      }
    }

    return { events, nextFiles, scannedFiles };
  },
};
