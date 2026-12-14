import { useCallback, useEffect, useState } from 'react';
import {
  normalizeModelIdentity,
  type BreakdownRow,
  type DesktopStatus,
  type DeviceRecord,
  type DeviceWithStats,
  type HeatmapResponse,
  type OverviewResponse,
  type PaginatedEventsResponse,
  type TimeRangeKey,
  type TimeSeriesResponse,
} from '@token-meter/shared';
import {
  Activity,
  BarChart3,
  CalendarRange,
  FolderOpen,
  Laptop,
  Link2,
  ListTree,
  RefreshCw,
  RotateCw,
  X,
} from 'lucide-react';
import { api, type FilterParams } from './api.js';
import { BreakdownTables } from './components/BreakdownTables.js';
import { ModelLogo } from './components/BrandLogo.js';
import { CalendarHeatmap, type HeatmapDaysOption } from './components/CalendarHeatmap.js';
import { DateRangePickerModal } from './components/DateRangePickerModal.js';
import { DeviceManager } from './components/DeviceManager.js';
import { DevicePanel } from './components/DevicePanel.js';
import { EventsTable } from './components/EventsTable.js';
import { LanguageToggle } from './components/LanguageToggle.js';
import { QuickConnectModal } from './components/QuickConnectModal.js';
import { StatCards } from './components/StatCards.js';
import { ThemeToggle } from './components/ThemeToggle.js';
import { TrendChart } from './components/TrendChart.js';
import { toolDisplayName } from './format.js';
import { useI18n } from './i18n.js';

type ActiveTab = 'overview' | 'breakdown' | 'devices' | 'events';

