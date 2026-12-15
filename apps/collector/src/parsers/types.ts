import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IngestEventPayload } from '@token-meter/shared';

export interface FileCursorState {
  size: number;
  mtimeMs: number;
  offset: number;
  lastModel?: string;
  lastProject?: string | null;
  lastSessionId?: string;
  lastCumulative?: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
  };
}

export interface ParseResult {
  events: IngestEventPayload[];
  nextState: FileCursorState;
}

export interface LogParser {
  readonly id: string;
  readonly displayName: string;
  parse(
    prevFiles: Record<string, FileCursorState>,
    options?: { customDirs?: string[] },
  ): {
    events: IngestEventPayload[];
    nextFiles: Record<string, FileCursorState>;
    scannedFiles: number;
  };
}

export function makeEventId(tool: string, ...parts: Array<string | number>): string {
  const hash = createHash('sha256')
    .update([tool, ...parts].join('|'), 'utf8')
    .digest('hex')
    .slice(0, 28);
  return `${tool}_${hash}`;
}

export function toSafeInt(val: unknown): number {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.round(n));
}

export function safeIsoTimestamp(val: unknown, fallbackMs: number): string {
  if (typeof val === 'string' || typeof val === 'number') {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date(fallbackMs).toISOString();
}

export function walkFiles(
  rootDir: string,
  matchFn: (filePath: string, name: string) => boolean,
): string[] {
  const results: string[] = [];
  if (!rootDir || !fs.existsSync(rootDir)) {
    return results;
  }

  const stack: string[] = [rootDir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile() && matchFn(fullPath, entry.name)) {
        results.push(fullPath);
      }
    }
  }

  return results;
}

export interface AppendedLine {
  line: string;
  byteOffset: number;
}

export function readAppendedLines(
  filePath: string,
  prevOffset: number,
): {
  lines: AppendedLine[];
  newOffset: number;
  size: number;
  mtimeMs: number;
  resetDetected: boolean;
} {
  const stat = fs.statSync(filePath);
  const resetDetected = stat.size < prevOffset;
  const startOffset = resetDetected ? 0 : prevOffset;

  if (stat.size <= startOffset) {
    return {
      lines: [],
      newOffset: startOffset,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      resetDetected,
    };
  }

  const bytesToRead = stat.size - startOffset;
  const buffer = Buffer.allocUnsafe(bytesToRead);
  const fd = fs.openSync(filePath, 'r');
  try {
    let totalRead = 0;
    while (totalRead < bytesToRead) {
      const read = fs.readSync(fd, buffer, totalRead, bytesToRead - totalRead, startOffset + totalRead);
      if (read <= 0) break;
      totalRead += read;
    }
  } finally {
    fs.closeSync(fd);
  }

  const lastNewline = buffer.lastIndexOf(0x0a);
  if (lastNewline === -1) {
    return {
      lines: [],
      newOffset: startOffset,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      resetDetected,
    };
  }

  const completeSlice = buffer.subarray(0, lastNewline + 1);
  const lines: AppendedLine[] = [];
  let cursor = 0;
  while (cursor < completeSlice.length) {
    const nl = completeSlice.indexOf(0x0a, cursor);
    if (nl === -1) break;
    const rawLine = completeSlice.subarray(cursor, nl).toString('utf8').replace(/\r$/, '');
    if (rawLine.trim()) {
      lines.push({
        line: rawLine,
        byteOffset: startOffset + cursor,
      });
    }
    cursor = nl + 1;
  }

  return {
    lines,
    newOffset: startOffset + lastNewline + 1,
    size: stat.size,
    mtimeMs: stat.mtimeMs,
    resetDetected,
  };
}
