import { useMemo, useState } from 'react';
import type { HeatmapDay, HeatmapResponse } from '@token-meter/shared';
import { Flame } from 'lucide-react';
import { formatExact, formatTokens } from '../format.js';
import { useI18n } from '../i18n.js';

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
        // Skip crowding the very first label if a new month starts 1-2 columns later
        if (labels.length === 0 || weekIndex - labels[labels.length - 1].weekIndex >= 2) {
          labels.push({ weekIndex, label: m.heatmap.monthLabel(yearNum, monthZero) });
        }
        lastMonth = monthKey;
      }
    });

    return { weeks: weekCols, monthLabels: labels };
  }, [heatmap, m]);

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
    <section className="card-surface p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="m-0 text-base font-semibold">{m.heatmap.title}</h2>
            {heatmap && heatmap.currentStreak > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.14)',
                  color: '#10b981',
                }}
              >
                <Flame className="h-3 w-3" aria-hidden="true" />
                {m.heatmap.streak(heatmap.currentStreak)}
              </span>
            )}
          </div>
          <p className="m-0 mt-1 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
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
          className="inline-flex rounded-lg p-1"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            border: '1px solid var(--border-subtle)',
          }}
          role="group"
          aria-label={m.heatmap.rangeAriaLabel}
        >
          {dayRangeOptions.map((opt) => (
            <button
              key={opt.days}
              type="button"
              onClick={() => {
                setPinnedDay(null);
                setHoveredDay(null);
                onDaysChange(opt.days);
              }}
              className="rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
              style={{
                backgroundColor: days === opt.days ? 'var(--bg-card)' : 'transparent',
                color: days === opt.days ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {weeks.length === 0 ? (
        <div
          className="flex h-36 items-center justify-center rounded-xl text-sm"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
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
              {monthLabels.map((m) => (
                <text
                  key={`${m.weekIndex}-${m.label}`}
                  x={leftAxisWidth + m.weekIndex * colStep}
                  y={12}
                  fontSize={11}
                  fill="var(--text-secondary)"
                >
                  {m.label}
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

              {/* Day cells */}
              {weeks.map((col, wIdx) =>
                col.map((day, dIdx) => {
                  if (!day) return null;
                  const x = leftAxisWidth + wIdx * colStep;
                  const y = topAxisHeight + dIdx * colStep;
                  const isFocused =
                    hoveredDay?.date === day.date || pinnedDay?.date === day.date;

                  return (
                    <rect
                      key={day.date}
                      x={x}
                      y={y}
                      width={cellSize}
                      height={cellSize}
                      rx={3}
                      fill={`var(--heat-${day.level})`}
                      stroke={isFocused ? 'var(--text-primary)' : 'rgba(128,128,128,0.12)'}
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
                }),
              )}
            </svg>
          </div>

          {/* Bottom detail bar & color scale legend */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {activeDay ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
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
