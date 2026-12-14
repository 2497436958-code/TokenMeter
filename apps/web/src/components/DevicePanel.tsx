import type { DeviceWithStats } from '@token-meter/shared';
import { Laptop, Monitor, Server, Terminal } from 'lucide-react';
import {
  deviceColor,
  formatExact,
  formatPercent,
  formatRelativeTime,
  formatTokens,
  formatUsd,
  osDisplayName,
  toolDisplayName,
} from '../format.js';
import { useI18n } from '../i18n.js';
import { ModelLogo, ToolLogo } from './BrandLogo.js';

interface DevicePanelProps {
  devices: DeviceWithStats[];
  selectedDeviceId?: string;
  onSelectDevice: (deviceId: string | undefined) => void;
  onManageDevices: () => void;
}

function OsIcon({ os }: { os: string | null }) {
  const norm = (os || '').toLowerCase();
  if (norm === 'darwin') return <Laptop className="h-4 w-4" aria-hidden="true" />;
  if (norm === 'linux') return <Server className="h-4 w-4" aria-hidden="true" />;
  if (norm === 'win32') return <Monitor className="h-4 w-4" aria-hidden="true" />;
  return <Terminal className="h-4 w-4" aria-hidden="true" />;
}

export function DevicePanel({
  devices,
  selectedDeviceId,
  onSelectDevice,
  onManageDevices,
}: DevicePanelProps) {
  const { locale, m } = useI18n();
  const totalAcrossDevices = devices.reduce((sum, d) => sum + d.stats.totalTokens, 0);

  return (
    <section className="card-surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-base font-semibold">{m.devicePanel.title}</h2>
          <p className="m-0 mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {m.devicePanel.subtitle}
          </p>
        </div>
        <button type="button" onClick={onManageDevices} className="btn-secondary text-xs">
          {m.devicePanel.manageBtn}
        </button>
      </div>

      {devices.length === 0 ? (
        <div
          className="rounded-xl p-6 text-center text-sm"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
        >
          {m.devicePanel.empty}
        </div>
      ) : (
        <>
          {/* Proportion Bar */}
          {totalAcrossDevices > 0 && (
            <div className="mb-5">
              <div
                className="flex h-3 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
                aria-label={m.devicePanel.shareBarAriaLabel}
              >
                {devices
                  .filter((d) => d.stats.totalTokens > 0)
                  .map((dev, idx) => (
                    <div
                      key={dev.id}
                      style={{
                        width: `${Math.max(1.5, dev.sharePercent)}%`,
                        backgroundColor: deviceColor(idx),
                      }}
                      title={`${dev.name}: ${formatTokens(dev.stats.totalTokens)} (${formatPercent(dev.sharePercent)})`}
                    />
                  ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                {devices.map((dev, idx) => (
                  <span key={dev.id} className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: deviceColor(idx) }}
                    />
                    <span>{dev.name}</span>
                    <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {formatPercent(dev.sharePercent)}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Device Cards */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {devices.map((dev, idx) => {
              const isSelected = selectedDeviceId === dev.id;
              const status = formatRelativeTime(dev.lastSeenAt, locale);
              const total = dev.stats.totalTokens;
              const inPct = total > 0 ? (dev.stats.inputTokens / total) * 100 : 0;
              const outPct = total > 0 ? (dev.stats.outputTokens / total) * 100 : 0;
              const crPct = total > 0 ? (dev.stats.cacheReadTokens / total) * 100 : 0;
              const cwPct = total > 0 ? (dev.stats.cacheWriteTokens / total) * 100 : 0;

              return (
                <button
                  key={dev.id}
                  type="button"
                  onClick={() => onSelectDevice(isSelected ? undefined : dev.id)}
                  className="text-left rounded-xl p-4 transition-all cursor-pointer"
                  style={{
                    backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    border: isSelected
                      ? '1px solid var(--accent)'
                      : '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: deviceColor(idx) }}
                      >
                        <OsIcon os={dev.os} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm truncate">{dev.name}</span>
                        </div>
                        <div
                          className="text-xs truncate"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {osDisplayName(dev.os, locale)}
                          {dev.hostname ? ` · ${dev.hostname}` : ''}
                        </div>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-xs shrink-0">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: status.online ? '#10b981' : 'var(--text-muted)',
                        }}
                      />
                      <span style={{ color: 'var(--text-secondary)' }}>{status.text}</span>
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between">
                    <div>
                      <span
                        className="tabular-nums text-xl font-bold"
                        title={`${formatExact(total, locale)} tokens`}
                      >
                        {formatTokens(total)}
                      </span>
                      <span className="ml-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        ({formatPercent(dev.sharePercent)})
                      </span>
                    </div>
                    <span className="tabular-nums text-xs font-medium" style={{ color: '#10b981' }}>
                      {formatUsd(dev.stats.estimatedCostUsd)}
                    </span>
                  </div>

                  <div className="mt-0.5 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    <span className="tabular-nums">
                      {m.devicePanel.requests(formatExact(dev.stats.eventCount, locale))}
                    </span>
                  </div>

                  {/* Mini Token Type Split */}
                  <div
                    className="mt-2.5 flex h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-card)' }}
                  >
                    <div style={{ width: `${inPct}%`, backgroundColor: 'var(--tok-input)' }} />
                    <div style={{ width: `${outPct}%`, backgroundColor: 'var(--tok-output)' }} />
                    <div style={{ width: `${crPct}%`, backgroundColor: 'var(--tok-cache-read)' }} />
                    <div style={{ width: `${cwPct}%`, backgroundColor: 'var(--tok-cache-write)' }} />
                  </div>

                  <div
                    className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <span>In {formatTokens(dev.stats.inputTokens)}</span>
                    <span>·</span>
                    <span>Out {formatTokens(dev.stats.outputTokens)}</span>
                    <span>·</span>
                    <span>Cache {formatTokens(dev.stats.cacheReadTokens + dev.stats.cacheWriteTokens)}</span>
                  </div>

                  {(dev.tools.length > 0 || dev.topModels.length > 0) && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {dev.tools.slice(0, 3).map((tool) => (
                        <span
                          key={tool}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]"
                          style={{
                            backgroundColor: 'var(--bg-card)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <ToolLogo tool={tool} size={14} />
                          <span>{toolDisplayName(tool, locale)}</span>
                        </span>
                      ))}
                      {dev.topModels.slice(0, 2).map((m) => (
                        <span
                          key={m}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]"
                          style={{
                            backgroundColor: 'var(--bg-card)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <ModelLogo model={m} size={14} />
                          <span>{m}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
