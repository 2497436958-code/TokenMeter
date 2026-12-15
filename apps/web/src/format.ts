import type { Locale } from './i18n.js';

export function formatTokens(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

export function formatExact(n: number, locale: Locale = 'zh'): string {
  return Math.round(n || 0).toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US');
}

export function formatPercent(n: number): string {
  if (!Number.isFinite(n)) return '0%';
  return `${n.toFixed(1)}%`;
}

export function formatUsd(cost: number): string {
  if (!Number.isFinite(cost) || cost <= 0) return '$0.00';
  if (cost >= 1000) return `$${cost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (cost >= 0.01) return `$${cost.toFixed(2)}`;
  if (cost >= 0.0001) return `$${cost.toFixed(4)}`;
  return '<$0.0001';
}

export function formatExactUsd(cost: number): string {
  if (!Number.isFinite(cost) || cost <= 0) return '$0.0000';
  return `$${cost.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
}

export function formatRelativeTime(
  iso: string | null,
  locale: Locale = 'zh',
): {
  text: string;
  online: boolean;
} {
  if (!iso) {
    return { text: locale === 'zh' ? '从未同步' : 'Never synced', online: false };
  }
  const diffMs = Date.now() - new Date(iso).getTime();
  if (diffMs < 0) {
    return { text: locale === 'zh' ? '刚刚' : 'Just now', online: true };
  }
  const minutes = Math.floor(diffMs / 60_000);
  const online = minutes <= 10;
  if (minutes < 1) return { text: locale === 'zh' ? '刚刚' : 'Just now', online: true };
  if (minutes < 60) {
    return {
      text: locale === 'zh' ? `${minutes} 分钟前` : `${minutes}m ago`,
      online,
    };
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return {
      text: locale === 'zh' ? `${hours} 小时前` : `${hours}h ago`,
      online: false,
    };
  }
  const days = Math.floor(hours / 24);
  return {
    text: locale === 'zh' ? `${days} 天前` : `${days}d ago`,
    online: false,
  };
}

export function formatDateTime(iso: string, locale: Locale = 'zh'): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

const TOOL_LABELS: Record<string, string> = {
  'claude-code': 'Claude Code',
  'claude-desktop': 'Claude Desktop',
  codex: 'Codex CLI',
  'gemini-cli': 'Gemini CLI',
  antigravity: 'Antigravity',
  cursor: 'Cursor',
  opencode: 'OpenCode',
  cline: 'Cline',
  'roo-code': 'Roo Code',
  dsh: 'DSH',
  grokbuild: 'GrokBuild',
  'cc-switch': 'CC-Switch',
};

export function toolDisplayName(tool: string, locale: Locale = 'zh'): string {
  if (tool === 'custom') {
    return locale === 'zh' ? '自定义 / 手动' : 'Custom / Manual';
  }
  return TOOL_LABELS[tool] || tool;
}

const OS_LABELS: Record<string, string> = {
  darwin: 'macOS',
  win32: 'Windows',
  linux: 'Linux',
};

export function osDisplayName(os: string | null, locale: Locale = 'zh'): string {
  if (!os) return locale === 'zh' ? '未知系统' : 'Unknown OS';
  return OS_LABELS[os.toLowerCase()] || os;
}

const EFFORT_ZH: Record<string, string> = {
  default: '标准 / 默认',
  'tiered-xhigh': '分层极高',
  'tiered-high': '分层高',
  'tiered-medium': '分层中',
  'tiered-low': '分层低',
  xhigh: '极高',
  high: '高',
  medium: '中',
  low: '低',
  minimal: '极低',
  none: '无思考',
  thinking: '深度思考',
  max: '最大',
};

const EFFORT_EN: Record<string, string> = {
  default: 'Default',
  'tiered-xhigh': 'Tiered XHigh',
  'tiered-high': 'Tiered High',
  'tiered-medium': 'Tiered Medium',
  'tiered-low': 'Tiered Low',
  xhigh: 'XHigh',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  minimal: 'Minimal',
  none: 'None',
  thinking: 'Thinking',
  max: 'Max',
};

export function formatEffortLabel(
  effort: string | null | undefined,
  fallbackLabel: string | undefined,
  locale: Locale = 'zh',
): string {
  const key = (effort || 'default').trim().toLowerCase();
  const map = locale === 'zh' ? EFFORT_ZH : EFFORT_EN;
  return map[key] || fallbackLabel || key;
}

const DEVICE_PALETTE = [
  '#0891b2',
  '#10b981',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#38bdf8',
  '#ef4444',
  '#84cc16',
];

export function deviceColor(index: number): string {
  return DEVICE_PALETTE[index % DEVICE_PALETTE.length];
}
