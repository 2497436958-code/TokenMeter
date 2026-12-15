import { useCallback, useEffect, useRef, useState } from 'react';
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
import { gsap, MOTION, useGSAP } from './motion.js';

type ActiveTab = 'overview' | 'breakdown' | 'devices' | 'events';

function BrandMark() {
  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
      style={{
        background: 'linear-gradient(145deg, var(--accent), color-mix(in srgb, var(--accent) 72%, #0f172a))',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22), 0 2px 6px rgba(14, 116, 144, 0.24)',
      }}
      aria-hidden="true"
    >
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <rect x="3" y="10" width="3.5" height="7" rx="1" fill="#ffffff" opacity="0.88" />
        <rect x="8.25" y="6.5" width="3.5" height="10.5" rx="1" fill="#ffffff" opacity="0.96" />
        <rect x="13.5" y="3" width="3.5" height="14" rx="1" fill="#ffffff" />
        <rect x="13.5" y="3" width="3.5" height="3" rx="1" fill="#34d399" />
      </svg>
    </span>
  );
}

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

  const appRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const navIndicatorRef = useRef<HTMLSpanElement>(null);
  const navBtnRefs = useRef<Partial<Record<ActiveTab, HTMLButtonElement | null>>>({});
  const tabPanelRef = useRef<HTMLDivElement>(null);
  const syncNoticeRef = useRef<HTMLDivElement>(null);
  const isFirstTabRender = useRef(true);
  const loadFailedRef = useRef(m.app.loadFailed);
  loadFailedRef.current = m.app.loadFailed;
  const prevLocaleRef = useRef(locale);
  const indicatorInitializedRef = useRef(false);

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
      setError(err instanceof Error ? err.message : loadFailedRef.current);
    } finally {
      setLoading(false);
    }
  }, [range, customFrom, customTo, heatmapDays, deviceId, tool, model, page]);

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

  // Orchestrated initial shell entrance
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add({ reduceMotion: '(prefers-reduced-motion: reduce)' }, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.from('.tm-boot-stage', {
          opacity: 0,
          y: 10,
          duration: MOTION.base,
          stagger: 0.055,
          ease: MOTION.easeOut,
          clearProps: 'transform,opacity',
        });
      });
    },
    { scope: appRef },
  );

  // Sliding active tab indicator (synced across tab switches, locale changes, font swap & resizes)
  useGSAP(
    () => {
      const indicator = navIndicatorRef.current;
      const activeBtn = navBtnRefs.current[tab];
      if (!indicator || !activeBtn) return;

      const localeChanged = prevLocaleRef.current !== locale;
      prevLocaleRef.current = locale;

      const updatePosition = (instant: boolean) => {
        const x = activeBtn.offsetLeft;
        const y = activeBtn.offsetTop;
        const width = activeBtn.offsetWidth;
        const height = activeBtn.offsetHeight;
        if (width <= 0 || height <= 0) return;

        if (instant || !indicatorInitializedRef.current) {
          gsap.killTweensOf(indicator);
          gsap.set(indicator, { x, y, width, height, opacity: 1 });
          indicatorInitializedRef.current = true;
          return;
        }

        gsap.to(indicator, {
          x,
          y,
          width,
          height,
          opacity: 1,
          duration: 0.24,
          ease: MOTION.easeOut,
          overwrite: 'auto',
        });
      };

      const mm = gsap.matchMedia();
      mm.add({ reduceMotion: '(prefers-reduced-motion: reduce)' }, (context) => {
        const reduceMotion = Boolean(context.conditions?.reduceMotion);
        updatePosition(reduceMotion || localeChanged);
      });

      let rafId = 0;
      if (localeChanged) {
        rafId = requestAnimationFrame(() => updatePosition(true));
      }

      let disposed = false;
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        void document.fonts.ready.then(() => {
          if (!disposed) updatePosition(true);
        });
      }

      const ro =
        typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => updatePosition(true))
          : null;
      if (ro) {
        if (navRef.current) ro.observe(navRef.current);
        ro.observe(activeBtn);
      }

      return () => {
        disposed = true;
        if (rafId) cancelAnimationFrame(rafId);
        ro?.disconnect();
      };
    },
    { scope: navRef, dependencies: [tab, locale] },
  );

  // Tab switch crossfade
  useGSAP(
    () => {
      if (isFirstTabRender.current) {
        isFirstTabRender.current = false;
        return;
      }
      const panel = tabPanelRef.current;
      if (!panel) return;
      const mm = gsap.matchMedia();
      mm.add({ reduceMotion: '(prefers-reduced-motion: reduce)' }, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.fromTo(
          panel,
          { opacity: 0, y: 6 },
          {
            opacity: 1,
            y: 0,
            duration: 0.22,
            ease: MOTION.easeSnappy,
            overwrite: 'auto',
            clearProps: 'transform,opacity',
          },
        );
      });
    },
    { scope: appRef, dependencies: [tab] },
  );

  // Sync notice toast reveal
  useGSAP(
    () => {
      if (!syncNotice || !syncNoticeRef.current) return;
      const mm = gsap.matchMedia();
      mm.add({ reduceMotion: '(prefers-reduced-motion: reduce)' }, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.fromTo(
          syncNoticeRef.current,
          { opacity: 0, y: -6 },
          {
            opacity: 1,
            y: 0,
            duration: 0.22,
            ease: MOTION.easeOut,
            clearProps: 'transform,opacity',
          },
        );
      });
    },
    { scope: appRef, dependencies: [syncNotice] },
  );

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
    <div ref={appRef} className="min-h-dvh flex flex-col">
      <a href="#main-content" className="skip-link">
        {locale === 'zh' ? '跳到主内容' : 'Skip to main content'}
      </a>

      {/* Header */}
      <header
        className="sticky top-0 z-20 backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-card) 86%, transparent)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <BrandMark />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="m-0 text-base font-bold leading-tight tracking-tight">TokenMeter</h1>
                {desktopStatus?.isDesktop && (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--cost-soft)',
                      color: 'var(--cost-accent)',
                    }}
                  >
                    <span
                      className="tm-live-dot h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--cost-accent)' }}
                    />
                    {m.header.desktopBadge}
                  </span>
                )}
              </div>
              <p
                className="m-0 text-xs truncate max-w-[180px] xl:max-w-none hidden sm:block"
                style={{ color: 'var(--text-secondary)' }}
              >
                {m.header.subtitle}
              </p>
            </div>
          </div>

          <nav
            ref={navRef}
            aria-label={m.header.navAriaLabel}
            className="recessed-well relative flex flex-wrap sm:flex-nowrap items-center gap-0.5 p-1 max-w-full lg:shrink-0"
          >
            <span
              ref={navIndicatorRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 rounded-[7px] opacity-0"
              style={{
                backgroundColor: 'var(--bg-card)',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.14)',
              }}
            />
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    navBtnRefs.current[item.id] = el;
                  }}
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className="relative z-10 inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-[13px] font-medium cursor-pointer border-0 bg-transparent transition-colors"
                  style={{
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 max-w-full lg:shrink-0">
            <button
              type="button"
              onClick={() => {
                setQuickConnectTarget(null);
                setQuickConnectOpen(true);
              }}
              className="btn-primary text-xs whitespace-nowrap"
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
                  className="btn-secondary text-xs whitespace-nowrap"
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
                    className="btn-secondary !px-2.5"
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
              className="btn-secondary !px-2.5"
              aria-label={m.header.refreshData}
              title={m.header.refreshData}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>

            <span
              className="mx-0.5 hidden h-5 w-px sm:inline-block"
              style={{ backgroundColor: 'var(--border-subtle)' }}
              aria-hidden="true"
            />

            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-5 sm:px-6">
        {/* Filter Bar */}
        <section
          aria-label={m.filters.sectionAriaLabel}
          className="tm-boot-stage card-surface p-3 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="recessed-well inline-flex flex-wrap items-center gap-0.5 p-1"
              role="group"
              aria-label={m.filters.rangeAriaLabel}
            >
              {rangeOptions.map((opt) => {
                const active = range === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setRange(opt.key);
                      setPage(1);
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
              <button
                type="button"
                aria-pressed={range === 'custom'}
                onClick={() => setDatePickerOpen(true)}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
                style={{
                  backgroundColor: range === 'custom' ? 'var(--bg-card)' : 'transparent',
                  color: range === 'custom' ? 'var(--accent)' : 'var(--text-secondary)',
                  boxShadow: range === 'custom' ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none',
                }}
              >
                <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                <span className={range === 'custom' ? 'font-mono-num' : undefined}>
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
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  border: '1px solid color-mix(in srgb, var(--accent) 45%, transparent)',
                }}
              >
                <ModelLogo model={model} size={14} />
                <span>
                  {m.filters.modelChipPrefix}: {normalizeModelIdentity(model).displayName}
                </span>
                <button
                  type="button"
                  onClick={() => setModel(undefined)}
                  className="bg-transparent border-0 p-0.5 cursor-pointer text-inherit flex items-center rounded hover:opacity-80"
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
              className="btn-secondary text-xs !py-1.5"
            >
              {m.filters.clearFilters}
            </button>
          )}
        </section>

        {syncNotice && (
          <div
            ref={syncNoticeRef}
            role="status"
            aria-live="polite"
            className="rounded-xl px-4 py-2.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--cost-soft)',
              color: 'var(--cost-accent)',
              border: '1px solid color-mix(in srgb, var(--cost-accent) 28%, transparent)',
            }}
          >
            {syncNotice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl px-4 py-3 text-sm font-medium"
            style={{
              backgroundColor: 'var(--danger-soft)',
              color: 'var(--danger)',
              border: '1px solid color-mix(in srgb, var(--danger) 28%, transparent)',
            }}
          >
            {error}
          </div>
        )}

        {showEmptyWelcome && tab === 'overview' && (
          <section className="tm-boot-stage card-surface p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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

        <div className="tm-boot-stage">
          <StatCards overview={overview} />
        </div>

        <div ref={tabPanelRef} className="tm-boot-stage">
          {tab === 'overview' && (
            <div className="space-y-4">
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
                onSelectModel={(mKey) => {
                  setModel(mKey);
                  setPage(1);
                }}
                onSelectTool={(tKey) => {
                  setTool(tKey);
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
              onSelectModel={(mKey) => {
                setModel(mKey);
                setPage(1);
              }}
              onSelectTool={(tKey) => {
                setTool(tKey);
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
        </div>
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
