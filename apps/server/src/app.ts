import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DesktopStatus, DesktopSyncResult, LanInterfaceInfo } from '@token-meter/shared';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { TokenMeterDB } from './db.js';
import { createAgentRouter } from './routes/agent.js';
import { createDevicesRouter } from './routes/devices.js';
import { createIngestRouter } from './routes/ingest.js';
import { createStatsRouter } from './routes/stats.js';

export interface CreateAppOptions {
  webDistDir?: string;
  collectorBundlePath?: string;
  getDesktopStatus?: () => DesktopStatus;
  triggerDesktopSync?: () => Promise<DesktopSyncResult>;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function classifyInterface(name: string, ip: string): 'lan' | 'vpn' | 'virtual' {
  const n = name.toLowerCase();
  if (
    ip === '192.168.137.1' ||
    ip.startsWith('169.254.') ||
    /vethernet|wsl|hyper-v|vmware|virtualbox|vbox|docker|loopback|本地连接\*/i.test(n)
  ) {
    return 'virtual';
  }
  if (
    ip.startsWith('26.') ||
    ip.startsWith('198.18.') ||
    /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./.test(ip) ||
    /radmin|tailscale|zerotier|wireguard|clash|mihomo|tun|tap|vpn|utun/i.test(n)
  ) {
    return 'vpn';
  }
  return 'lan';
}

export function getLanInterfaces(port: number): LanInterfaceInfo[] {
  const items: LanInterfaceInfo[] = [];
  const nets = os.networkInterfaces();
  for (const [name, iface] of Object.entries(nets)) {
    for (const addr of iface ?? []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        items.push({
          url: `http://${addr.address}:${port}`,
          name,
          ip: addr.address,
          kind: classifyInterface(name, addr.address),
        });
      }
    }
  }

  const priority = { lan: 0, vpn: 1, virtual: 2 };
  items.sort((a, b) => priority[a.kind] - priority[b.kind]);

  if (items.length > 0) {
    items[0].recommended = true;
  }
  return items;
}

export function getLanUrls(port: number): string[] {
  return getLanInterfaces(port).map((i) => i.url);
}

export function createApp(
  db: TokenMeterDB,
  optionsOrWebDistDir?: string | CreateAppOptions,
): Hono {
  const options: CreateAppOptions =
    typeof optionsOrWebDistDir === 'string'
      ? { webDistDir: optionsOrWebDistDir }
      : (optionsOrWebDistDir ?? {});

  const app = new Hono();

  app.use('/api/*', cors());

  // Optional ADMIN_TOKEN protection for dashboard & management APIs
  const adminToken = process.env.ADMIN_TOKEN?.trim();
  if (adminToken) {
    app.use('/api/v1/*', async (c, next) => {
      const p = c.req.path;
      if (
        p === '/api/v1/health' ||
        p.startsWith('/api/v1/ingest') ||
        p === '/api/v1/agent/collector.mjs' ||
        p === '/api/v1/agent/install.sh' ||
        p === '/api/v1/agent/install.ps1' ||
        /^\/api\/v1\/agent\/pair-codes\/[^/]+\/claim$/.test(p)
      ) {
        return next();
      }
      const auth = c.req.header('Authorization') ?? '';
      const alt = c.req.header('X-Admin-Token') ?? '';
      const match = auth.match(/^Bearer\s+(.+)$/i);
      const token = alt.trim() || (match ? match[1].trim() : '');
      if (token !== adminToken) {
        return c.json({ error: '未授权访问管理接口' }, 401);
      }
      return next();
    });
  }

  app.get('/api/v1/health', (c) => {
    return c.json({
      ok: true,
      version: '1.0.0',
      serverTime: new Date().toISOString(),
    });
  });

  app.get('/api/v1/desktop/status', (c) => {
    if (options.getDesktopStatus) {
      return c.json(options.getDesktopStatus());
    }
    const fallbackPort = Number(process.env.PORT || 3100);
    const lanInterfaces = getLanInterfaces(fallbackPort);
    return c.json({
      isDesktop: false,
      port: fallbackPort,
      lanUrls: lanInterfaces.map((i) => i.url),
      lanInterfaces,
    } satisfies DesktopStatus);
  });

  app.post('/api/v1/desktop/sync-now', async (c) => {
    if (!options.triggerDesktopSync) {
      return c.json({ error: '仅桌面端模式支持本机一键同步' }, 400);
    }
    const result = await options.triggerDesktopSync();
    return c.json(result);
  });

  app.route('/api/v1/agent', createAgentRouter(db, options.collectorBundlePath));
  app.route('/api/v1/ingest', createIngestRouter(db));
  app.route('/api/v1/devices', createDevicesRouter(db));
  app.route('/api/v1/stats', createStatsRouter(db));

  const webDistDir = options.webDistDir;
  if (webDistDir && fs.existsSync(path.join(webDistDir, 'index.html'))) {
    const resolvedRoot = path.resolve(webDistDir);
    const indexHtmlPath = path.join(resolvedRoot, 'index.html');

    app.get('*', (c) => {
      if (c.req.path.startsWith('/api/')) {
        return c.json({ error: '接口不存在' }, 404);
      }

      const reqPath = decodeURIComponent(c.req.path).replace(/^\/+/, '');
      const candidate = reqPath ? path.resolve(resolvedRoot, reqPath) : indexHtmlPath;

      if (
        candidate.startsWith(resolvedRoot + path.sep) &&
        fs.existsSync(candidate) &&
        fs.statSync(candidate).isFile()
      ) {
        const ext = path.extname(candidate).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const body = fs.readFileSync(candidate);
        return c.body(body, 200, { 'Content-Type': contentType });
      }

      const html = fs.readFileSync(indexHtmlPath, 'utf8');
      return c.html(html);
    });
  } else {
    app.notFound((c) => {
      if (c.req.path.startsWith('/api/')) {
        return c.json({ error: '接口不存在' }, 404);
      }
      return c.text('Not Found', 404);
    });
  }

  return app;
}
