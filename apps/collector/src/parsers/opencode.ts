import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IngestEventPayload } from '@token-meter/shared';
import {
  makeEventId,
  safeIsoTimestamp,
  toSafeInt,
  walkFiles,
  type FileCursorState,
  type LogParser,
} from './types.js';

function getOpencodeRoots(): string[] {
  const home = os.homedir();
  const candidates = [
    path.join(home, '.local', 'share', 'opencode', 'storage', 'message'),
    process.env.XDG_DATA_HOME
      ? path.join(process.env.XDG_DATA_HOME, 'opencode', 'storage', 'message')
      : '',
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'opencode', 'storage', 'message')
      : '',
  ].filter(Boolean);
  return Array.from(new Set(candidates));
}

export const opencodeParser: LogParser = {
  id: 'opencode',
  displayName: 'OpenCode',

  parse(prevFiles) {
    const files: string[] = [];
    for (const root of getOpencodeRoots()) {
      files.push(...walkFiles(root, (_, name) => name.endsWith('.json')));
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
      nextFiles[filePath] = {
        size: stat.size,
        mtimeMs: stat.mtimeMs,
        offset: stat.size,
      };

      let msg: Record<string, any>;
      try {
        msg = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch {
        continue;
      }

      if (msg.role !== 'assistant' || !msg.tokens || typeof msg.tokens !== 'object') {
        continue;
      }

      const tokens = msg.tokens;
      const inputTokens = toSafeInt(tokens.input);
      const outputTokens = toSafeInt(tokens.output) + toSafeInt(tokens.reasoning);
      const cacheReadTokens = toSafeInt(tokens.cache?.read);
      const cacheWriteTokens = toSafeInt(tokens.cache?.write);

      if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens <= 0) {
        continue;
      }

      const id = String(msg.id || path.basename(filePath, '.json'));
      const model = String(msg.modelID || msg.model?.modelID || 'unknown');
      const provider =
        typeof msg.providerID === 'string'
          ? msg.providerID
          : typeof msg.model?.providerID === 'string'
            ? msg.model.providerID
            : undefined;
      const project =
        typeof msg.path?.cwd === 'string' && msg.path.cwd
          ? path.basename(msg.path.cwd)
          : null;
      const recordedAt = safeIsoTimestamp(
        msg.time?.completed || msg.time?.created,
        stat.mtimeMs,
      );

      events.push({
        eventId: makeEventId('opencode', id),
        tool: 'opencode',
        provider,
        model,
        inputTokens,
        outputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        sessionId: typeof msg.sessionID === 'string' ? msg.sessionID : null,
        project,
        recordedAt,
      });
    }

    return { events, nextFiles, scannedFiles };
  },
};
