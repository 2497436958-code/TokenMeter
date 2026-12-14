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

export const geminiParser: LogParser = {
  id: 'gemini-cli',
  displayName: 'Gemini CLI',

  parse(prevFiles) {
    const geminiRoot = path.join(os.homedir(), '.gemini');
    const chatFiles = walkFiles(
      path.join(geminiRoot, 'tmp'),
      (filePath, name) =>
        name.endsWith('.json') &&
        (filePath.includes(`${path.sep}chats${path.sep}`) || name.startsWith('session-')),
    );
    const jsonlFiles = walkFiles(path.join(geminiRoot, 'logs'), (_, name) =>
      name.endsWith('.jsonl'),
    );

    const events: IngestEventPayload[] = [];
    const nextFiles: Record<string, FileCursorState> = {};
    let scannedFiles = 0;

    for (const filePath of chatFiles) {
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

      let doc: Record<string, any>;
      try {
        doc = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch {
        continue;
      }

      const messages: any[] = Array.isArray(doc.messages) ? doc.messages : [];
      const sessionId = String(doc.sessionId || path.basename(filePath, '.json'));
      const projectHash = typeof doc.projectHash === 'string' ? doc.projectHash.slice(0, 8) : null;

      messages.forEach((msg, index) => {
        if (!msg || typeof msg !== 'object') return;
        const tokens = msg.tokens;
        if (!tokens || typeof tokens !== 'object') return;

        const rawInput = toSafeInt(tokens.input);
        const cacheReadTokens = toSafeInt(tokens.cached);
        const outputTokens = toSafeInt(tokens.output) + toSafeInt(tokens.thoughts);
        const inputTokens = Math.max(0, rawInput - cacheReadTokens);

        if (inputTokens + outputTokens + cacheReadTokens <= 0) return;

        const msgKey = msg.id || index;
        events.push({
          eventId: makeEventId('gemini-cli', sessionId, String(msgKey)),
          tool: 'gemini-cli',
          provider: 'google',
          model: String(msg.model || doc.model || 'gemini-2.5-pro'),
          inputTokens,
          outputTokens,
          cacheReadTokens,
          cacheWriteTokens: 0,
          sessionId,
          project: projectHash ? `gemini-${projectHash}` : null,
          recordedAt: safeIsoTimestamp(msg.timestamp || doc.lastUpdated, stat.mtimeMs),
        });
      });
    }

    for (const filePath of jsonlFiles) {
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
        const usage = entry.tokens || entry.usageMetadata || entry.usage;
        if (!usage || typeof usage !== 'object') continue;

        const rawInput = toSafeInt(usage.input ?? usage.promptTokenCount ?? usage.input_tokens);
        const cacheReadTokens = toSafeInt(
          usage.cached ?? usage.cachedContentTokenCount ?? usage.cache_read_tokens,
        );
        const outputTokens =
          toSafeInt(usage.output ?? usage.candidatesTokenCount ?? usage.output_tokens) +
          toSafeInt(usage.thoughts ?? usage.thoughtsTokenCount);
        const inputTokens = Math.max(0, rawInput - cacheReadTokens);
        if (inputTokens + outputTokens + cacheReadTokens <= 0) continue;

        events.push({
          eventId: makeEventId('gemini-cli', filePath, byteOffset),
          tool: 'gemini-cli',
          provider: 'google',
          model: String(entry.model || 'gemini-2.5-pro'),
          inputTokens,
          outputTokens,
          cacheReadTokens,
          cacheWriteTokens: 0,
          sessionId: entry.sessionId ?? null,
          project: entry.project ?? null,
          recordedAt: safeIsoTimestamp(entry.timestamp, chunk.mtimeMs),
        });
      }
    }

    return { events, nextFiles, scannedFiles };
  },
};
