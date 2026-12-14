export * from './models.js';

export type KnownTool =
  | 'claude-code'
  | 'codex'
  | 'gemini-cli'
  | 'cursor'
  | 'opencode'
  | 'cline'
  | 'custom';

export type TimeRangeKey = 'today' | '7d' | '30d' | 'all' | 'custom';

export interface TokenBreakdown {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  eventCount: number;
  estimatedCostUsd: number;
}

export interface IngestEventPayload {
  /** Deterministic unique ID for idempotent upsert across re-syncs */
  eventId: string;
  tool: string;
  provider?: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  sessionId?: string | null;
  project?: string | null;
  /** ISO-8601 UTC timestamp */
  recordedAt: string;
}

export interface IngestRequest {
  hostname?: string;
  os?: string;
  events: IngestEventPayload[];
}

export interface IngestResponse {
  deviceId: string;
  deviceName: string;
  received: number;
  inserted: number;
  updated: number;
  serverTime: string;
}

export interface DeviceRecord {
  id: string;
  name: string;
  hostname: string | null;
  os: string | null;
  apiKeyPrefix: string;
  createdAt: string;
  lastSeenAt: string | null;
  lastSyncCount: number;
}

export interface DeviceWithStats extends DeviceRecord {
  stats: TokenBreakdown;
  sharePercent: number;
  topModels: string[];
  tools: string[];
}

export interface CreateDeviceResponse {
  device: DeviceRecord;
  /** Shown only once on creation or key rotation */
  apiKey: string;
}

export interface OverviewResponse {
  range: TimeRangeKey;
  from: string | null;
  to: string;
  totals: TokenBreakdown;
  cacheHitRate: number;
  deviceCount: number;
  activeDeviceCount: number;
  modelCount: number;
  toolCount: number;
}

export interface TimeSeriesBucket {
  bucket: string;
  label: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  eventCount: number;
  estimatedCostUsd: number;
  byDevice: Record<string, number>;
}

export interface TimeSeriesResponse {
  granularity: 'hour' | 'day';
  buckets: TimeSeriesBucket[];
  devices: Array<{ id: string; name: string }>;
}

export interface ModelEffortBreakdown extends TokenBreakdown {
  effort: string;
  label: string;
  sharePercent: number;
  rawModels: string[];
}

export interface BreakdownRow extends TokenBreakdown {
  key: string;
  label: string;
  provider?: string;
  sharePercent: number;
  cacheHitRate: number;
  deviceCount: number;
  efforts?: ModelEffortBreakdown[];
  rawModels?: string[];
}

export interface UsageEventRow {
  eventId: string;
  deviceId: string;
  deviceName: string;
  tool: string;
  provider: string;
  model: string;
  modelDisplayName?: string;
  thinkingEffort?: string | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  sessionId: string | null;
  project: string | null;
  recordedAt: string;
  ingestedAt: string;
}

export interface PaginatedEventsResponse {
  items: UsageEventRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LanInterfaceInfo {
  url: string;
  name: string;
  ip: string;
  kind: 'lan' | 'vpn' | 'virtual';
  recommended?: boolean;
}

export interface DesktopStatus {
  isDesktop: boolean;
  port: number;
  lanUrls: string[];
  lanInterfaces?: LanInterfaceInfo[];
  dbPath?: string;
  localDeviceId?: string | null;
  localDeviceName?: string | null;
  lastAutoSyncAt?: string | null;
  autoSyncIntervalSeconds?: number;
}

export interface DesktopSyncResult {
  scannedFiles: number;
  eventCount: number;
  inserted: number;
  updated: number;
  syncedAt: string;
}

export interface PairingSessionStatus {
  code: string;
  expiresAt: string;
  deviceId: string | null;
  deviceName: string | null;
  status: 'pending' | 'claimed';
  claimedDevice?: {
    id: string;
    name: string;
    os: string | null;
    hostname: string | null;
  };
}

export interface HeatmapDay {
  date: string;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  eventCount: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface HeatmapResponse {
  from: string;
  to: string;
  days: HeatmapDay[];
  totalTokens: number;
  activeDays: number;
  maxDayTokens: number;
  currentStreak: number;
  longestStreak: number;
}
