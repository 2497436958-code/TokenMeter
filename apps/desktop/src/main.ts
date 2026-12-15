import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  app,
  BrowserWindow,
  clipboard,
  ipcMain,
  Menu,
  nativeImage,
  shell,
  Tray,
} from 'electron';
import { scanAllTools, type CollectorState } from '@token-meter/collector';
import { startServer, type RunningServer } from '@token-meter/server';
import type { DesktopStatus, DesktopSyncResult } from '@token-meter/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AUTO_SYNC_INTERVAL_SEC = 30;
const startHidden = process.argv.includes('--hidden');

type DesktopLocale = 'zh' | 'en';

interface DesktopMeta {
  localDeviceId: string;
  localDeviceName: string;
  locale?: DesktopLocale;
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let server: RunningServer | null = null;
let syncTimer: NodeJS.Timeout | null = null;
let isQuitting = false;
let isSyncing = false;
let lastAutoSyncAt: string | null = null;
let localDevice: DesktopMeta | null = null;
let currentLocale: DesktopLocale = 'zh';

function formatCompactTokens(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function getAssetsDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'assets')
    : path.resolve(__dirname, '../assets');
}

function getWebDistDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'web-dist')
    : path.resolve(__dirname, '../../web/dist');
}

function getCollectorBundlePath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'collector-bundle/collector.bundle.mjs')
    : path.resolve(__dirname, '../../collector/dist/collector.bundle.mjs');
}