function formatCustomSpan(fallbackLabel: string, fromIso?: string, toIso?: string): string {
  if (!fromIso || !toIso) return fallbackLabel;
  const fmt = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${m}-${day} ${hh}:${mm}`;
  };
  return `${fmt(fromIso)} ~ ${fmt(toIso)}`;
}

export function App() {
  const { locale, m } = useI18n();
  const [tab, setTab] = useState<ActiveTab>('overview');
  const [range, setRange] = useState<TimeRangeKey>('7d');
  const [customFrom, setCustomFrom] = useState<string | undefined>(undefined);
  const [customTo, setCustomTo] = useState<string | undefined>(undefined);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [heatmapDays, setHeatmapDays] = useState<HeatmapDaysOption>(365);
  const [deviceId, setDeviceId] = useState<string | undefined>(undefined);
  const [tool, setTool] = useState<string | undefined>(undefined);
  const [model, setModel] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(1);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [series, setSeries] = useState<TimeSeriesResponse | null>(null);
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [allDevices, setAllDevices] = useState<DeviceRecord[]>([]);
  const [allTools, setAllTools] = useState<BreakdownRow[]>([]);
  const [devices, setDevices] = useState<DeviceWithStats[]>([]);
  const [models, setModels] = useState<BreakdownRow[]>([]);
  const [tools, setTools] = useState<BreakdownRow[]>([]);
  const [events, setEvents] = useState<PaginatedEventsResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [syncingLocal, setSyncingLocal] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [desktopStatus, setDesktopStatus] = useState<DesktopStatus | null>(null);
  const [quickConnectOpen, setQuickConnectOpen] = useState(false);
  const [quickConnectTarget, setQuickConnectTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filters: FilterParams = {
    range,
    from: customFrom,
    to: customTo,
    deviceId,
    tool,
    model,
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const activeFilters: FilterParams = {
      range,
      from: customFrom,
      to: customTo,
      deviceId,
      tool,
      model,
    };
    try {
      const [ov, ts, hm, devList, fullTools, devs, mdls, tls, evs] = await Promise.all([
        api.getOverview(activeFilters),
        api.getTimeSeries(activeFilters),
        api.getHeatmap({ days: heatmapDays, deviceId, tool, model }),
        api.listDevices(),
        api.getTools({ range: 'all' }),
        api.getDeviceStats(activeFilters),
        api.getModels(activeFilters),
        api.getTools(activeFilters),
        api.getEvents(activeFilters, page, 20),
      ]);
      setOverview(ov);
      setSeries(ts);
      setHeatmap(hm);
      setAllDevices(devList);
      setAllTools(fullTools);
      setDevices(devs);
      setModels(mdls);
      setTools(tls);
      setEvents(evs);
    } catch (err) {
      setError(err instanceof Error ? err.message : m.app.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [range, customFrom, customTo, heatmapDays, deviceId, tool, model, page, m]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    api
      .getDesktopStatus()
      .then(setDesktopStatus)
      .catch(() => {});

    const unsubscribe = window.tokenMeterDesktop?.onSynced(() => {
      void loadAll();
    });
    return () => {
      unsubscribe?.();
    };
  }, [loadAll]);

  const handleDesktopSync = async () => {
    setSyncingLocal(true);
    setSyncNotice(null);
    try {
      const res = await api.triggerDesktopSync();
      await loadAll();
      setSyncNotice(m.app.syncNotice(res.inserted, res.updated));
      setTimeout(() => setSyncNotice(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : m.app.syncFailed);
    } finally {
      setSyncingLocal(false);
    }
  };

  const rangeOptions: Array<{ key: TimeRangeKey; label: string }> = [
    { key: 'today', label: m.filters.today },
    { key: '7d', label: m.filters.days7 },
    { key: '30d', label: m.filters.days30 },
    { key: 'all', label: m.filters.all },
  ];

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof Activity }> = [
    { id: 'overview', label: m.header.navOverview, icon: Activity },
    { id: 'breakdown', label: m.header.navBreakdown, icon: BarChart3 },
    { id: 'devices', label: m.header.navDevices, icon: Laptop },
    { id: 'events', label: m.header.navEvents, icon: ListTree },
  ];

  const hasFilters = Boolean(deviceId || tool || model);
  const showEmptyWelcome =
    !loading && overview && overview.deviceCount === 0 && overview.totals.eventCount === 0;

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Header */}
      <header
        className="sticky top-0 z-20 backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-card) 85%, transparent)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl font-bold text-white"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              TM
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="m-0 text-base font-bold leading-tight">TokenMeter</h1>
                {desktopStatus?.isDesktop && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: 'rgba(16, 185, 129, 0.14)',
                      color: '#10b981',
                    }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {m.header.desktopBadge}
                  </span>
                )}
              </div>
              <p className="m-0 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {m.header.subtitle}
              </p>
            </div>
          </div>

          <nav aria-label={m.header.navAriaLabel} className="flex flex-wrap items-center gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    border: active ? '1px solid var(--accent)' : '1px solid transparent',
                  }}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setQuickConnectTarget(null);
                setQuickConnectOpen(true);
              }}
              className="btn-primary text-xs"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.header.connectDevice}</span>
            </button>

            {desktopStatus?.isDesktop && (
              <>
                <button
                  type="button"
                  disabled={syncingLocal}
                  onClick={handleDesktopSync}
                  className="btn-secondary text-xs"
                  title={m.header.syncLocalTitle}
                >
                  <RotateCw
                    className={`h-3.5 w-3.5 ${syncingLocal ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{m.header.syncLocal}</span>
                </button>
                {window.tokenMeterDesktop && (
                  <button
                    type="button"
                    onClick={() => void window.tokenMeterDesktop?.openDataFolder()}
                    className="btn-secondary"
                    aria-label={m.header.openDataFolder}
                    title={m.header.openDataFolder}
                  >
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="btn-secondary"
              aria-label={m.header.refreshData}
              title={m.header.refreshData}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>

            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-5 sm:px-6">
        {/* Filter Bar */}
        <section
          aria-label={m.filters.sectionAriaLabel}
          className="card-surface p-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg p-1"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
              }}
              role="group"
              aria-label={m.filters.rangeAriaLabel}
            >
              {rangeOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setRange(opt.key);
                    setPage(1);
                  }}
                  className="rounded-md px-3 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
                  style={{
                    backgroundColor: range === opt.key ? 'var(--bg-card)' : 'transparent',
                    color: range === opt.key ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setDatePickerOpen(true)}
                className="inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
                style={{
                  backgroundColor: range === 'custom' ? 'var(--bg-card)' : 'transparent',
                  color: range === 'custom' ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {range === 'custom'
                    ? formatCustomSpan(m.filters.custom, customFrom, customTo)
                    : m.filters.custom}
                </span>
              </button>
            </div>

            <select
              aria-label={m.filters.deviceAriaLabel}
              value={deviceId ?? ''}
              onChange={(e) => {
                setDeviceId(e.target.value || undefined);
                setPage(1);
              }}
              className="input-field !w-auto !py-1.5 text-xs"
            >
              <option value="">{m.filters.allDevices}</option>
              {allDevices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              aria-label={m.filters.toolAriaLabel}
              value={tool ?? ''}
              onChange={(e) => {
                setTool(e.target.value || undefined);
                setPage(1);
              }}
              className="input-field !w-auto !py-1.5 text-xs"
            >
              <option value="">{m.filters.allTools}</option>
              {allTools.map((t) => (
                <option key={t.key} value={t.key}>
                  {toolDisplayName(t.key, locale)}
                </option>
              ))}
            </select>

            {model && (
              <span
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  border: '1px solid var(--accent)',
                }}
              >
                <ModelLogo model={model} size={14} />
                <span>
                  {m.filters.modelChipPrefix}: {normalizeModelIdentity(model).displayName}
                </span>
                <button
                  type="button"
                  onClick={() => setModel(undefined)}
                  className="bg-transparent border-0 p-0 cursor-pointer text-inherit flex items-center"
                  aria-label={m.filters.clearModelAriaLabel}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            )}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setDeviceId(undefined);
                setTool(undefined);
                setModel(undefined);
                setPage(1);
              }}
              className="btn-secondary text-xs !py-1"
            >
              {m.filters.clearFilters}
            </button>
          )}
        </section>

        {syncNotice && (
          <div className="rounded-xl bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-500">
            {syncNotice}
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-500">
            {error}
          </div>
        )}

        {showEmptyWelcome && tab === 'overview' && (
          <section className="card-surface p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="m-0 text-base font-semibold">{m.app.welcomeTitle}</h2>
              <p className="m-0 mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                {m.app.welcomeDesc}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setQuickConnectTarget(null);
                  setQuickConnectOpen(true);
                }}
                className="btn-primary"
              >
                {m.app.connectFirstDevice}
              </button>
            </div>
          </section>
        )}

        <StatCards overview={overview} />

        {tab === 'overview' && (
          <div className="space-y-5">
            <TrendChart series={series} />
            <CalendarHeatmap
              heatmap={heatmap}
              days={heatmapDays}
              onDaysChange={setHeatmapDays}
            />
            <DevicePanel
              devices={devices}
              selectedDeviceId={filters.deviceId}
              onSelectDevice={(id) => {
                setDeviceId(id);
                setPage(1);
              }}
              onManageDevices={() => setTab('devices')}
            />
            <BreakdownTables
              models={models}
              tools={tools}
              selectedModel={model}
              selectedTool={tool}
              onSelectModel={(m) => {
                setModel(m);
                setPage(1);
              }}
              onSelectTool={(t) => {
                setTool(t);
                setPage(1);
              }}
            />
          </div>
        )}

        {tab === 'breakdown' && (
          <BreakdownTables
            models={models}
            tools={tools}
            selectedModel={model}
            selectedTool={tool}
            onSelectModel={(m) => {
              setModel(m);
              setPage(1);
            }}
            onSelectTool={(t) => {
              setTool(t);
              setPage(1);
            }}
          />
        )}

        {tab === 'devices' && (
          <DeviceManager
            devices={devices}
            lanUrls={desktopStatus?.lanUrls}
            onQuickConnect={(dev) => {
              setQuickConnectTarget({ id: dev.id, name: dev.name });
              setQuickConnectOpen(true);
            }}
            onChanged={loadAll}
          />
        )}

        {tab === 'events' && (
          <EventsTable events={events} page={page} onPageChange={(p) => setPage(p)} />
        )}
      </main>

      <QuickConnectModal
        open={quickConnectOpen}
        onClose={() => setQuickConnectOpen(false)}
        targetDevice={quickConnectTarget}
        lanInterfaces={desktopStatus?.lanInterfaces ?? []}
        fallbackUrl={
          typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:3100'
        }
        onConnected={loadAll}
      />

      <DateRangePickerModal
        open={datePickerOpen}
        onClose={() => setDatePickerOpen(false)}
        initialFrom={customFrom}
        initialTo={customTo}
        onApply={(fromIso, toIso) => {
          setCustomFrom(fromIso);
          setCustomTo(toIso);
          setRange('custom');
          setPage(1);
        }}
      />
    </div>
  );
}

export default App;
