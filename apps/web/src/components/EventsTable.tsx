import { useId } from 'react';
import type { PaginatedEventsResponse } from '@token-meter/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  formatDateTime,
  formatEffortLabel,
  formatExact,
  formatExactUsd,
  formatTokens,
  formatUsd,
  toolDisplayName,
} from '../format.js';
import { useI18n } from '../i18n.js';
import { ModelLogo, ToolLogo } from './BrandLogo.js';

interface EventsTableProps {
  events: PaginatedEventsResponse | null;
  page: number;
  onPageChange: (nextPage: number) => void;
}

export function EventsTable({ events, page, onPageChange }: EventsTableProps) {
  const { locale, m } = useI18n();
  const headingId = useId();
  const items = events?.items ?? [];
  const total = events?.total ?? 0;
  const pageSize = events?.pageSize ?? 20;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section className="card-surface p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id={headingId} className="m-0 text-base font-semibold">
            {m.events.title}
          </h2>
          <p className="m-0 mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {m.events.subtitle(formatExact(total, locale))}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="btn-secondary !py-1 !px-2"
            aria-label={m.events.prevPageAria}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {m.events.pageStatus(page, totalPages)}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="btn-secondary !py-1 !px-2"
            aria-label={m.events.nextPageAria}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div
          className="rounded-xl p-6 text-center text-sm"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
        >
          {m.events.empty}
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-labelledby={headingId} className="table-wrapper">
          <table className="tm-table">
            <thead>
              <tr>
                <th>{m.events.colTime}</th>
                <th>{m.events.colDevice}</th>
                <th>{m.events.colTool}</th>
                <th>{m.events.colModel}</th>
                <th>{m.events.colInput}</th>
                <th>{m.events.colOutput}</th>
                <th>{m.events.colCacheRead}</th>
                <th>{m.events.colCacheWrite}</th>
                <th>{m.events.colTotal}</th>
                <th>{m.events.colCost}</th>
                <th>{m.events.colProject}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((ev) => (
                <tr key={ev.eventId}>
                  <th className="tabular-nums text-xs font-normal">{formatDateTime(ev.recordedAt, locale)}</th>
                  <td data-label={m.events.colDevice}>{ev.deviceName}</td>
                  <td data-label={m.events.colTool}>
                    <span className="inline-flex items-center gap-1.5">
                      <ToolLogo tool={ev.tool} size={16} />
                      <span>{toolDisplayName(ev.tool, locale)}</span>
                    </span>
                  </td>
                  <td data-label={m.events.colModel} className="text-xs" title={ev.model}>
                    <div className="flex items-center gap-1.5">
                      <ModelLogo provider={ev.provider} model={ev.model} size={16} />
                      <span className="font-medium">{ev.modelDisplayName || ev.model}</span>
                      {ev.thinkingEffort && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px]"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {formatEffortLabel(ev.thinkingEffort, ev.thinkingEffort, locale)}
                        </span>
                      )}
                    </div>
                  </td>
                  <td data-label={m.events.colInput} className="tabular-nums" title={formatExact(ev.inputTokens, locale)}>
                    {formatTokens(ev.inputTokens)}
                  </td>
                  <td data-label={m.events.colOutput} className="tabular-nums" title={formatExact(ev.outputTokens, locale)}>
                    {formatTokens(ev.outputTokens)}
                  </td>
                  <td
                    data-label={m.events.colCacheRead}
                    className="tabular-nums"
                    title={formatExact(ev.cacheReadTokens, locale)}
                  >
                    {formatTokens(ev.cacheReadTokens)}
                  </td>
                  <td
                    data-label={m.events.colCacheWrite}
                    className="tabular-nums"
                    title={formatExact(ev.cacheWriteTokens, locale)}
                  >
                    {formatTokens(ev.cacheWriteTokens)}
                  </td>
                  <td
                    data-label={m.events.colTotal}
                    className="tabular-nums font-semibold"
                    title={formatExact(ev.totalTokens, locale)}
                  >
                    {formatTokens(ev.totalTokens)}
                  </td>
                  <td
                    data-label={m.events.colCost}
                    className="tabular-nums"
                    style={{ color: '#10b981' }}
                    title={formatExactUsd(ev.estimatedCostUsd)}
                  >
                    {formatUsd(ev.estimatedCostUsd)}
                  </td>
                  <td data-label={m.events.colProject} style={{ color: 'var(--text-secondary)' }}>
                    {ev.project || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