function loadDesktopMeta(metaPath: string): DesktopMeta | null {
  if (!fs.existsSync(metaPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Partial<DesktopMeta>;
    if (parsed.localDeviceId && parsed.localDeviceName) {
      return {
        localDeviceId: parsed.localDeviceId,
        localDeviceName: parsed.localDeviceName,
        locale: parsed.locale === 'zh' || parsed.locale === 'en' ? parsed.locale : undefined,
      };
    }
  } catch {
    return null;
  }
  return null;
}

function getWindowTitle(loc: DesktopLocale): string {
  return loc === 'en'
    ? 'TokenMeter — Multi-Device AI Token Analytics'
    : 'TokenMeter — 多设备 AI Token 统计';
}

function saveDesktopMeta(metaPath: string, meta: DesktopMeta): void {
  fs.mkdirSync(path.dirname(metaPath), { recursive: true });
  fs.writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
}

function migrateLegacyUserData(targetDir: string): void {
  const legacyDir = path.join(app.getPath('appData'), '@token-meter', 'desktop');
  if (path.resolve(legacyDir) === path.resolve(targetDir)) return;
  const targetDb = path.join(targetDir, 'token-meter.db');
  const legacyDb = path.join(legacyDir, 'token-meter.db');
  if (fs.existsSync(targetDb) || !fs.existsSync(legacyDb)) return;

  fs.mkdirSync(targetDir, { recursive: true });
  const filesToMigrate = [
    'token-meter.db',
    'token-meter.db-wal',
    'token-meter.db-shm',
    'desktop-meta.json',
    'collector-state.json',
  ];
  for (const file of filesToMigrate) {
    const src = path.join(legacyDir, file);
    const dst = path.join(targetDir, file);
    if (fs.existsSync(src) && !fs.existsSync(dst)) {
      fs.copyFileSync(src, dst);
    }
  }
}

function ensureLocalDevice(running: RunningServer, metaPath: string): DesktopMeta {
  const existingMeta = loadDesktopMeta(metaPath);
  if (existingMeta) {
    const found = running.db.getDeviceById(existingMeta.localDeviceId);
    if (found) {
      return { localDeviceId: found.id, localDeviceName: found.name };
    }
  }

  const hostLabel = os.hostname() || 'Local Device';
  const created = running.db.createDevice({
    name: `${hostLabel} (本机)`,
    hostname: os.hostname(),
    os: process.platform,
    isDemo: false,
  });

  const meta: DesktopMeta = {
    localDeviceId: created.device.id,
    localDeviceName: created.device.name,
    locale: currentLocale,
  };
  saveDesktopMeta(metaPath, meta);
  return meta;
}

function loadCollectorState(statePath: string): CollectorState {
  if (!fs.existsSync(statePath)) {
    return { version: 1, files: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Partial<CollectorState>;
    return {
      version: 1,
      files: parsed.files && typeof parsed.files === 'object' ? parsed.files : {},
      lastSyncAt: parsed.lastSyncAt,
    };
  } catch {
    return { version: 1, files: {} };
  }
}

function saveCollectorState(statePath: string, state: CollectorState): void {
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

function getDesktopStatusPayload(): DesktopStatus {
  return {
    isDesktop: true,
    port: server?.port ?? 3100,
    lanUrls: server?.lanUrls ?? [],
    lanInterfaces: server?.lanInterfaces ?? [],
    dbPath: server?.db.dbPath,
    localDeviceId: localDevice?.localDeviceId ?? null,
    localDeviceName: localDevice?.localDeviceName ?? null,
    lastAutoSyncAt,
    autoSyncIntervalSeconds: AUTO_SYNC_INTERVAL_SEC,
  };
}

function updateTrayMenu(): void {
  if (!tray || !server) return;

  const tzOffset = new Date().getTimezoneOffset();
  const todayOverview = server.db.getOverview({ range: 'today', tzOffsetMinutes: tzOffset });
  const allOverview = server.db.getOverview({ range: 'all', tzOffsetMinutes: tzOffset });
  const primaryLanUrl = server.lanUrls[0] || `http://127.0.0.1:${server.port}`;

  const todayText = formatCompactTokens(todayOverview.totals.totalTokens);
  const totalText = formatCompactTokens(allOverview.totals.totalTokens);
  const isEn = currentLocale === 'en';

  tray.setToolTip(
    isEn
      ? `TokenMeter — Today ${todayText} · Total ${totalText}`
      : `TokenMeter — 今日 ${todayText} · 总计 ${totalText}`,
  );

  const menu = Menu.buildFromTemplate([
    {
      label: isEn ? 'Open TokenMeter Window' : '打开 TokenMeter 主窗口',
      click: () => showMainWindow(),
    },
    {
      label: isEn ? 'Sync Local AI Logs Now' : '立即同步本机 AI 日志',
      click: () => {
        void runLocalSync();
      },
    },
    {
      label: isEn
        ? `Today: ${todayText} · Total: ${totalText}`
        : `今日: ${todayText} · 总计: ${totalText}`,
      enabled: false,
    },
    { type: 'separator' },
    {
      label: isEn
        ? `Copy LAN Endpoint (${primaryLanUrl})`
        : `复制局域网接入地址 (${primaryLanUrl})`,
      click: () => {
        clipboard.writeText(primaryLanUrl);
      },
    },
    {
      label: isEn ? 'Open Local Data Folder' : '打开本地数据目录',
      click: () => {
        void shell.openPath(app.getPath('userData'));
      },
    },
    ...(app.isPackaged && (process.platform === 'win32' || process.platform === 'darwin')
      ? [
          {
            label: isEn ? 'Launch at Login' : '开机自启动',
            type: 'checkbox' as const,
            checked: app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin,
            click: (menuItem: Electron.MenuItem) => {
              app.setLoginItemSettings({
                openAtLogin: menuItem.checked,
                args: ['--hidden'],
              });
              updateTrayMenu();
            },
          },
        ]
      : []),
    { type: 'separator' },
    {
      label: isEn ? 'Quit TokenMeter' : '退出 TokenMeter',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
}

async function runLocalSync(): Promise<DesktopSyncResult> {
  if (!server) {
    return {
      scannedFiles: 0,
      eventCount: 0,
      inserted: 0,
      updated: 0,
      syncedAt: new Date().toISOString(),
    };
  }

  if (isSyncing) {
    return {
      scannedFiles: 0,
      eventCount: 0,
      inserted: 0,
      updated: 0,
      syncedAt: lastAutoSyncAt || new Date().toISOString(),
    };
  }

  isSyncing = true;
  try {
    const userData = app.getPath('userData');
    const metaPath = path.join(userData, 'desktop-meta.json');
    const statePath = path.join(userData, 'collector-state.json');

    localDevice = ensureLocalDevice(server, metaPath);
    const prevState = loadCollectorState(statePath);
    const scan = scanAllTools(prevState);

    let inserted = 0;
    let updated = 0;
    if (scan.events.length > 0) {
      const res = server.db.ingestEvents(localDevice.localDeviceId, scan.events, false);
      inserted = res.inserted;
      updated = res.updated;
    }

    const syncedAt = new Date().toISOString();
    server.db.touchDeviceHeartbeat(localDevice.localDeviceId, {
      hostname: os.hostname(),
      os: process.platform,
      syncCount: scan.events.length,
      seenAt: syncedAt,
    });

    saveCollectorState(statePath, {
      version: 1,
      files: scan.nextFiles,
      lastSyncAt: syncedAt,
    });

    lastAutoSyncAt = syncedAt;
    const scannedFiles = scan.byTool.reduce((sum, t) => sum + t.scannedFiles, 0);
    const result: DesktopSyncResult = {
      scannedFiles,
      eventCount: scan.events.length,
      inserted,
      updated,
      syncedAt,
    };

    updateTrayMenu();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:synced', result);
    }

    return result;
  } finally {
    isSyncing = false;
  }
}

function showMainWindow(): void {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function createWindow(port: number, showOnCreate = true): void {
  const icoPath = path.join(getAssetsDir(), 'icon.ico');
  const pngPath = path.join(getAssetsDir(), 'icon-256.png');
  const iconPath = process.platform === 'win32' && fs.existsSync(icoPath) ? icoPath : pngPath;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 920,
    minHeight: 640,
    show: showOnCreate,
    title: getWindowTitle(currentLocale),
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  void mainWindow.loadURL(`http://127.0.0.1:${port}`);
}

function createTray(): void {
  const trayIconPath = path.join(getAssetsDir(), 'tray-icon.png');
  const image = fs.existsSync(trayIconPath)
    ? nativeImage.createFromPath(trayIconPath)
    : nativeImage.createEmpty();

  tray = new Tray(image);
  tray.on('click', () => showMainWindow());
  tray.on('double-click', () => showMainWindow());
  updateTrayMenu();
}

app.setName('TokenMeter');
if (process.platform === 'win32') {
  app.setAppUserModelId('dev.tokenmeter.app');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(async () => {
    const userData = app.getPath('userData');
    migrateLegacyUserData(userData);
    const dbPath = process.env.DB_PATH || path.join(userData, 'token-meter.db');
    const metaPath = path.join(userData, 'desktop-meta.json');

    const initialMeta = loadDesktopMeta(metaPath);
    currentLocale =
      initialMeta?.locale ?? (app.getLocale().toLowerCase().startsWith('zh') ? 'zh' : 'en');

    server = await startServer({
      dbPath,
      port: Number(process.env.PORT || 3100),
      host: '0.0.0.0',
      webDistDir: getWebDistDir(),
      collectorBundlePath: getCollectorBundlePath(),
      getDesktopStatus: getDesktopStatusPayload,
      triggerDesktopSync: runLocalSync,
    });

    localDevice = ensureLocalDevice(server, metaPath);

    ipcMain.handle('desktop:open-data-folder', async () => {
      await shell.openPath(app.getPath('userData'));
      return app.getPath('userData');
    });
    ipcMain.handle('desktop:sync-now', async () => runLocalSync());
    ipcMain.handle('desktop:get-status', async () => getDesktopStatusPayload());
    ipcMain.handle('desktop:set-locale', async (_event, nextLocale: unknown) => {
      if (nextLocale === 'zh' || nextLocale === 'en') {
        currentLocale = nextLocale;
        const latestMeta = loadDesktopMeta(metaPath) ?? localDevice;
        if (latestMeta) {
          saveDesktopMeta(metaPath, {
            localDeviceId: latestMeta.localDeviceId,
            localDeviceName: latestMeta.localDeviceName,
            locale: nextLocale,
          });
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setTitle(getWindowTitle(nextLocale));
        }
        updateTrayMenu();
      }
    });

    createWindow(server.port, !startHidden);
    createTray();

    void runLocalSync();
    syncTimer = setInterval(() => {
      void runLocalSync();
    }, AUTO_SYNC_INTERVAL_SEC * 1000);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && server) {
      createWindow(server.port);
    } else {
      showMainWindow();
    }
  });

  app.on('window-all-closed', () => {
    // Keep server and local collector alive in system tray until explicit quit
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
    if (server) {
      const closing = server;
      server = null;
      void closing.close();
    }
  });
}
