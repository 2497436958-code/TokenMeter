import { useMemo, useRef, useState } from 'react';
import type { HeatmapDay, HeatmapResponse } from '@token-meter/shared';
import { Flame } from 'lucide-react';
import { formatExact, formatTokens } from '../format.js';
import { useI18n } from '../i18n.js';
import { gsap, MOTION, useGSAP } from '../motion.js';

export type HeatmapDaysOption = 91 | 182 | 365;

interface CalendarHeatmapProps {
  heatmap: HeatmapResponse | null;
  days: HeatmapDaysOption;
  onDaysChange: (days: HeatmapDaysOption) => void;
}

function weekdayOf(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function CalendarHeatmap({ heatmap, days, onDaysChange }: CalendarHeatmapProps) {
  const { locale, m } = useI18n();
  const sectionRef = useRef<HTMLElement>(null);
  const [hoveredDay, setHoveredDay] = useState<HeatmapDay | null>(null);
  const [pinnedDay, setPinnedDay] = useState<HeatmapDay | null>(null);

  const dayRangeOptions: Array<{ days: HeatmapDaysOption; label: string }> = [
    { days: 91, label: m.heatmap.span3m },
    { days: 182, label: m.heatmap.span6m },
    { days: 365, label: m.heatmap.span1y },
  ];

  const { weeks, monthLabels } = useMemo(() => {
    const rawDays = heatmap?.days ?? [];
    if (rawDays.length === 0) {
      return {
        weeks: [] as Array<Array<HeatmapDay | null>>,
        monthLabels: [] as Array<{ weekIndex: number; label: string }>,
      };
    }

    const firstWeekday = weekdayOf(rawDays[0].date);
    const padded: Array<HeatmapDay | null> = [
      ...Array.from({ length: firstWeekday }, () => null),
      ...rawDays,
    ];

    const weekCols: Array<Array<HeatmapDay | null>> = [];
    for (let i = 0; i < padded.length; i += 7) {
      const slice = padded.slice(i, i + 7);
      while (slice.length < 7) slice.push(null);
      weekCols.push(slice);
    }

    const labels: Array<{ weekIndex: number; label: string }> = [];
    let lastMonth = '';
    weekCols.forEach((col, weekIndex) => {
      const firstReal = col.find((d): d is HeatmapDay => d !== null);
      if (!firstReal) return;
      const monthKey = firstReal.date.slice(0, 7);
      if (monthKey !== lastMonth) {
        const yearNum = Number(firstReal.date.slice(0, 4));
        const monthZero = Number(firstReal.date.slice(5, 7)) - 1;
        if (labels.length === 0 || weekIndex - labels[labels.length - 1].weekIndex >= 2) {
          labels.push({ weekIndex, label: m.heatmap.monthLabel(yearNum, monthZero) });
        }
        lastMonth = monthKey;
      }
    });

    return { weeks: weekCols, monthLabels: labels };
  }, [heatmap, m]);

  // Column-level sweep reveal for heatmap grid (keeps tween count <= 53)
  useGSAP(
    () => {
      if (weeks.length === 0) return;
      const mm = gsap.matchMedia();
      mm.add({ reduceMotion: '(prefers-reduced-motion: reduce)' }, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.fromTo(
          '.hm-col',
          { opacity: 0 },
          {
            opacity: 1,
            duration: 0.28,
            stagger: { amount: 0.22, from: 'start' },
            ease: MOTION.easeSnappy,
            overwrite: 'auto',
            clearProps: 'opacity',
          },
        );
      });
    },
    { scope: sectionRef, dependencies: [days, heatmap?.days.length] },
  );

  const activeDay = hoveredDay ?? pinnedDay ?? heatmap?.days[heatmap.days.length - 1] ?? null;
  const spanFullLabel =
    days === 91 ? m.heatmap.span3mFull : days === 182 ? m.heatmap.span6mFull : m.heatmap.span1yFull;
  const cellSize = 13;
  const cellGap = 3;
  const colStep = cellSize + cellGap;
  const leftAxisWidth = 28;
  const topAxisHeight = 20;
  const svgWidth = Math.max(240, leftAxisWidth + weeks.length * colStep + 4);
  const svgHeight = topAxisHeight + 7 * colStep + 2;

  return (
    <section ref={sectionRef} className="card-surface p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="m-0 text-base font-semibold">{m.heatmap.title}</h2>
            {heatmap && heatmap.currentStreak > 0 && (
              <span
                className="font-mono-num inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--cost-soft)',
                  color: 'var(--cost-accent)',
                }}
              >
                <Flame className="h-3 w-3" aria-hidden="true" />
                {m.heatmap.streak(heatmap.currentStreak)}
              </span>
            )}
          </div>
          <p className="m-0 mt-1 text-xs font-mono-num" style={{ color: 'var(--text-secondary)' }}>
            {heatmap
              ? m.heatmap.summary(
                  spanFullLabel,
                  heatmap.activeDays,
                  formatTokens(heatmap.totalTokens),
                  heatmap.longestStreak,
                  formatTokens(heatmap.maxDayTokens),
                )
              : m.heatmap.loading}
          </p>
        </div>

        <div
          className="recessed-well inline-flex p-1 gap-0.5"
          role="group"
          aria-label={m.heatmap.rangeAriaLabel}
        >
          {dayRangeOptions.map((opt) => {
            const active = days === opt.days;
            return (
              <button
                key={opt.days}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setPinnedDay(null);
                  setHoveredDay(null);
                  onDaysChange(opt.days);
                }}
                className="rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-card)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  boxShadow: active ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {weeks.length === 0 ? (
        <div
          className="recessed-well flex h-36 items-center justify-center text-sm"
          style={{ color: 'var(--text-secondary)' }}
        >
          {m.heatmap.empty}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto pb-1">
            <svg
              width={svgWidth}
              height={svgHeight}
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              role="img"
              aria-label={m.heatmap.svgAriaLabel}
              onMouseLeave={() => setHoveredDay(null)}
              className="block select-none"
            >
              {/* Month labels */}
              {monthLabels.map((lbl) => (
                <text
                  key={`${lbl.weekIndex}-${lbl.label}`}
                  x={leftAxisWidth + lbl.weekIndex * colStep}
                  y={12}
                  fontSize={11}
                  fill="var(--text-secondary)"
                >
                  {lbl.label}
                </text>
              ))}

              {/* Weekday labels (Mon, Wed, Fri) */}
              {[1, 3, 5].map((wd) => (
                <text
                  key={wd}
                  x={0}
                  y={topAxisHeight + wd * colStep + 10}
                  fontSize={10}
                  fill="var(--text-muted)"
                >
                  {m.heatmap.weekdaysShort[wd]}
                </text>
              ))}

              {/* Day cells grouped by week column */}
              {weeks.map((col, wIdx) => (
                <g key={`week-${wIdx}`} className="hm-col">
                  {col.map((day, dIdx) => {
                    if (!day) return null;
                    const x = leftAxisWidth + wIdx * colStep;
                    const y = topAxisHeight + dIdx * colStep;
                    const isPinned = pinnedDay?.date === day.date;
                    const isHovered = hoveredDay?.date === day.date;
                    const isFocused = isHovered || isPinned;

                    return (
                      <rect
                        key={day.date}
                        x={x}
                        y={y}
                        width={cellSize}
                        height={cellSize}
                        rx={3}
                        fill={`var(--heat-${day.level})`}
                        stroke={
                          isPinned
                            ? 'var(--accent)'
                            : isHovered
                              ? 'var(--text-primary)'
                              : 'rgba(128,128,128,0.12)'
                        }
                        strokeWidth={isFocused ? 1.5 : 0.75}
                        className="cursor-pointer transition-opacity"
                        onMouseEnter={() => setHoveredDay(day)}
                        onClick={() =>
                          setPinnedDay((prev) => (prev?.date === day.date ? null : day))
                        }
                      >
                        <title>
                          {m.heatmap.tooltip(
                            day.date,
                            m.heatmap.weekdaysFull[dIdx],
                            formatExact(day.totalTokens, locale),
                            day.eventCount,
                          )}
                        </title>
                      </rect>
                    );
                  })}
                </g>
              ))}
            </svg>
          </div>

          {/* Bottom detail bar & color scale legend */}
          <div className="recessed-well flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
            {activeDay ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num">
                <span className="font-semibold">
                  {activeDay.date} ({m.heatmap.weekdaysFull[weekdayOf(activeDay.date)]})
                </span>
                <span style={{ color: 'var(--accent)' }} className="font-semibold">
                  {m.heatmap.totalPrefix} {formatTokens(activeDay.totalTokens)}
                  <span className="ml-1 font-normal" style={{ color: 'var(--text-muted)' }}>
                    ({formatExact(activeDay.totalTokens, locale)})
                  </span>
                </span>
                <span style={{ color: 'var(--text-secondary)' }}>
                  {m.heatmap.requests(formatExact(activeDay.eventCount, locale))}
                </span>
                {activeDay.totalTokens > 0 && (
                  <span style={{ color: 'var(--text-secondary)' }}>
                    In {formatTokens(activeDay.inputTokens)} · Out{' '}
                    {formatTokens(activeDay.outputTokens)} · Cache{' '}
                    {formatTokens(activeDay.cacheReadTokens + activeDay.cacheWriteTokens)}
                  </span>
                )}
              </div>
            ) : (
              <span style={{ color: 'var(--text-secondary)' }}>{m.heatmap.hoverHint}</span>
            )}

            <div className="flex items-center gap-1.5 shrink-0" style={{ color: 'var(--text-muted)' }}>
              <span>{m.heatmap.less}</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  className="inline-block h-3 w-3 rounded-[3px]"
                  style={{
                    backgroundColor: `var(--heat-${lvl})`,
                    border: '1px solid rgba(128,128,128,0.18)',
                  }}
                />
              ))}
              <span>{m.heatmap.more}</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
