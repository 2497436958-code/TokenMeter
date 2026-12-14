import type { IngestEventPayload } from '@token-meter/shared';
import type { CollectorState } from '../config.js';
import { ccSwitchParser, getCcSwitchCoveredTools } from './cc-switch.js';
import { claudeParser } from './claude.js';
import { codexParser } from './codex.js';
import { cursorCustomParser } from './cursor.js';
import { geminiParser } from './gemini.js';
import { opencodeParser } from './opencode.js';
import type { FileCursorState, LogParser } from './types.js';

export const ALL_PARSERS: LogParser[] = [
  ccSwitchParser,
  claudeParser,
  codexParser,
  geminiParser,
  opencodeParser,
  cursorCustomParser,
];

export interface ScanSummary {
  events: IngestEventPayload[];
  nextFiles: Record<string, FileCursorState>;
  byTool: Array<{
    tool: string;
    displayName: string;
    scannedFiles: number;
    eventCount: number;
    totalTokens: number;
  }>;
}

export function scanAllTools(
  state: CollectorState,
  options?: { enabledTools?: string[]; customDirs?: string[] },
): ScanSummary {
  const enabledSet =
    options?.enabledTools && options.enabledTools.length > 0
      ? new Set(options.enabledTools)
      : null;

  const ccSwitchEnabled = !enabledSet || enabledSet.has(ccSwitchParser.id);
  const coveredByCcSwitch = ccSwitchEnabled ? getCcSwitchCoveredTools() : new Set<string>();

  const events: IngestEventPayload[] = [];
  const nextFiles: Record<string, FileCursorState> = {};
  const byTool: ScanSummary['byTool'] = [];

  for (const parser of ALL_PARSERS) {
    if (enabledSet && !enabledSet.has(parser.id)) {
      continue;
    }
    if (parser.id !== ccSwitchParser.id && coveredByCcSwitch.has(parser.id)) {
      continue;
    }
    const res = parser.parse(state.files, { customDirs: options?.customDirs });
    Object.assign(nextFiles, res.nextFiles);
    events.push(...res.events);

    const totalTokens = res.events.reduce(
      (sum, ev) =>
        sum +
        ev.inputTokens +
        ev.outputTokens +
        (ev.cacheReadTokens ?? 0) +
        (ev.cacheWriteTokens ?? 0),
      0,
    );

    byTool.push({
      tool: parser.id,
      displayName: parser.displayName,
      scannedFiles: res.scannedFiles,
      eventCount: res.events.length,
      totalTokens,
    });
  }

  return { events, nextFiles, byTool };
}
