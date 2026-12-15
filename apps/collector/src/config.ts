import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IngestEventPayload } from '@token-meter/shared';
import type { FileCursorState } from './parsers/types.js';

export interface CollectorConfig {
  serverUrl: string;
  apiKey: string;
  intervalSeconds: number;
  enabledTools: string[];
  customDirs: string[];
}

export interface CollectorState {
  version: number;
  files: Record<string, FileCursorState>;
  lastSyncAt?: string;
}

const LEGACY_DEFAULT_TOOLS = [
  'cc-switch',
  'claude-code',
  'codex',
  'gemini-cli',
  'opencode',
  'cursor',
];

const DEFAULT_CONFIG: CollectorConfig = {
  serverUrl: 'http://127.0.0.1:3100',
  apiKey: '',
  intervalSeconds: 30,
  enabledTools: ['cc-switch', 'antigravity', 'claude-code', 'codex', 'gemini-cli', 'opencode', 'cursor'],
  customDirs: [],
};

export function getCollectorHome(): string {
  return process.env.TOKEN_METER_HOME?.trim() || path.join(os.homedir(), '.token-meter');
}

export function getConfigPath(): string {
  return path.join(getCollectorHome(), 'config.json');
}

export function getStatePath(): string {
  return path.join(getCollectorHome(), 'state.json');
}

export function getQueuePath(): string {
  return path.join(getCollectorHome(), 'queue.json');
}

export function getCustomEventsDir(): string {
  return path.join(getCollectorHome(), 'events');
}

function ensureHomeDir(): void {
  fs.mkdirSync(getCollectorHome(), { recursive: true });
}

export function loadConfig(): CollectorConfig {
  const cfgPath = getConfigPath();
  if (!fs.existsSync(cfgPath)) {
    return { ...DEFAULT_CONFIG };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<CollectorConfig>;
    const enabledTools =
      Array.isArray(raw.enabledTools) && raw.enabledTools.length > 0
        ? [...raw.enabledTools]
        : [...DEFAULT_CONFIG.enabledTools];
    if (
      Array.isArray(raw.enabledTools) &&
      raw.enabledTools.length === LEGACY_DEFAULT_TOOLS.length &&
      LEGACY_DEFAULT_TOOLS.every((t) => raw.enabledTools!.includes(t)) &&
      !enabledTools.includes('antigravity')
    ) {
      enabledTools.push('antigravity');
    }

    return {
      serverUrl: (raw.serverUrl || DEFAULT_CONFIG.serverUrl).replace(/\/+$/, ''),
      apiKey: raw.apiKey || '',
      intervalSeconds: Math.max(5, Number(raw.intervalSeconds || DEFAULT_CONFIG.intervalSeconds)),
      enabledTools,
      customDirs: Array.isArray(raw.customDirs) ? raw.customDirs : [],
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(config: CollectorConfig): void {
  ensureHomeDir();
  const normalized: CollectorConfig = {
    ...config,
    serverUrl: config.serverUrl.replace(/\/+$/, ''),
    intervalSeconds: Math.max(5, Math.round(config.intervalSeconds || 30)),
  };
  fs.writeFileSync(getConfigPath(), `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
}

export function loadState(): CollectorState {
  const statePath = getStatePath();
  if (!fs.existsSync(statePath)) {
    return { version: 1, files: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Partial<CollectorState>;
    return {
      version: 1,
      files: parsed.files && typeof parsed.files === 'object' ? parsed.files : {},
      lastSyncAt: parsed.lastSyncAt,
    };
  } catch {
    return { version: 1, files: {} };
  }
}

export function saveState(state: CollectorState): void {
  ensureHomeDir();
  fs.writeFileSync(getStatePath(), `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

const MAX_QUEUE_SIZE = 10_000;

export function loadQueue(): IngestEventPayload[] {
  const queuePath = getQueuePath();
  if (!fs.existsSync(queuePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
    return Array.isArray(parsed) ? (parsed as IngestEventPayload[]) : [];
  } catch {
    return [];
  }
}

export function saveQueue(events: IngestEventPayload[]): void {
  ensureHomeDir();
  const trimmed =
    events.length > MAX_QUEUE_SIZE ? events.slice(events.length - MAX_QUEUE_SIZE) : events;
  fs.writeFileSync(getQueuePath(), `${JSON.stringify(trimmed)}\n`, 'utf8');
}
