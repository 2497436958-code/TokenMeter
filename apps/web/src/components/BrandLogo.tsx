import { normalizeModelIdentity } from '@token-meter/shared';

import antigravityColorSvg from '@lobehub/icons-static-svg/icons/antigravity-color.svg';
import claudeColorSvg from '@lobehub/icons-static-svg/icons/claude-color.svg';
import claudecodeColorSvg from '@lobehub/icons-static-svg/icons/claudecode-color.svg';
import clineMonoSvg from '@lobehub/icons-static-svg/icons/cline.svg';
import codexColorSvg from '@lobehub/icons-static-svg/icons/codex-color.svg';
import cursorMonoSvg from '@lobehub/icons-static-svg/icons/cursor.svg';
import deepseekColorSvg from '@lobehub/icons-static-svg/icons/deepseek-color.svg';
import geminiColorSvg from '@lobehub/icons-static-svg/icons/gemini-color.svg';
import geminicliColorSvg from '@lobehub/icons-static-svg/icons/geminicli-color.svg';
import grokMonoSvg from '@lobehub/icons-static-svg/icons/grok.svg';
import kimiMonoSvg from '@lobehub/icons-static-svg/icons/kimi.svg';
import metaColorSvg from '@lobehub/icons-static-svg/icons/meta-color.svg';
import minimaxColorSvg from '@lobehub/icons-static-svg/icons/minimax-color.svg';
import openaiMonoSvg from '@lobehub/icons-static-svg/icons/openai.svg';
import opencodeMonoSvg from '@lobehub/icons-static-svg/icons/opencode.svg';
import qwenColorSvg from '@lobehub/icons-static-svg/icons/qwen-color.svg';
import roocodeMonoSvg from '@lobehub/icons-static-svg/icons/roocode.svg';
import xiaomimimoMonoSvg from '@lobehub/icons-static-svg/icons/xiaomimimo.svg';
import zhipuColorSvg from '@lobehub/icons-static-svg/icons/zhipu-color.svg';

interface ModelLogoProps {
  provider?: string;
  model?: string;
  size?: number;
}

interface ToolLogoProps {
  tool: string;
  size?: number;
}

interface BrandSpec {
  src: string;
  bg: string;
  title: string;
  mono?: boolean;
  /** Slightly larger visual ratio for full-bleed rounded-square badges */
  scale?: number;
}

const PROVIDER_LOGOS: Record<string, BrandSpec> = {
  anthropic: {
    src: claudeColorSvg,
    bg: 'rgba(217, 119, 87, 0.14)',
    title: 'Anthropic Claude',
  },
  openai: {
    src: openaiMonoSvg,
    bg: 'rgba(16, 163, 127, 0.14)',
    title: 'OpenAI',
    mono: true,
  },
  google: {
    src: geminiColorSvg,
    bg: 'rgba(66, 133, 244, 0.14)',
    title: 'Google Gemini',
  },
  minimax: {
    src: minimaxColorSvg,
    bg: 'rgba(242, 63, 93, 0.14)',
    title: 'MiniMax',
  },
  deepseek: {
    src: deepseekColorSvg,
    bg: 'rgba(77, 107, 254, 0.14)',
    title: 'DeepSeek',
  },
  zhipu: {
    src: zhipuColorSvg,
    bg: 'rgba(56, 89, 255, 0.14)',
    title: 'Zhipu GLM',
  },
  xiaomi: {
    src: xiaomimimoMonoSvg,
    bg: 'rgba(255, 105, 0, 0.15)',
    title: 'Xiaomi MiMo',
    mono: true,
  },
  xai: {
    src: grokMonoSvg,
    bg: 'rgba(148, 163, 184, 0.18)',
    title: 'xAI Grok',
    mono: true,
  },
  qwen: {
    src: qwenColorSvg,
    bg: 'rgba(8, 45, 255, 0.14)',
    title: 'Qwen',
  },
  moonshot: {
    src: kimiMonoSvg,
    bg: 'rgba(23, 131, 255, 0.14)',
    title: 'Moonshot Kimi',
    mono: true,
  },
  meta: {
    src: metaColorSvg,
    bg: 'rgba(0, 130, 251, 0.14)',
    title: 'Meta Llama',
  },
};

