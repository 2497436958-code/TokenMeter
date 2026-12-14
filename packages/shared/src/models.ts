export interface ModelPricing {
  /** USD per 1M tokens */
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface ModelIdentity {
  canonicalId: string;
  displayName: string;
  provider: string;
  effort: string | null;
  effortLabel: string | null;
  pricing: ModelPricing | null;
}

interface CatalogEntry {
  displayName: string;
  provider: string;
  pricing: ModelPricing;
}

const EFFORT_LABELS: Record<string, string> = {
  'tiered-xhigh': '分层极高 (Tiered XHigh)',
  'tiered-high': '分层高 (Tiered High)',
  'tiered-medium': '分层中 (Tiered Medium)',
  'tiered-low': '分层低 (Tiered Low)',
  xhigh: '极高 (XHigh)',
  high: '高 (High)',
  medium: '中 (Medium)',
  low: '低 (Low)',
  minimal: '极低 (Minimal)',
  none: '无思考 (None)',
  thinking: '深度思考 (Thinking)',
  max: '最大 (Max)',
};

const MODEL_ALIASES: Record<string, string> = {
  'gpt-5.6': 'gpt-5.6-sol',
  'deepseek-flash': 'deepseek-v4.1-flash',
  'deepseek-r1': 'deepseek-reasoner',
};

const MODEL_CATALOG: Record<string, CatalogEntry> = {
  // Anthropic Claude
  'claude-opus-5-5': {
    displayName: 'Claude Opus 5.5',
    provider: 'anthropic',
    pricing: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  },
  'claude-opus-5': {
    displayName: 'Claude Opus 5',
    provider: 'anthropic',
    pricing: { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  },
  'claude-sonnet-5-5': {
    displayName: 'Claude Sonnet 5.5',
    provider: 'anthropic',
    pricing: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  },
  'claude-sonnet-5': {
    displayName: 'Claude Sonnet 5',
    provider: 'anthropic',
    pricing: { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  },
  'claude-haiku-5-5': {
    displayName: 'Claude Haiku 5.5',
    provider: 'anthropic',
    pricing: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  },
  'claude-opus-4-6': {
    displayName: 'Claude Opus 4.6',
    provider: 'anthropic',
    pricing: { input: 15, output: 75, cacheRead: 1.5, cacheWrite: 18.75 },
  },
  'claude-opus-4-5': {
    displayName: 'Claude Opus 4.5',
    provider: 'anthropic',
    pricing: { input: 15, output: 75, cacheRead: 1.5, cacheWrite: 18.75 },
  },
  'claude-opus-4': {
    displayName: 'Claude Opus 4',
    provider: 'anthropic',
    pricing: { input: 15, output: 75, cacheRead: 1.5, cacheWrite: 18.75 },
  },
  'claude-sonnet-4-6': {
    displayName: 'Claude Sonnet 4.6',
    provider: 'anthropic',
    pricing: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  },
  'claude-sonnet-4-5': {
    displayName: 'Claude Sonnet 4.5',
    provider: 'anthropic',
    pricing: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  },
  'claude-sonnet-4': {
    displayName: 'Claude Sonnet 4',
    provider: 'anthropic',
    pricing: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  },
  'claude-haiku-4-5': {
    displayName: 'Claude Haiku 4.5',
    provider: 'anthropic',
    pricing: { input: 0.8, output: 4, cacheRead: 0.08, cacheWrite: 1 },
  },
  'claude-3-5-sonnet': {
    displayName: 'Claude 3.5 Sonnet',
    provider: 'anthropic',
    pricing: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  },
  'claude-3-5-haiku': {
    displayName: 'Claude 3.5 Haiku',
    provider: 'anthropic',
    pricing: { input: 0.8, output: 4, cacheRead: 0.08, cacheWrite: 1 },
  },

  // OpenAI GPT & Codex
  'gpt-6.3-astra': {
    displayName: 'GPT-6.3 Astra',
    provider: 'openai',
    pricing: { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 },
  },
  'gpt-6.2-astra': {
    displayName: 'GPT-6.2 Astra',
    provider: 'openai',
    pricing: { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 },
  },
  'gpt-6.2-sol': {
    displayName: 'GPT-6.2 Sol',
    provider: 'openai',
    pricing: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  },
  'gpt-6.1-sol': {
    displayName: 'GPT-6.1 Sol',
    provider: 'openai',
    pricing: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  },
  'gpt-6.1-terra': {
    displayName: 'GPT-6.1 Terra',
    provider: 'openai',
    pricing: { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25 },
  },
  'gpt-6-astra': {
    displayName: 'GPT-6 Astra',
    provider: 'openai',
    pricing: { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 },
  },
  'gpt-6-sol': {
    displayName: 'GPT-6 Sol',
    provider: 'openai',
    pricing: { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  },
  'gpt-6-luna': {
    displayName: 'GPT-6 Luna',
    provider: 'openai',
    pricing: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  },
  'gpt-5.6-cyber': {
    displayName: 'GPT-5.6 Cyber',
    provider: 'openai',
    pricing: { input: 12.5, output: 75, cacheRead: 1.25, cacheWrite: 15.625 },
  },
  'gpt-5.6-sol': {
    displayName: 'GPT-5.6 Sol',
    provider: 'openai',
    pricing: { input: 5, output: 30, cacheRead: 0.5, cacheWrite: 6.25 },
  },
  'gpt-5.6-terra': {
    displayName: 'GPT-5.6 Terra',
    provider: 'openai',
    pricing: { input: 2, output: 12, cacheRead: 0.2, cacheWrite: 2.5 },
  },
  'gpt-5.6-luna': {
    displayName: 'GPT-5.6 Luna',
    provider: 'openai',
    pricing: { input: 0.2, output: 1.2, cacheRead: 0.02, cacheWrite: 0.25 },
  },
  'gpt-5.5-pro': {
    displayName: 'GPT-5.5 Pro',
    provider: 'openai',
    pricing: { input: 30, output: 180, cacheRead: 0, cacheWrite: 0 },
  },
  'gpt-5.5': {
    displayName: 'GPT-5.5',
    provider: 'openai',
    pricing: { input: 5, output: 30, cacheRead: 0.5, cacheWrite: 0 },
  },
  'gpt-5.3-codex': {
    displayName: 'GPT-5.3 Codex',
    provider: 'openai',
    pricing: { input: 1.75, output: 14, cacheRead: 0.175, cacheWrite: 0 },
  },
  'gpt-5.2-codex': {
    displayName: 'GPT-5.2 Codex',
    provider: 'openai',
    pricing: { input: 1.75, output: 14, cacheRead: 0.175, cacheWrite: 0 },
  },
  'gpt-5.1-codex': {
    displayName: 'GPT-5.1 Codex',
    provider: 'openai',
    pricing: { input: 1.25, output: 10, cacheRead: 0.125, cacheWrite: 0 },
  },
  'gpt-5-codex': {
    displayName: 'GPT-5 Codex',
    provider: 'openai',
    pricing: { input: 1.25, output: 10, cacheRead: 0.125, cacheWrite: 0 },
  },
  'gpt-5': {
    displayName: 'GPT-5',
    provider: 'openai',
    pricing: { input: 1.25, output: 10, cacheRead: 0.125, cacheWrite: 0 },
  },
  'codex-mini': {
    displayName: 'Codex Mini',
    provider: 'openai',
    pricing: { input: 0.75, output: 3, cacheRead: 0.025, cacheWrite: 0 },
  },
  'codex-auto-review': {
    displayName: 'Codex Auto Review',
    provider: 'openai',
    pricing: { input: 1.25, output: 10, cacheRead: 0.125, cacheWrite: 0 },
  },
  'gpt-4o': {
    displayName: 'GPT-4o',
    provider: 'openai',
    pricing: { input: 2.5, output: 10, cacheRead: 1.25, cacheWrite: 0 },
  },
  'gpt-4o-mini': {
    displayName: 'GPT-4o Mini',
    provider: 'openai',
    pricing: { input: 0.15, output: 0.6, cacheRead: 0.075, cacheWrite: 0 },
  },
  o3: {
    displayName: 'OpenAI o3',
    provider: 'openai',
    pricing: { input: 2, output: 8, cacheRead: 0.5, cacheWrite: 0 },
  },
  'o4-mini': {
    displayName: 'OpenAI o4-mini',
    provider: 'openai',
    pricing: { input: 1.1, output: 4.4, cacheRead: 0.275, cacheWrite: 0 },
  },

  // Google Gemini
  'gemini-4-argon': {
    displayName: 'Gemini 4 Argon',
    provider: 'google',
    pricing: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 0 },
  },
  'gemini-4-carbon': {
    displayName: 'Gemini 4 Carbon',
    provider: 'google',
    pricing: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 0 },
  },
  'gemini-4-neon': {
    displayName: 'Gemini 4 Neon',
    provider: 'google',
    pricing: { input: 3, output: 15, cacheRead: 0.15, cacheWrite: 0 },
  },
  'gemini-4-hydrogen': {
    displayName: 'Gemini 4 Hydrogen',
    provider: 'google',
    pricing: { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: 0 },
  },
  'gemini-2.5-pro': {
    displayName: 'Gemini 2.5 Pro',
    provider: 'google',
    pricing: { input: 1.25, output: 10, cacheRead: 0.125, cacheWrite: 0 },
  },
  'gemini-2.5-flash': {
    displayName: 'Gemini 2.5 Flash',
    provider: 'google',
    pricing: { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0 },
  },
  'gemini-2.5-flash-lite': {
    displayName: 'Gemini 2.5 Flash Lite',
    provider: 'google',
    pricing: { input: 0.1, output: 0.4, cacheRead: 0.01, cacheWrite: 0 },
  },
  'gemini-2.0-flash': {
    displayName: 'Gemini 2.0 Flash',
    provider: 'google',
    pricing: { input: 0.1, output: 0.4, cacheRead: 0.025, cacheWrite: 0 },
  },

  // MiniMax
  'minimax-m4': {
    displayName: 'MiniMax M4',
    provider: 'minimax',
    pricing: { input: 0.8, output: 3.1, cacheRead: 0.05, cacheWrite: 0 },
  },
  'minimax-m3.1-flash': {
    displayName: 'MiniMax M3.1 Flash',
    provider: 'minimax',
    pricing: { input: 0.15, output: 0.6, cacheRead: 0.015, cacheWrite: 0 },
  },
  'minimax-m3': {
    displayName: 'MiniMax M3',
    provider: 'minimax',
    pricing: { input: 0.3, output: 1.2, cacheRead: 0.06, cacheWrite: 0 },
  },
  'minimax-m2.7-highspeed': {
    displayName: 'MiniMax M2.7 Highspeed',
    provider: 'minimax',
    pricing: { input: 0.6, output: 2.4, cacheRead: 0.06, cacheWrite: 0.375 },
  },
  'minimax-m2.7': {
    displayName: 'MiniMax M2.7',
    provider: 'minimax',
    pricing: { input: 0.3, output: 1.2, cacheRead: 0.06, cacheWrite: 0.375 },
  },
  'minimax-m2.5': {
    displayName: 'MiniMax M2.5',
    provider: 'minimax',
    pricing: { input: 0.3, output: 1.2, cacheRead: 0.03, cacheWrite: 0.375 },
  },
  'minimax-m2.1': {
    displayName: 'MiniMax M2.1',
    provider: 'minimax',
    pricing: { input: 0.3, output: 1.2, cacheRead: 0.03, cacheWrite: 0.375 },
  },
  'minimax-m2': {
    displayName: 'MiniMax M2',
    provider: 'minimax',
    pricing: { input: 0.3, output: 1.2, cacheRead: 0.03, cacheWrite: 0.375 },
  },

  // DeepSeek
  'deepseek-v4-pro': {
    displayName: 'DeepSeek V4 Pro',
    provider: 'deepseek',
    pricing: { input: 1.32, output: 3.96, cacheRead: 0.044, cacheWrite: 0 },
  },
  'deepseek-v4.1-flash': {
    displayName: 'DeepSeek V4.1 Flash',
    provider: 'deepseek',
    pricing: { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite: 0 },
  },
  'deepseek-v4-flash': {
    displayName: 'DeepSeek V4 Flash',
    provider: 'deepseek',
    pricing: { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite: 0 },
  },
  'deepseek-v3.2': {
    displayName: 'DeepSeek V3.2',
    provider: 'deepseek',
    pricing: { input: 0.28, output: 0.42, cacheRead: 0.028, cacheWrite: 0 },
  },
  'deepseek-v3.1': {
    displayName: 'DeepSeek V3.1',
    provider: 'deepseek',
    pricing: { input: 0.55, output: 1.67, cacheRead: 0.055, cacheWrite: 0 },
  },
  'deepseek-v3': {
    displayName: 'DeepSeek V3',
    provider: 'deepseek',
    pricing: { input: 0.28, output: 1.11, cacheRead: 0.028, cacheWrite: 0 },
  },
  'deepseek-reasoner': {
    displayName: 'DeepSeek Reasoner (R1)',
    provider: 'deepseek',
    pricing: { input: 0.44, output: 1.32, cacheRead: 0.014, cacheWrite: 0 },
  },
  'deepseek-chat': {
    displayName: 'DeepSeek Chat',
    provider: 'deepseek',
    pricing: { input: 0.44, output: 1.32, cacheRead: 0.014, cacheWrite: 0 },
  },

  // Zhipu GLM
  'glm-5.4': {
    displayName: 'GLM-5.4',
    provider: 'zhipu',
    pricing: { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 },
  },
  'glm-5.3': {
    displayName: 'GLM-5.3',
    provider: 'zhipu',
    pricing: { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 },
  },
  'glm-5.3-flashx': {
    displayName: 'GLM-5.3-FlashX',
    provider: 'zhipu',
    pricing: { input: 0.37, output: 1.25, cacheRead: 0.075, cacheWrite: 0 },
  },
  'glm-5.3-flash': {
    displayName: 'GLM-5.3-Flash',
    provider: 'zhipu',
    pricing: { input: 0.15, output: 0.5, cacheRead: 0.03, cacheWrite: 0 },
  },
  'glm-5-turbo': {
    displayName: 'GLM-5-Turbo',
    provider: 'zhipu',
    pricing: { input: 1.2, output: 4, cacheRead: 0.24, cacheWrite: 0 },
  },
  'glm-5': {
    displayName: 'GLM-5',
    provider: 'zhipu',
    pricing: { input: 1, output: 3.2, cacheRead: 0.2, cacheWrite: 0 },
  },

  // Xiaomi MiMo
  'mimo-v2.6-pro-ultraspeed': {
    displayName: 'MiMo V2.6 Pro UltraSpeed',
    provider: 'xiaomi',
    pricing: { input: 4.35, output: 8.7, cacheRead: 0.036, cacheWrite: 0 },
  },
  'mimo-v2.6-pro': {
    displayName: 'MiMo V2.6 Pro',
    provider: 'xiaomi',
    pricing: { input: 0.435, output: 0.87, cacheRead: 0.0036, cacheWrite: 0 },
  },
  'mimo-v2.6-flash': {
    displayName: 'MiMo V2.6 Flash',
    provider: 'xiaomi',
    pricing: { input: 0.14, output: 0.28, cacheRead: 0.0028, cacheWrite: 0 },
  },
  'mimo-v2.5-pro': {
    displayName: 'MiMo V2.5 Pro',
    provider: 'xiaomi',
    pricing: { input: 0.435, output: 0.87, cacheRead: 0.0036, cacheWrite: 0 },
  },
  'mimo-v2.5': {
    displayName: 'MiMo V2.5',
    provider: 'xiaomi',
    pricing: { input: 0.14, output: 0.28, cacheRead: 0.0028, cacheWrite: 0 },
  },
  'mimo-v2-pro': {
    displayName: 'MiMo V2 Pro',
    provider: 'xiaomi',
    pricing: { input: 0.435, output: 0.87, cacheRead: 0.0036, cacheWrite: 0 },
  },
  'mimo-v2-flash': {
    displayName: 'MiMo V2 Flash',
    provider: 'xiaomi',
    pricing: { input: 0.09, output: 0.29, cacheRead: 0.009, cacheWrite: 0 },
  },

  // Qwen / Kimi / Grok
  'qwen3-coder': {
    displayName: 'Qwen3 Coder',
    provider: 'qwen',
    pricing: { input: 0.3, output: 1.5, cacheRead: 0.03, cacheWrite: 0 },
  },
  'kimi-k2': {
    displayName: 'Kimi K2',
    provider: 'moonshot',
    pricing: { input: 0.6, output: 2.5, cacheRead: 0.15, cacheWrite: 0 },
  },
  'grok-4': {
    displayName: 'Grok 4',
    provider: 'xai',
    pricing: { input: 3, output: 15, cacheRead: 0.75, cacheWrite: 0 },
  },
  'grok-3': {
    displayName: 'Grok 3',
    provider: 'xai',
    pricing: { input: 3, output: 15, cacheRead: 0.75, cacheWrite: 0 },
  },
};

const CATALOG_KEYS_BY_LENGTH = Object.keys(MODEL_CATALOG).sort((a, b) => b.length - a.length);

export function inferProviderFromModel(model: string, tool?: string): string {
  const m = model.toLowerCase();
  if (m.includes('mimo')) return 'xiaomi';
  if (m.includes('minimax')) return 'minimax';
  if (m.includes('deepseek')) return 'deepseek';
  if (m.includes('glm') || m.includes('zhipu')) return 'zhipu';
  if (m.includes('qwen')) return 'qwen';
  if (m.includes('kimi') || m.includes('moonshot')) return 'moonshot';
  if (m.includes('grok')) return 'xai';
  if (m.includes('llama') || m.includes('meta')) return 'meta';
  if (m.includes('claude') || m.includes('anthropic') || m.includes('sonnet') || m.includes('opus') || m.includes('haiku')) {
    return 'anthropic';
  }
  if (m.includes('gemini') || m.includes('gemma') || m.includes('google')) {
    return 'google';
  }
  if (m.includes('gpt') || m.includes('o1') || m.includes('o3') || m.includes('o4') || m.includes('codex') || m.includes('openai')) {
    return 'openai';
  }
  if (tool === 'claude-code') return 'anthropic';
  if (tool === 'codex') return 'openai';
  if (tool === 'gemini-cli' || tool === 'antigravity') return 'google';
  return 'other';
}

function formatFallbackDisplayName(canonicalId: string): string {
  return canonicalId
    .split('-')
    .map((part) => {
      if (!part) return part;
      if (part === 'gpt') return 'GPT';
      if (part === 'glm') return 'GLM';
      if (part === 'mimo') return 'MiMo';
      if (part === 'minimax') return 'MiniMax';
      if (part === 'deepseek') return 'DeepSeek';
      if (part === 'flashx') return 'FlashX';
      return part[0].toUpperCase() + part.slice(1);
    })
    .join(' ');
}

export function normalizeModelIdentity(rawModel: string, tool?: string): ModelIdentity {
  let clean = rawModel.trim().toLowerCase();
  if (!clean) {
    return {
      canonicalId: 'unknown',
      displayName: 'Unknown',
      provider: inferProviderFromModel('', tool),
      effort: null,
      effortLabel: null,
      pricing: null,
    };
  }

  // Strip optional provider prefix like "openai/" or "anthropic/"
  const slashIdx = clean.lastIndexOf('/');
  if (slashIdx !== -1 && slashIdx < clean.length - 1) {
    clean = clean.slice(slashIdx + 1);
  }

  // Extract trailing reasoning/thinking effort suffix (never matches "-highspeed")
  let effort: string | null = null;
  let effortLabel: string | null = null;
  const effortMatch = clean.match(
    /(?:-(tiered))?-(xhigh|high|medium|low|minimal|none|thinking|max)$/,
  );
  if (effortMatch) {
    const tiered = effortMatch[1] ? 'tiered-' : '';
    effort = `${tiered}${effortMatch[2]}`;
    effortLabel = EFFORT_LABELS[effort] ?? effort;
    clean = clean.slice(0, effortMatch.index);
  }

  // Strip trailing date snapshot suffixes (-20250514, -20260217, -0731)
  clean = clean.replace(/-(?:20\d{6}|\d{4})$/, '');

  // Resolve aliases (e.g. gpt-5.6 -> gpt-5.6-sol, deepseek-flash -> deepseek-v4.1-flash)
  const aliased = MODEL_ALIASES[clean] ?? clean;

  const exact = MODEL_CATALOG[aliased];
  if (exact) {
    return {
      canonicalId: aliased,
      displayName: exact.displayName,
      provider: exact.provider,
      effort,
      effortLabel,
      pricing: exact.pricing,
    };
  }

  // Prefix match fallback (e.g. claude-sonnet-4-20250514-v1)
  for (const key of CATALOG_KEYS_BY_LENGTH) {
    if (aliased.startsWith(`${key}-`) || aliased.startsWith(`${key}.`)) {
      const entry = MODEL_CATALOG[key];
      return {
        canonicalId: key,
        displayName: entry.displayName,
        provider: entry.provider,
        effort,
        effortLabel,
        pricing: entry.pricing,
      };
    }
  }

  return {
    canonicalId: aliased,
    displayName: formatFallbackDisplayName(aliased),
    provider: inferProviderFromModel(aliased, tool),
    effort,
    effortLabel,
    pricing: null,
  };
}

export function calculateTokenCostUsd(
  rawModel: string,
  inputTokens: number,
  outputTokens: number,
  cacheReadTokens: number,
  cacheWriteTokens: number,
  tool?: string,
): number {
  const { pricing } = normalizeModelIdentity(rawModel, tool);
  if (!pricing) return 0;

  const cost =
    (Math.max(0, inputTokens) * pricing.input +
      Math.max(0, outputTokens) * pricing.output +
      Math.max(0, cacheReadTokens) * pricing.cacheRead +
      Math.max(0, cacheWriteTokens) * pricing.cacheWrite) /
    1_000_000;

  return Number.isFinite(cost) ? cost : 0;
}
