import { Fragment, useId, useState } from 'react';
import type { BreakdownRow } from '@token-meter/shared';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight } from 'lucide-react';
import {
  formatEffortLabel,
  formatExact,
  formatExactUsd,
  formatPercent,
  formatTokens,
  formatUsd,
  toolDisplayName,
} from '../format.js';
import { useI18n } from '../i18n.js';
import { ModelLogo, ToolLogo } from './BrandLogo.js';

type SortField =
  | 'totalTokens'
  | 'estimatedCostUsd'
  | 'inputTokens'
  | 'outputTokens'
  | 'cacheReadTokens'
  | 'cacheWriteTokens'
  | 'eventCount';

interface BreakdownTableProps {
  title: string;
  subtitle: string;
  rows: BreakdownRow[];
  kind: 'model' | 'tool';
  selectedKey?: string;
  onSelectKey: (key: string | undefined) => void;
}

function BreakdownTable({
  title,
  subtitle,
  rows,
  kind,
  selectedKey,
  onSelectKey,
}: BreakdownTableProps) {
  const { locale, m } = useI18n();
  const headingId = useId();
  const [sortBy, setSortBy] = useState<SortField>('totalTokens');
  const [sortDesc, setSortDesc] = useState(true);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

  const sorted = [...rows].sort((a, b) => {
    const diff = a[sortBy] - b[sortBy];
    return sortDesc ? -diff : diff;
  });

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDesc((prev) => !prev);
    } else {
      setSortBy(field);
      setSortDesc(true);
    }
  };

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const SortHeader = ({ field, label }: { field: SortField; label: string }) => {
    const active = sortBy === field;
    return (
      <th aria-sort={active ? (sortDesc ? 'descending' : 'ascending') : 'none'}>
        <button
          type="button"
          onClick={() => handleSort(field)}
          className="inline-flex items-center gap-1 font-semibold cursor-pointer bg-transparent border-0 p-0 text-inherit"
          style={active ? { color: 'var(--accent)' } : undefined}
        >
          <span>{label}</span>
          {active &&
            (sortDesc ? (
              <ArrowDown className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ArrowUp className="h-3 w-3" aria-hidden="true" />
            ))}
        </button>
      </th>
    );
  };

  return (
    <div className="card-surface p-5">
      <div className="mb-3">
        <h2 id={headingId} className="m-0 text-base font-semibold">
          {title}
        </h2>
        <p className="m-0 mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
          {subtitle}
        </p>
      </div>

      {rows.length === 0 ? (
        <div
          className="recessed-well p-6 text-center text-sm"
          style={{ color: 'var(--text-secondary)' }}
        >
          {m.breakdown.empty}
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-labelledby={headingId} className="table-wrapper">
          <table className="tm-table">
            <thead>
              <tr>
                <th>{kind === 'model' ? m.breakdown.colModel : m.breakdown.colTool}</th>
                <SortHeader field="inputTokens" label={m.breakdown.colInput} />
                <SortHeader field="outputTokens" label={m.breakdown.colOutput} />
                <SortHeader field="cacheReadTokens" label={m.breakdown.colCacheRead} />
                <SortHeader field="cacheWriteTokens" label={m.breakdown.colCacheWrite} />
                <SortHeader field="totalTokens" label={m.breakdown.colTotal} />
                <SortHeader field="estimatedCostUsd" label={m.breakdown.colCost} />
                <th>{m.breakdown.colCacheHit}</th>
                <th>{m.breakdown.colShare}</th>
                <SortHeader field="eventCount" label={m.breakdown.colRequests} />
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => {
                const isSelected = selectedKey === row.key;
                const display = kind === 'tool' ? toolDisplayName(row.key, locale) : row.label;
                const efforts = row.efforts ?? [];
                const canExpand =
                  kind === 'model' &&
                  (efforts.length > 1 ||
                    (efforts.length === 1 && efforts[0].effort !== 'default'));
                const isExpanded = expandedKeys.has(row.key);

                return (
                  <Fragment key={row.key}>
                    <tr
                      onClick={() => onSelectKey(isSelected ? undefined : row.key)}
                      className="cursor-pointer"
                      style={
                        isSelected
                          ? { outline: '2px solid var(--accent)', outlineOffset: '-2px' }
                          : undefined
                      }
                    >
                      <th>
                        <div className="flex items-center gap-1.5">
                          {canExpand ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(row.key);
                              }}
                              className="inline-flex h-5 w-5 items-center justify-center rounded border-0 bg-transparent cursor-pointer p-0 text-inherit hover:bg-slate-500/15"
                              aria-label={
                                isExpanded
                                  ? m.breakdown.collapseEffortAria(display)
                                  : m.breakdown.expandEffortAria(display)
                              }
                              aria-expanded={isExpanded}
                              title={m.breakdown.expandEffortTitle}
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          ) : (
                            kind === 'model' && <span className="inline-block w-5 shrink-0" />
                          )}
                          {kind === 'model' ? (
                            <ModelLogo provider={row.provider} model={row.key} size={20} />
                          ) : (
                            <ToolLogo tool={row.key} size={20} />
                          )}
                          <span
                            className="text-xs sm:text-sm font-semibold"
                            title={row.rawModels?.join(', ')}
                          >
                            {display}
                          </span>
                          {kind === 'model' && row.provider && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-normal uppercase"
                              style={{
                                backgroundColor: 'var(--bg-subtle)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {row.provider}
                            </span>
                          )}
                          {canExpand && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-normal"
                              style={{
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent)',
                              }}
                            >
                              {efforts.length > 1
                                ? m.breakdown.effortCount(efforts.length)
                                : formatEffortLabel(efforts[0].effort, efforts[0].label, locale)}
                            </span>
                          )}
                        </div>
                      </th>
                      <td data-label={m.breakdown.colInput} className="font-mono-num" title={formatExact(row.inputTokens, locale)}>
                        {formatTokens(row.inputTokens)}
                      </td>
                      <td data-label={m.breakdown.colOutput} className="font-mono-num" title={formatExact(row.outputTokens, locale)}>
                        {formatTokens(row.outputTokens)}
                      </td>
                      <td
                        data-label={m.breakdown.colCacheRead}
                        className="font-mono-num"
                        title={formatExact(row.cacheReadTokens, locale)}
                      >
                        {formatTokens(row.cacheReadTokens)}
                      </td>
                      <td
                        data-label={m.breakdown.colCacheWrite}
                        className="font-mono-num"
                        title={formatExact(row.cacheWriteTokens, locale)}
                      >
                        {formatTokens(row.cacheWriteTokens)}
                      </td>
                      <td
                        data-label={m.breakdown.colTotal}
                        className="font-mono-num font-semibold"
                        title={formatExact(row.totalTokens, locale)}
                      >
                        {formatTokens(row.totalTokens)}
                      </td>
                      <td
                        data-label={m.breakdown.colCost}
                        className="font-mono-num font-medium"
                        style={{ color: 'var(--cost-accent)' }}
                        title={formatExactUsd(row.estimatedCostUsd)}
                      >
                        {formatUsd(row.estimatedCostUsd)}
                      </td>
                      <td data-label={m.breakdown.colCacheHit} className="font-mono-num">
                        {formatPercent(row.cacheHitRate)}
                      </td>
                      <td data-label={m.breakdown.colShare} className="font-mono-num">
                        <div className="inline-flex items-center gap-2">
                          <span className="share-bar-track hidden sm:inline-block" aria-hidden="true">
                            <span
                              className="share-bar-fill block"
                              style={{ width: `${Math.max(0, Math.min(100, row.sharePercent))}%` }}
                            />
                          </span>
                          <span>{formatPercent(row.sharePercent)}</span>
                        </div>
                      </td>
                      <td data-label={m.breakdown.colRequests} className="font-mono-num">
                        {formatExact(row.eventCount, locale)}
                      </td>
                    </tr>

                    {canExpand &&
                      isExpanded &&
                      efforts.map((eff) => (
                        <tr
                          key={`${row.key}::${eff.effort}`}
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            fontSize: '0.8rem',
                          }}
                        >
                          <th style={{ backgroundColor: 'var(--bg-subtle)' }}>
                            <div
                              className="flex items-center gap-2 pl-6 font-normal"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <span>
                                {m.breakdown.effortRowPrefix(
                                  formatEffortLabel(eff.effort, eff.label, locale),
                                )}
                              </span>
                            </div>
                          </th>
                          <td data-label={m.breakdown.colInput} className="font-mono-num">
                            {formatTokens(eff.inputTokens)}
                          </td>
                          <td data-label={m.breakdown.colOutput} className="font-mono-num">
                            {formatTokens(eff.outputTokens)}
                          </td>
                          <td data-label={m.breakdown.colCacheRead} className="font-mono-num">
                            {formatTokens(eff.cacheReadTokens)}
                          </td>
                          <td data-label={m.breakdown.colCacheWrite} className="font-mono-num">
                            {formatTokens(eff.cacheWriteTokens)}
                          </td>
                          <td data-label={m.breakdown.colTotal} className="font-mono-num font-medium">
                            {formatTokens(eff.totalTokens)}
                          </td>
                          <td
                            data-label={m.breakdown.colCost}
                            className="font-mono-num"
                            style={{ color: 'var(--cost-accent)' }}
                          >
                            {formatUsd(eff.estimatedCostUsd)}
                          </td>
                          <td data-label={m.breakdown.colCacheHit} className="font-mono-num">
                            —
                          </td>
                          <td data-label={m.breakdown.colShare} className="font-mono-num">
                            {formatPercent(eff.sharePercent)}
                          </td>
                          <td data-label={m.breakdown.colRequests} className="font-mono-num">
                            {formatExact(eff.eventCount, locale)}
                          </td>
                        </tr>
                      ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface BreakdownTablesProps {
  models: BreakdownRow[];
  tools: BreakdownRow[];
  selectedModel?: string;
  selectedTool?: string;
  onSelectModel: (model: string | undefined) => void;
  onSelectTool: (tool: string | undefined) => void;
}

export function BreakdownTables({
  models,
  tools,
  selectedModel,
  selectedTool,
  onSelectModel,
  onSelectTool,
}: BreakdownTablesProps) {
  const { m } = useI18n();
  return (
    <section className="grid grid-cols-1 gap-5">
      <BreakdownTable
        title={m.breakdown.modelsTitle}
        subtitle={m.breakdown.modelsSubtitle}
        rows={models}
        kind="model"
        selectedKey={selectedModel}
        onSelectKey={onSelectModel}
      />
      <BreakdownTable
        title={m.breakdown.toolsTitle}
        subtitle={m.breakdown.toolsSubtitle}
        rows={tools}
        kind="tool"
        selectedKey={selectedTool}
        onSelectKey={onSelectTool}
      />
    </section>
  );
}