const TOOL_LOGOS: Record<string, BrandSpec> = {
  'claude-code': {
    src: claudecodeColorSvg,
    bg: 'rgba(217, 119, 87, 0.15)',
    title: 'Claude Code',
  },
  'claude-desktop': {
    src: claudeColorSvg,
    bg: 'rgba(217, 119, 87, 0.15)',
    title: 'Claude Desktop',
  },
  codex: {
    src: codexColorSvg,
    bg: 'rgba(57, 65, 255, 0.12)',
    title: 'Codex CLI',
    scale: 0.88,
  },
  antigravity: {
    src: antigravityColorSvg,
    bg: 'rgba(59, 130, 246, 0.14)',
    title: 'Antigravity',
  },
  agy: {
    src: antigravityColorSvg,
    bg: 'rgba(59, 130, 246, 0.14)',
    title: 'Antigravity',
  },
  'gemini-cli': {
    src: geminicliColorSvg,
    bg: 'rgba(32, 124, 254, 0.14)',
    title: 'Gemini CLI',
    scale: 0.88,
  },
  cursor: {
    src: cursorMonoSvg,
    bg: 'rgba(148, 163, 184, 0.18)',
    title: 'Cursor',
    mono: true,
  },
  opencode: {
    src: opencodeMonoSvg,
    bg: 'rgba(16, 185, 129, 0.14)',
    title: 'OpenCode',
    mono: true,
  },
  cline: {
    src: clineMonoSvg,
    bg: 'rgba(14, 165, 233, 0.15)',
    title: 'Cline',
    mono: true,
  },
  'roo-code': {
    src: roocodeMonoSvg,
    bg: 'rgba(99, 102, 241, 0.15)',
    title: 'Roo Code',
    mono: true,
  },
  grokbuild: {
    src: grokMonoSvg,
    bg: 'rgba(148, 163, 184, 0.18)',
    title: 'GrokBuild',
    mono: true,
  },
};

function LogoFrame({
  size,
  bg,
  title,
  children,
}: {
  size: number;
  bg: string;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      title={title}
      className="inline-flex shrink-0 items-center justify-center rounded-md select-none overflow-hidden"
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
      }}
    >
      {children}
    </span>
  );
}

function BrandImage({ spec, size }: { spec: BrandSpec; size: number }) {
  const iconSize = Math.max(10, Math.round(size * (spec.scale ?? 0.74)));
  return (
    <LogoFrame size={size} bg={spec.bg} title={spec.title}>
      <img
        src={spec.src}
        width={iconSize}
        height={iconSize}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={spec.mono ? 'tm-logo-mono' : 'tm-logo-img'}
        style={{ width: iconSize, height: iconSize }}
      />
    </LogoFrame>
  );
}

export function ModelLogo({ provider, model, size = 18 }: ModelLogoProps) {
  const resolvedProvider = (
    provider || (model ? normalizeModelIdentity(model).provider : 'other')
  ).toLowerCase();

  const spec = PROVIDER_LOGOS[resolvedProvider];
  if (spec) {
    return <BrandImage spec={spec} size={size} />;
  }

  const iconSize = Math.max(10, Math.round(size * 0.72));
  return (
    <LogoFrame size={size} bg="rgba(100, 116, 139, 0.14)" title={resolvedProvider}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <rect x="6" y="6" width="12" height="12" rx="3" stroke="currentColor" strokeWidth="1.9" />
        <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      </svg>
    </LogoFrame>
  );
}

export function ToolLogo({ tool, size = 18 }: ToolLogoProps) {
  const norm = tool.trim().toLowerCase();
  const spec = TOOL_LOGOS[norm];
  if (spec) {
    return <BrandImage spec={spec} size={size} />;
  }

  const iconSize = Math.max(10, Math.round(size * 0.72));

  if (norm === 'dsh') {
    return (
      <LogoFrame size={size} bg="rgba(6, 182, 212, 0.15)" title="DSH">
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <rect x="3.5" y="4.5" width="17" height="15" rx="3.5" stroke="#06B6D4" strokeWidth="1.9" />
          <path
            d="M7.5 9.5L10.5 12L7.5 14.5M12.5 14.5H16.5"
            stroke="#06B6D4"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </LogoFrame>
    );
  }

  if (norm === 'cc-switch') {
    return (
      <LogoFrame size={size} bg="rgba(139, 92, 246, 0.15)" title="CC-Switch">
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M7 8H18M18 8L15 5M18 8L15 11M17 16H6M6 16L9 13M6 16L9 19"
            stroke="#8B5CF6"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </LogoFrame>
    );
  }

  return (
    <LogoFrame size={size} bg="rgba(100, 116, 139, 0.14)" title={tool}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M6 8L10 12L6 16M12 16H18"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </LogoFrame>
  );
}
