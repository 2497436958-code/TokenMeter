import { serve } from '@hono/node-server';
import type { DesktopStatus, DesktopSyncResult, LanInterfaceInfo } from '@token-meter/shared';
import type { Server } from 'node:http';
import { createApp, getLanInterfaces, getLanUrls } from './app.js';
import { TokenMeterDB } from './db.js';

export { createApp, getLanInterfaces, getLanUrls, TokenMeterDB };
export type { CreateAppOptions } from './app.js';

export interface StartServerOptions {
  dbPath?: string;
  port?: number;
  host?: string;
  webDistDir?: string;
  collectorBundlePath?: string;
  getDesktopStatus?: () => DesktopStatus;
  triggerDesktopSync?: () => Promise<DesktopSyncResult>;
}

export interface RunningServer {
  port: number;
  host: string;
  lanUrls: string[];
  lanInterfaces: LanInterfaceInfo[];
  db: TokenMeterDB;
  close: () => Promise<void>;
}

function listenOnPort(
  fetchHandler: ReturnType<typeof createApp>['fetch'],
  port: number,
  hostname: string,
): Promise<{ server: Server; actualPort: number }> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const server = serve(
      {
        fetch: fetchHandler,
        port,
        hostname,
      },
      (info) => {
        if (!settled) {
          settled = true;
          resolve({ server: server as unknown as Server, actualPort: info.port });
        }
      },
    ) as unknown as Server;

    server.once('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

export async function startServer(options: StartServerOptions = {}): Promise<RunningServer> {
  const db = new TokenMeterDB(options.dbPath);
  const preferredPort = options.port ?? Number(process.env.PORT || 3100);
  const host = options.host ?? (process.env.HOST || '0.0.0.0');

  let actualPort = preferredPort;
  let lanInterfaces = host === '0.0.0.0' ? getLanInterfaces(actualPort) : [];
  let lanUrls = lanInterfaces.map((i) => i.url);

  const app = createApp(db, {
    webDistDir: options.webDistDir,
    collectorBundlePath: options.collectorBundlePath,
    getDesktopStatus: options.getDesktopStatus
      ? () => ({
          ...options.getDesktopStatus!(),
          port: actualPort,
          lanUrls,
          lanInterfaces,
        })
      : undefined,
    triggerDesktopSync: options.triggerDesktopSync,
  });

  let httpServer: Server;
  try {
    const res = await listenOnPort(app.fetch, preferredPort, host);
    httpServer = res.server;
    actualPort = res.actualPort;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EADDRINUSE' && preferredPort !== 0) {
      const res = await listenOnPort(app.fetch, 0, host);
      httpServer = res.server;
      actualPort = res.actualPort;
    } else {
      db.close();
      throw err;
    }
  }

  lanInterfaces = host === '0.0.0.0' ? getLanInterfaces(actualPort) : [];
  lanUrls = lanInterfaces.map((i) => i.url);

  return {
    port: actualPort,
    host,
    lanUrls,
    lanInterfaces,
    db,
    close: () =>
      new Promise<void>((resolve) => {
        httpServer.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}
