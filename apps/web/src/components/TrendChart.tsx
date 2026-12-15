import { useEffect, useMemo, useRef, useState } from 'react';
import type { TimeSeriesResponse } from '@token-meter/shared';
import { deviceColor, formatExact, formatTokens } from '../format.js';
import { useI18n } from '../i18n.js';
import { gsap, MOTION, prefersReducedMotion, useGSAP } from '../motion.js';

interface TrendChartProps {
  series: TimeSeriesResponse | null;
}

type ChartMode = 'tokens' | 'devices';

interface SeriesDef {
  key: string;
  label: string;
  color: string;
}

function niceCeil(maxVal: number): number {
  if (maxVal <= 0) return 100;
  const exp = Math.floor(Math.log10(maxVal));
  const base = Math.pow(10, exp);
  const frac = maxVal / base;
  let niceFrac = 10;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 1.2) niceFrac = 1.2;
  else if (frac <= 1.5) niceFrac = 1.5;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 3) niceFrac = 3;
  else if (frac <= 4) niceFrac = 4;
  else if (frac <= 5) niceFrac = 5;
  else if (frac <= 6) niceFrac = 6;
  else if (frac <= 8) niceFrac = 8;
  return niceFrac * base;
}

export function TrendChart({ series }: TrendChartProps) {
  const { locale, m } = useI18n();
  const [mode, setMode] = useState<ChartMode>('tokens');
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const xToRef = useRef<((value: number) => gsap.core.Tween) | null>(null);
  const [containerWidth, setContainerWidth] = useState(840);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 120) setContainerWidth(w);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const buckets = series?.buckets ?? [];
  const devices = series?.devices ?? [];
  const hasAnyTokens = buckets.some((b) => b.totalTokens > 0);

  const seriesDefs: SeriesDef[] = useMemo(() => {
    if (mode === 'tokens') {
      return [
        { key: 'inputTokens', label: 'Input', color: 'var(--tok-input)' },
        { key: 'outputTokens', label: 'Output', color: 'var(--tok-output)' },
        { key: 'cacheReadTokens', label: 'Cache Read', color: 'var(--tok-cache-read)' },
        { key: 'cacheWriteTokens', label: 'Cache Write', color: 'var(--tok-cache-write)' },
      ];
    }
    return devices.map((dev, idx) => ({
      key: `dev_${dev.id}`,
      label: dev.name,
      color: deviceColor(idx),
    }));
  }, [mode, devices]);

  const activeSeries = useMemo(
    () => seriesDefs.filter((s) => !hiddenKeys.has(s.key)),
    [seriesDefs, hiddenKeys],
  );
  const activeSeriesKey = activeSeries.map((s) => s.key).join('|');

  const getValue = (bucketIdx: number, key: string): number => {
    const b = buckets[bucketIdx];
    if (!b) return 0;
    if (key === 'inputTokens') return b.inputTokens;
    if (key === 'outputTokens') return b.outputTokens;
    if (key === 'cacheReadTokens') return b.cacheReadTokens;
    if (key === 'cacheWriteTokens') return b.cacheWriteTokens;
    if (key.startsWith('dev_')) {
      return b.byDevice[key.slice(4)] ?? 0;
    }
    return 0;
  };

  const chartHeight = 264;
  const padLeft = 58;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 30;
  const plotWidth = Math.max(180, containerWidth - padLeft - padRight);
  const plotHeight = chartHeight - padTop - padBottom;

  const bucketTotals = buckets.map((_, idx) =>
    activeSeries.reduce((sum, s) => sum + getValue(idx, s.key), 0),
  );
  const rawMax = Math.max(0, ...bucketTotals);
  const yMax = niceCeil(rawMax);
  const yTicks = [0, yMax / 3, (yMax * 2) / 3, yMax];

  const count = Math.max(1, buckets.length);
  const slotWidth = plotWidth / count;
  const barWidth = Math.max(3, Math.min(36, slotWidth * 0.62));
  const maxLabels = Math.max(4, Math.floor(plotWidth / 58));
  const labelStep = Math.max(1, Math.ceil(count / maxLabels));

  // Animate bar columns rising from baseline when series/mode/legend changes
  useGSAP(
    () => {
      if (!hasAnyTokens) return;
      const mm = gsap.matchMedia();
      mm.add({ reduceMotion: '(prefers-reduced-motion: reduce)' }, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.fromTo(
          '.tm-bar-col',
          { scaleY: 0 },
          {
            scaleY: 1,
            duration: 0.38,
            stagger: { amount: 0.2, from: 'start' },
            ease: MOTION.easeOut,
            overwrite: 'auto',
            clearProps: 'transform',
          },
        );
      });
    },
    { scope: sectionRef, dependencies: [hasAnyTokens, buckets.length, series?.granularity, mode, activeSeriesKey] },
  );

  // Smooth horizontal tooltip glide via gsap.quickTo
  useEffect(() => {
    const tip = tooltipRef.current;
    if (!tip) {
      xToRef.current = null;
      return;
    }
    xToRef.current = gsap.quickTo(tip, 'x', {
      duration: 0.16,
      ease: MOTION.easeOut,
    });
    return () => {
      xToRef.current = null;
      gsap.killTweensOf(tip);
    };
  }, [hasAnyTokens]);

  useEffect(() => {
    const tip = tooltipRef.current;
    if (!tip || hoveredIdx === null) return;
    const targetX =
      hoveredIdx > buckets.length / 2
        ? Math.max(12, padLeft + hoveredIdx * slotWidth - 224)
        : Math.min(containerWidth - 232, padLeft + (hoveredIdx + 1) * slotWidth + 8);
    if (prefersReducedMotion() || !xToRef.current) {
      gsap.set(tip, { x: targetX });
    } else {
      xToRef.current(targetX);
    }
  }, [hoveredIdx, buckets.length, containerWidth, padLeft, slotWidth]);

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const hoveredBucket = hoveredIdx !== null ? buckets[hoveredIdx] : null;
  const hoveredTotal = hoveredIdx !== null ? bucketTotals[hoveredIdx] ?? 0 : 0;

  return (
    <section ref={sectionRef} className="card-surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-base font-semibold">{m.chart.title}</h2>
          <p className="m-0 mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {series?.granularity === 'hour' ? m.chart.hourlySub : m.chart.dailySub}
          </p>
        </div>

        <div
          className="recessed-well inline-flex p-1 gap-0.5"
          role="group"
          aria-label={m.chart.modeSwitchAriaLabel}
        >
          <button
            type="button"
            aria-pressed={mode === 'tokens'}
            onClick={() => {
              setMode('tokens');
              setHiddenKeys(new Set());
              setHoveredIdx(null);
            }}
            className="rounded-md px-3 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
            style={{
              backgroundColor: mode === 'tokens' ? 'var(--bg-card)' : 'transparent',
              color: mode === 'tokens' ? 'var(--text-primary)' : 'var(--text-secondary)',
              boxShadow: mode === 'tokens' ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none',
            }}
          >
            {m.chart.byTokenType}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'devices'}
            onClick={() => {
              setMode('devices');
              setHiddenKeys(new Set());
              setHoveredIdx(null);
            }}
            className="rounded-md px-3 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
            style={{
              backgroundColor: mode === 'devices' ? 'var(--bg-card)' : 'transparent',
              color: mode === 'devices' ? 'var(--text-primary)' : 'var(--text-secondary)',
              boxShadow: mode === 'devices' ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none',
            }}
          >
            {m.chart.byDevice}
          </button>
        </div>
      </div>

      {!hasAnyTokens ? (
        <div
          className="recessed-well flex h-64 items-center justify-center text-sm"
          style={{ color: 'var(--text-secondary)' }}
        >
          {m.chart.empty}
        </div>
      ) : (
        <div ref={containerRef} className="relative w-full select-none">
          <svg
            width={containerWidth}
            height={chartHeight}
            viewBox={`0 0 ${containerWidth} ${chartHeight}`}
            role="img"
            aria-label={m.chart.svgAriaLabel}
            onMouseLeave={() => setHoveredIdx(null)}
            className="block w-full overflow-visible"
          >
            {/* Horizontal grid lines & Y axis labels */}
            {yTicks.map((tickVal, i) => {
              const y = padTop + plotHeight - (tickVal / yMax) * plotHeight;
              return (
                <g key={i}>
                  <line
                    x1={padLeft}
                    x2={padLeft + plotWidth}
                    y1={y}
                    y2={y}
                    stroke={i === 0 ? 'var(--border-strong)' : 'var(--border-subtle)'}
                    strokeDasharray={i === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={11}
                    fill="var(--text-secondary)"
                    className="font-mono-num"
                  >
                    {formatTokens(tickVal)}
                  </text>
                </g>
              );
            })}

            {/* Stacked bars & hover/focus columns */}
            {buckets.map((bucket, idx) => {
              const slotX = padLeft + idx * slotWidth;
              const barX = slotX + (slotWidth - barWidth) / 2;
              const centerX = slotX + slotWidth / 2;
              const isHovered = hoveredIdx === idx;
              const colTotal = bucketTotals[idx] ?? 0;

              let yCursor = padTop + plotHeight;
              const segments: Array<{
                key: string;
                y: number;
                height: number;
                color: string;
              }> = [];

              for (const s of activeSeries) {
                const val = getValue(idx, s.key);
                if (val <= 0) continue;
                const rawH = (val / yMax) * plotHeight;
                const h = Math.max(rawH, colTotal > 0 ? 1.5 : 0);
                const nextY = Math.max(padTop, yCursor - h);
                const actualH = yCursor - nextY;
                if (actualH > 0) {
                  segments.push({
                    key: s.key,
                    y: nextY,
                    height: actualH,
                    color: s.color,
                  });
                  yCursor = nextY;
                }
              }

              const showXLabel = idx % labelStep === 0 || idx === buckets.length - 1;

              return (
                <g
                  key={bucket.bucket}
                  tabIndex={0}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseMove={() => {
                    if (hoveredIdx !== idx) setHoveredIdx(idx);
                  }}
                  onFocus={() => setHoveredIdx(idx)}
                  onBlur={() => setHoveredIdx(null)}
                  className="outline-none"
                >
                  {isHovered && (
                    <>
                      <rect
                        x={slotX}
                        y={padTop}
                        width={slotWidth}
                        height={plotHeight}
                        rx={4}
                        fill="var(--accent-soft)"
                      />
                      <line
                        x1={centerX}
                        x2={centerX}
                        y1={padTop}
                        y2={padTop + plotHeight}
                        stroke="var(--accent)"
                        strokeOpacity={0.45}
                        strokeDasharray="2 2"
                      />
                    </>
                  )}

                  <g
                    className="tm-bar-col"
                    style={{
                      transformBox: 'fill-box',
                      transformOrigin: '50% 100%',
                    }}
                  >
                    {segments.map((seg, sIdx) => {
                      const isTop = sIdx === segments.length - 1;
                      return (
                        <rect
                          key={seg.key}
                          x={barX}
                          y={seg.y}
                          width={barWidth}
                          height={seg.height}
                          rx={isTop && seg.height >= 4 ? 3 : 0}
                          fill={seg.color}
                        />
                      );
                    })}
                  </g>

                  {/* Invisible full-column hit target */}
                  <rect
                    x={slotX}
                    y={padTop}
                    width={slotWidth}
                    height={plotHeight + padBottom}
                    fill="transparent"
                  />

                  {showXLabel && (
                    <text
                      x={centerX}
                      y={padTop + plotHeight + 18}
                      textAnchor="middle"
                      fontSize={11}
                      fill={isHovered ? 'var(--accent)' : 'var(--text-secondary)'}
                      fontWeight={isHovered ? 600 : 400}
                      className="font-mono-num"
                    >
                      {bucket.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Floating Tooltip (positioned via GSAP quickTo) */}
          <div
            ref={tooltipRef}
            aria-hidden={hoveredIdx === null}
            className="pointer-events-none absolute top-2 left-0 z-10 min-w-52 rounded-xl p-3 text-xs transition-opacity duration-150"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-card) 94%, transparent)',
              backdropFilter: 'blur(8px)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-float)',
              opacity: hoveredIdx !== null && hoveredBucket ? 1 : 0,
              visibility: hoveredIdx !== null && hoveredBucket ? 'visible' : 'hidden',
            }}
          >
            {hoveredIdx !== null && hoveredBucket && (
              <>
                <div className="mb-1.5 flex items-center justify-between gap-4 font-semibold">
                  <span className="font-mono-num">{hoveredBucket.bucket.replace('T', ' ')}</span>
                  <span className="font-mono-num" style={{ color: 'var(--accent)' }}>
                    {formatTokens(hoveredTotal)}
                  </span>
                </div>
                <div className="mb-1.5 text-[11px] font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                  {formatExact(hoveredTotal, locale)} tokens ·{' '}
                  {m.chart.requestsCount(formatExact(hoveredBucket.eventCount, locale))}
                </div>
                <div className="space-y-1">
                  {activeSeries.map((s) => {
                    const v = getValue(hoveredIdx, s.key);
                    if (v <= 0) return null;
                    return (
                      <div key={s.key} className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: s.color }}
                          />
                          <span>{s.label}</span>
                        </span>
                        <span className="font-mono-num font-medium">{formatExact(v, locale)}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Interactive Legend */}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs">
            {seriesDefs.map((s) => {
              const hidden = hiddenKeys.has(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={!hidden}
                  onClick={() => toggleSeries(s.key)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-transparent border-0 px-1.5 py-0.5 cursor-pointer transition-opacity"
                  style={{
                    color: 'var(--text-secondary)',
                    opacity: hidden ? 0.42 : 1,
                    textDecoration: hidden ? 'line-through' : 'none',
                  }}
                >
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: s.color }}
                  />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
