#!/usr/bin/env node
import {
  getCollectorHome,
  getConfigPath,
  getCustomEventsDir,
  loadConfig,
  loadQueue,
  loadState,
  saveConfig,
  saveQueue,
  saveState,
  type CollectorState,
} from './config.js';
import { scanAllTools } from './parsers/index.js';
import { uploadEvents } from './uploader.js';

interface ParsedCli {
  command: string;
  flags: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): ParsedCli {
  const args = argv.slice(2);
  let command = 'help';
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith('-') && command === 'help' && i === 0) {
      command = arg;
      continue;
    }
    if (arg === '-h' || arg === '--help') {
      flags.help = true;
      continue;
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = args[i + 1];
        if (next && !next.startsWith('-')) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    }
  }

  return { command, flags };
}

function printHelp(): void {
  console.log(`
TokenMeter Collector — 多设备本地 AI Token 日志采集器

用法:
  token-meter-collector <command> [options]

命令:
  init     初始化服务端地址与设备密钥
           --server <url>      服务端地址 (如 http://192.168.1.10:3100)
           --key <apiKey>      设备密钥 (tm_dev_...)
           --interval <sec>    watch 模式轮询间隔秒数 (默认 30)

  scan     仅扫描本地各工具日志并输出统计 (不修改游标、不上报)

  sync     扫描增量日志并立即上报至服务端
           --reset-state       重置本地扫描游标，全量重新同步
           --server <url>      临时覆盖服务端地址
           --key <apiKey>      临时覆盖设备密钥

  watch    后台持续监听增量日志并定时上报
           --interval <sec>    轮询间隔秒数 (默认读取配置，通常 30s)

  status   查看当前配置、本地队列与已记录文件状态

自定义 JSONL 目录:
  可将 Cursor 或自建工具的 JSONL 日志放入: ${getCustomEventsDir()}
`);
}

function formatNum(n: number): string {
  return n.toLocaleString('en-US');
}

async function runSyncOnce(options: {
  resetState?: boolean;
  serverOverride?: string;
  keyOverride?: string;
  quietHeartbeat?: boolean;
}): Promise<boolean> {
  const cfg = loadConfig();
  const serverUrl = (options.serverOverride || cfg.serverUrl || '').trim();
  const apiKey = (options.keyOverride || cfg.apiKey || '').trim();

  if (!serverUrl || !apiKey) {
    console.error(
      '[TokenMeter Collector] 尚未配置服务端或设备密钥。请先运行:\n  token-meter-collector init --server <URL> --key <API_KEY>',
    );
    return false;
  }

  const prevState: CollectorState = options.resetState
    ? { version: 1, files: {} }
    : loadState();

  const scan = scanAllTools(prevState, {
    enabledTools: cfg.enabledTools,
    customDirs: cfg.customDirs,
  });

  const queued = loadQueue();
  const pendingMap = new Map<string, (typeof scan.events)[number]>();
  for (const ev of queued) {
    pendingMap.set(ev.eventId, ev);
  }
  for (const ev of scan.events) {
    pendingMap.set(ev.eventId, ev);
  }
  const allPending = Array.from(pendingMap.values());

  // Persist file cursor immediately after successful parse so re-runs don't re-parse
  // while failed uploads stay safely in queue.json.
  const nextState: CollectorState = {
    version: 1,
    files: scan.nextFiles,
    lastSyncAt: new Date().toISOString(),
  };

  const result = await uploadEvents(serverUrl, apiKey, allPending);

  saveState(nextState);
  saveQueue(result.remaining);

  if (result.error) {
    console.error(
      `[TokenMeter Collector] 上报失败（已缓存 ${result.remaining.length} 条待重试）: ${result.error}`,
    );
    return false;
  }

  if (allPending.length > 0 || !options.quietHeartbeat) {
    const devLabel = result.deviceName ? ` [${result.deviceName}]` : '';
    console.log(
      `[TokenMeter Collector]${devLabel} 同步成功: 上报 ${result.uploaded} 条 (新增 ${result.inserted}, 更新 ${result.updated})`,
    );
  }
  return true;
}

