import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './library.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const webDistDir = path.resolve(__dirname, '../../web/dist');
const hasWebDist = fs.existsSync(path.join(webDistDir, 'index.html'));

const running = await startServer({
  webDistDir: hasWebDist ? webDistDir : undefined,
});

console.log(`[TokenMeter Server] 数据库路径: ${running.db.dbPath}`);
console.log(`[TokenMeter Server] 本地访问: http://127.0.0.1:${running.port}`);
for (const url of running.lanUrls) {
  console.log(`[TokenMeter Server] 局域网访问: ${url}`);
}
if (!hasWebDist) {
  console.log(
    '[TokenMeter Server] 未检测到 web/dist 构建产物，仅提供 API（开发模式请使用 Vite 5173）',
  );
}

function shutdown(signal: string): void {
  console.log(`\n[TokenMeter Server] 收到 ${signal}，正在关闭...`);
  void running.close().then(() => process.exit(0));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
