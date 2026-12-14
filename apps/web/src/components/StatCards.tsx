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

interface StatCardsProps {
  overview: OverviewResponse | null;
}

export function StatCards({ overview }: StatCardsProps) {
  const { locale, m } = useI18n();
  const t = overview?.totals ?? {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    totalTokens: 0,
    eventCount: 0,
    estimatedCostUsd: 0,
  };

  const pct = (part: number) =>
    t.totalTokens > 0 ? formatPercent((part / t.totalTokens) * 100) : '0.0%';

  const avgPerMillion =
    t.totalTokens > 0 ? (t.estimatedCostUsd / t.totalTokens) * 1_000_000 : 0;

  const cards = [
    {
      id: 'total',
      label: m.stats.totalTokens,
      value: formatTokens(t.totalTokens),
      exact: `${formatExact(t.totalTokens, locale)} tokens`,
      sub: m.stats.eventsAndDevicesSub(
        formatExact(t.eventCount, locale),
        overview?.activeDeviceCount ?? 0,
        overview?.deviceCount ?? 0,
      ),
      icon: Layers,
      accent: 'var(--accent)',
    },
    {
      id: 'cost',
      label: m.stats.estimatedCost,
      value: formatUsd(t.estimatedCostUsd),
      exact: `${formatExactUsd(t.estimatedCostUsd)} · ${m.stats.avgPricePerMillion(formatUsd(avgPerMillion))}`,
      sub: m.stats.costNoteSub,
      icon: DollarSign,
      accent: '#10b981',
    },
    {
      id: 'input',
      label: m.stats.inputTokens,
      value: formatTokens(t.inputTokens),
      exact: `${formatExact(t.inputTokens, locale)} tokens`,
      sub: m.stats.shareOfTotal(pct(t.inputTokens)),
      icon: ArrowDownToLine,
      accent: 'var(--tok-input)',
    },
    {
      id: 'output',
      label: m.stats.outputTokens,
      value: formatTokens(t.outputTokens),
      exact: `${formatExact(t.outputTokens, locale)} tokens`,
      sub: m.stats.shareOfTotal(pct(t.outputTokens)),
      icon: ArrowUpFromLine,
      accent: 'var(--tok-output)',
    },
    {
      id: 'cacheRead',
      label: m.stats.cacheRead,
      value: formatTokens(t.cacheReadTokens),
      exact: `${formatExact(t.cacheReadTokens, locale)} tokens`,
      sub: m.stats.cacheHitRate(formatPercent(overview?.cacheHitRate ?? 0)),
      icon: DatabaseZap,
      accent: 'var(--tok-cache-read)',
    },
    {
      id: 'cacheWrite',
      label: m.stats.cacheWrite,
      value: formatTokens(t.cacheWriteTokens),
      exact: `${formatExact(t.cacheWriteTokens, locale)} tokens`,
      sub: m.stats.modelsAndToolsSub(overview?.modelCount ?? 0, overview?.toolCount ?? 0),
      icon: PenLine,
      accent: 'var(--tok-cache-write)',
    },
  ];

  return (
    <section
      aria-label={m.stats.sectionAriaLabel}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div key={card.id} className="card-surface p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {card.label}
              </span>
              <span
                className="flex h-7 w-7 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: card.accent,
                }}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>

            <div>
              <div
                className="tabular-nums text-2xl font-bold tracking-tight"
                title={card.exact}
              >
                {card.value}
              </div>
              <div
                className="tabular-nums text-xs mt-0.5 truncate"
                style={{ color: 'var(--text-muted)' }}
                title={card.exact}
              >
                {card.exact}
              </div>
            </div>

            <div
              className="tabular-nums text-xs pt-2 flex items-center gap-1"
              style={{
                color: 'var(--text-secondary)',
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              {card.id === 'cacheWrite' && <Cpu className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />}
              <span className="truncate">{card.sub}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}