async function main(): Promise<void> {
  const { command, flags } = parseArgs(process.argv);

  if (flags.help || command === 'help') {
    printHelp();
    return;
  }

  if (command === 'init') {
    const existing = loadConfig();
    const serverUrl = typeof flags.server === 'string' ? flags.server : existing.serverUrl;
    const apiKey = typeof flags.key === 'string' ? flags.key : existing.apiKey;
    const intervalSeconds =
      typeof flags.interval === 'string'
        ? Math.max(5, Number(flags.interval) || 30)
        : existing.intervalSeconds;

    if (!apiKey) {
      console.error('请通过 --key <API_KEY> 提供设备密钥');
      process.exitCode = 1;
      return;
    }

    saveConfig({
      ...existing,
      serverUrl,
      apiKey,
      intervalSeconds,
    });
    console.log(`[TokenMeter Collector] 配置已保存至 ${getConfigPath()}`);
    console.log(`  服务端: ${serverUrl}`);
    console.log(`  轮询间隔: ${intervalSeconds}s`);
    return;
  }

  if (command === 'status') {
    const cfg = loadConfig();
    const state = loadState();
    const queue = loadQueue();
    console.log(`配置目录: ${getCollectorHome()}`);
    console.log(`配置文件: ${getConfigPath()}`);
    console.log(`服务端 URL: ${cfg.serverUrl}`);
    console.log(
      `设备密钥: ${cfg.apiKey ? `${cfg.apiKey.slice(0, 14)}...` : '(未配置)'}`,
    );
    console.log(`轮询间隔: ${cfg.intervalSeconds}s`);
    console.log(`已跟踪日志文件数: ${Object.keys(state.files).length}`);
    console.log(`离线待重传事件数: ${queue.length}`);
    console.log(`最近同步时间: ${state.lastSyncAt || '从未同步'}`);
    return;
  }

  if (command === 'scan') {
    const cfg = loadConfig();
    const emptyState: CollectorState = { version: 1, files: {} };
    const summary = scanAllTools(emptyState, {
      enabledTools: cfg.enabledTools,
      customDirs: cfg.customDirs,
    });

    console.log('[TokenMeter Collector] 本地日志扫描预览 (Dry-Run):');
    let grandTotal = 0;
    for (const item of summary.byTool) {
      grandTotal += item.totalTokens;
      console.log(
        `  - ${item.displayName.padEnd(28)} 文件: ${String(item.scannedFiles).padStart(4)}  事件: ${String(item.eventCount).padStart(5)}  Token: ${formatNum(item.totalTokens)}`,
      );
    }
    console.log(`合计: ${summary.events.length} 条记录, ${formatNum(grandTotal)} tokens`);
    return;
  }

  if (command === 'sync') {
    const ok = await runSyncOnce({
      resetState: Boolean(flags['reset-state']),
      serverOverride: typeof flags.server === 'string' ? flags.server : undefined,
      keyOverride: typeof flags.key === 'string' ? flags.key : undefined,
    });
    if (!ok) process.exitCode = 1;
    return;
  }

  if (command === 'watch') {
    const cfg = loadConfig();
    const intervalSec =
      typeof flags.interval === 'string'
        ? Math.max(5, Number(flags.interval) || cfg.intervalSeconds)
        : cfg.intervalSeconds;

    console.log(
      `[TokenMeter Collector] 启动持续监听模式 (每 ${intervalSec} 秒扫描一次, Ctrl+C 退出)...`,
    );

    await runSyncOnce({
      serverOverride: typeof flags.server === 'string' ? flags.server : undefined,
      keyOverride: typeof flags.key === 'string' ? flags.key : undefined,
    });

    let running = false;
    const timer = setInterval(async () => {
      if (running) return;
      running = true;
      try {
        await runSyncOnce({
          serverOverride: typeof flags.server === 'string' ? flags.server : undefined,
          keyOverride: typeof flags.key === 'string' ? flags.key : undefined,
          quietHeartbeat: true,
        });
      } finally {
        running = false;
      }
    }, intervalSec * 1000);

    const stop = () => {
      clearInterval(timer);
      console.log('\n[TokenMeter Collector] 已停止监听。');
      process.exit(0);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    return;
  }

  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  console.error('[TokenMeter Collector] 运行异常:', err);
  process.exit(1);
});
