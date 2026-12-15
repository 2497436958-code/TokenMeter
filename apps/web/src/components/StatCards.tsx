import { useRef } from 'react';
import type { OverviewResponse } from '@token-meter/shared';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Cpu,
  DatabaseZap,
  DollarSign,
  Layers,
  PenLine,
} from 'lucide-react';
import { formatExact, formatExactUsd, formatPercent, formatTokens, formatUsd } from '../format.js';
import { useI18n } from '../i18n.js';
import { gsap, MOTION, useAnimatedValue, useGSAP } from '../motion.js';

interface StatCardsProps {
  overview: OverviewResponse | null;
}

export function StatCards({ overview }: StatCardsProps) {
  const { locale, m } = useI18n();
  const stripRef = useRef<HTMLElement>(null);

  const t = overview?.totals ?? {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    totalTokens: 0,
    eventCount: 0,
    estimatedCostUsd: 0,
  };

  const ratio = (part: number) => (t.totalTokens > 0 ? Math.max(0, Math.min(1, part / t.totalTokens)) : 0);
  const pct = (part: number) =>
    t.totalTokens > 0 ? formatPercent((part / t.totalTokens) * 100) : '0.0%';

  const avgPerMillion =
    t.totalTokens > 0 ? (t.estimatedCostUsd / t.totalTokens) * 1_000_000 : 0;
  const cacheHitRate = Math.max(0, Math.min(100, overview?.cacheHitRate ?? 0));

  const animatedTotal = useAnimatedValue(t.totalTokens, formatTokens);
  const animatedCost = useAnimatedValue(t.estimatedCostUsd, formatUsd);
  const animatedInput = useAnimatedValue(t.inputTokens, formatTokens);
  const animatedOutput = useAnimatedValue(t.outputTokens, formatTokens);
  const animatedCacheRead = useAnimatedValue(t.cacheReadTokens, formatTokens);
  const animatedCacheWrite = useAnimatedValue(t.cacheWriteTokens, formatTokens);

  const inRatio = ratio(t.inputTokens);
  const outRatio = ratio(t.outputTokens);
  const crRatio = ratio(t.cacheReadTokens);
  const cwRatio = ratio(t.cacheWriteTokens);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add({ reduceMotion: '(prefers-reduced-motion: reduce)' }, (context) => {
        const instant = Boolean(context.conditions?.reduceMotion);
        gsap.fromTo(
          '.tm-meter-bar',
          { scaleX: instant ? 1 : 0 },
          {
            scaleX: 1,
            duration: instant ? 0 : 0.45,
            stagger: instant ? 0 : 0.04,
            ease: MOTION.easeOut,
            overwrite: 'auto',
          },
        );
      });
    },
    { scope: stripRef, dependencies: [t.totalTokens, cacheHitRate] },
  );

  const channels = [
    {
      id: 'input',
      label: m.stats.inputTokens,
      value: animatedInput,
      exact: `${formatExact(t.inputTokens, locale)} tokens`,
      sub: m.stats.shareOfTotal(pct(t.inputTokens)),
      fill: inRatio,
      icon: ArrowDownToLine,
      color: 'var(--tok-input)',
    },
    {
      id: 'output',
      label: m.stats.outputTokens,
      value: animatedOutput,
      exact: `${formatExact(t.outputTokens, locale)} tokens`,
      sub: m.stats.shareOfTotal(pct(t.outputTokens)),
      fill: outRatio,
      icon: ArrowUpFromLine,
      color: 'var(--tok-output)',
    },
    {
      id: 'cacheRead',
      label: m.stats.cacheRead,
      value: animatedCacheRead,
      exact: `${formatExact(t.cacheReadTokens, locale)} tokens`,
      sub: m.stats.shareOfTotal(pct(t.cacheReadTokens)),
      fill: crRatio,
      icon: DatabaseZap,
      color: 'var(--tok-cache-read)',
    },
    {
      id: 'cacheWrite',
      label: m.stats.cacheWrite,
      value: animatedCacheWrite,
      exact: `${formatExact(t.cacheWriteTokens, locale)} tokens`,
      sub: m.stats.shareOfTotal(pct(t.cacheWriteTokens)),
      fill: cwRatio,
      icon: PenLine,
      color: 'var(--tok-cache-write)',
    },
  ];

  const compositionSegments = [
    { id: 'in', label: 'In', ratio: inRatio, color: 'var(--tok-input)' },
    { id: 'out', label: 'Out', ratio: outRatio, color: 'var(--tok-output)' },
    { id: 'cr', label: 'Cache R', ratio: crRatio, color: 'var(--tok-cache-read)' },
    { id: 'cw', label: 'Cache W', ratio: cwRatio, color: 'var(--tok-cache-write)' },
  ].filter((s) => s.ratio > 0);

  return (
    <section
      ref={stripRef}
      aria-label={m.stats.sectionAriaLabel}
      className="grid grid-cols-1 gap-4 lg:grid-cols-12"
    >
      {/* Zone 1: Total Tokens Primary Readout */}
      <div className="card-surface p-4 sm:p-5 lg:col-span-4 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            {m.stats.totalTokens}
          </span>
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>

        <div>
          <div
            className="font-mono-num text-3xl sm:text-[2rem] font-bold tracking-tight leading-none"
            title={`${formatExact(t.totalTokens, locale)} tokens`}
          >
            {animatedTotal}
          </div>
          <div
            className="font-mono-num text-xs mt-1.5 truncate"
            style={{ color: 'var(--text-muted)' }}
            title={`${formatExact(t.totalTokens, locale)} tokens`}
          >
            {formatExact(t.totalTokens, locale)} tokens
          </div>
        </div>

        <div className="space-y-2 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
          <div
            className="flex h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
            aria-hidden="true"
          >
            {compositionSegments.map((seg) => (
              <div
                key={seg.id}
                className="tm-meter-bar h-full"
                style={{
                  width: `${Math.max(1.5, seg.ratio * 100)}%`,
                  backgroundColor: seg.color,
                  transformOrigin: 'left center',
                }}
              />
            ))}
          </div>
          <div
            className="font-mono-num text-xs flex items-center justify-between gap-2"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span className="truncate">
              {m.stats.eventsAndDevicesSub(
                formatExact(t.eventCount, locale),
                overview?.activeDeviceCount ?? 0,
                overview?.deviceCount ?? 0,
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Zone 2: Estimated Cost & Cache Efficiency */}
      <div className="card-surface p-4 sm:p-5 lg:col-span-3 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            {m.stats.estimatedCost}
          </span>
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg"
            style={{
              backgroundColor: 'var(--cost-soft)',
              color: 'var(--cost-accent)',
            }}
          >
            <DollarSign className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>

        <div>
          <div className="flex flex-wrap items-baseline gap-2">
            <span
              className="font-mono-num text-3xl sm:text-[2rem] font-bold tracking-tight leading-none"
              style={{ color: 'var(--cost-accent)' }}
              title={formatExactUsd(t.estimatedCostUsd)}
            >
              {animatedCost}
            </span>
            <span
              className="font-mono-num rounded-md px-1.5 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {m.stats.avgPricePerMillion(formatUsd(avgPerMillion))}
            </span>
          </div>
          <div
            className="font-mono-num text-xs mt-1.5 truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            {formatExactUsd(t.estimatedCostUsd)} · {m.stats.costNoteSub}
          </div>
        </div>

        <div className="space-y-1.5 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
          <div className="flex items-center justify-between text-xs">
            <span style={{ color: 'var(--text-secondary)' }}>
              {m.stats.cacheHitRate(formatPercent(cacheHitRate))}
            </span>
            <span
              className="font-mono-num inline-flex items-center gap-1 text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              <Cpu className="h-3 w-3" aria-hidden="true" />
              {m.stats.modelsAndToolsSub(overview?.modelCount ?? 0, overview?.toolCount ?? 0)}
            </span>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
            aria-hidden="true"
          >
            <div
              className="tm-meter-bar h-full rounded-full"
              style={{
                width: `${cacheHitRate}%`,
                backgroundColor: 'var(--tok-cache-read)',
                transformOrigin: 'left center',
              }}
            />
          </div>
        </div>
      </div>

      {/* Zone 3: 4-Channel Telemetry Matrix */}
      <div className="card-surface p-3 sm:p-4 lg:col-span-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {channels.map((ch) => {
          const Icon = ch.icon;
          return (
            <div
              key={ch.id}
              className="recessed-well px-3.5 py-2.5 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  <span
                    className="inline-block h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: ch.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{ch.label}</span>
                </span>
                <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: ch.color }} aria-hidden="true" />
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono-num text-xl font-bold tracking-tight" title={ch.exact}>
                  {ch.value}
                </span>
                <span className="font-mono-num text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {ch.sub}
                </span>
              </div>

              <div
                className="h-1 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-card)' }}
                aria-hidden="true"
              >
                <div
                  className="tm-meter-bar h-full rounded-full"
                  style={{
                    width: `${ch.fill > 0 ? Math.max(3, ch.fill * 100) : 0}%`,
                    backgroundColor: ch.color,
                    transformOrigin: 'left center',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
