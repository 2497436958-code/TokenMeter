import { randomInt } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PairingSessionStatus } from '@token-meter/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import type { TokenMeterDB } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PAIR_TTL_MS = 15 * 60 * 1000;

interface PairingSession {
  code: string;
  expiresAtMs: number;
  deviceId: string | null;
  deviceName: string | null;
  status: 'pending' | 'claimed';
  claimedDevice?: {
    id: string;
    name: string;
    os: string | null;
    hostname: string | null;
  };
}

const createPairCodeSchema = z.object({
  deviceId: z.string().trim().min(1).optional(),
  deviceName: z.string().trim().min(1).max(64).optional(),
});

const claimPairCodeSchema = z.object({
  hostname: z.string().trim().max(160).optional(),
  os: z.string().trim().max(32).optional(),
  name: z.string().trim().max(64).optional(),
});

function generateCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

function toSessionStatus(s: PairingSession): PairingSessionStatus {
  return {
    code: s.code,
    expiresAt: new Date(s.expiresAtMs).toISOString(),
    deviceId: s.deviceId,
    deviceName: s.deviceName,
    status: s.status,
    claimedDevice: s.claimedDevice,
  };
}

function resolveServerOrigin(reqOriginQuery: string | undefined, hostHeader: string | undefined, protoHeader: string | undefined): string {
  const candidate = reqOriginQuery?.trim();
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Fallback to Host header
    }
  }
  const proto = protoHeader === 'https' ? 'https' : 'http';
  const safeHost = (hostHeader || '127.0.0.1:3100').replace(/[^a-zA-Z0-9.:[\]-]/g, '');
  return `${proto}://${safeHost}`;
}

function resolveCollectorBundlePath(explicitPath?: string): string | null {
  const candidates = [
    explicitPath,
    path.resolve(__dirname, '../../../collector/dist/collector.bundle.mjs'),
    path.resolve(process.cwd(), 'apps/collector/dist/collector.bundle.mjs'),
  ].filter((p): p is string => Boolean(p));

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return p;
    }
  }
  return null;
}

function renderInstallSh(options: {
  serverUrl: string;
  code?: string;
  apiKey?: string;
}): string {
  const serverUrl = options.serverUrl;
  const code = (options.code ?? '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const apiKey = (options.apiKey ?? '').replace(/[^a-zA-Z0-9_-]/g, '');

  const authBlock = code
    ? `
echo "[TokenMeter] 正在使用配对码 ${code} 自动注册并绑定设备..."
CLAIM_OUT="$(TOKEN_METER_SERVER="${serverUrl}" TOKEN_METER_CODE="${code}" node -e '
const os = require("node:os");
(async () => {
  const res = await fetch(process.env.TOKEN_METER_SERVER + "/api/v1/agent/pair-codes/" + process.env.TOKEN_METER_CODE + "/claim", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hostname: os.hostname(), os: process.platform })
  });
  const text = await res.text();
  if (!res.ok) {
    console.error("配对失败 (" + res.status + "): " + text);
    process.exit(1);
  }
  const data = JSON.parse(text);
  process.stdout.write(data.apiKey + "\\n" + data.deviceName);
})();
')"
API_KEY="$(printf '%s\n' "$CLAIM_OUT" | sed -n '1p')"
DEVICE_NAME="$(printf '%s\n' "$CLAIM_OUT" | sed -n '2p')"
`
    : `
API_KEY="${apiKey}"
DEVICE_NAME="当前设备"
`;

  return `#!/usr/bin/env bash
set -euo pipefail

echo "=========================================="
echo "  TokenMeter 一键同步安装脚本"
echo "=========================================="

if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 未检测到 Node.js，请先安装 Node.js (>= 20): https://nodejs.org/"
  exit 1
fi

NODE_BIN="$(command -v node)"
TM_HOME="$HOME/.token-meter"
COLLECTOR="$TM_HOME/collector.mjs"
LOG_FILE="$TM_HOME/collector.log"

mkdir -p "$TM_HOME"

echo "[TokenMeter] 正在从 ${serverUrl} 下载采集器..."
curl --noproxy '*' -fsSL "${serverUrl}/api/v1/agent/collector.mjs" -o "$COLLECTOR"
chmod +x "$COLLECTOR"
${authBlock}
if [ -z "$API_KEY" ]; then
  echo "[错误] 未获取到有效设备密钥，请检查配对码是否已过期。"
  exit 1
fi

echo "[TokenMeter] 已绑定设备: $DEVICE_NAME"
"$NODE_BIN" "$COLLECTOR" init --server "${serverUrl}" --key "$API_KEY" --interval 30
echo "[TokenMeter] 正在首次同步历史与当前 AI 工具日志..."
"$NODE_BIN" "$COLLECTOR" sync --reset-state

OS_NAME="$(uname -s)"
if [ "$OS_NAME" = "Darwin" ]; then
  PLIST="$HOME/Library/LaunchAgents/dev.tokenmeter.collector.plist"
  mkdir -p "$HOME/Library/LaunchAgents"
  cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>dev.tokenmeter.collector</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE_BIN</string>
    <string>$COLLECTOR</string>
    <string>watch</string>
    <string>--interval</string>
    <string>30</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>$LOG_FILE</string>
  <key>StandardErrorPath</key>
  <string>$LOG_FILE</string>
</dict>
</plist>
EOF
  launchctl unload "$PLIST" >/dev/null 2>&1 || true
  launchctl load -w "$PLIST"

  cat > "$TM_HOME/uninstall.sh" <<'EOF'
#!/usr/bin/env bash
launchctl unload "$HOME/Library/LaunchAgents/dev.tokenmeter.collector.plist" >/dev/null 2>&1 || true
rm -f "$HOME/Library/LaunchAgents/dev.tokenmeter.collector.plist" "$HOME/.token-meter/collector.mjs"
echo "已卸载 TokenMeter 后台同步服务。"
EOF
  chmod +x "$TM_HOME/uninstall.sh"
  echo "[TokenMeter] 已配置 macOS 后台开机自启服务 (LaunchAgent)。"
else
  if command -v systemctl >/dev/null 2>&1 && systemctl --user status >/dev/null 2>&1; then
    UNIT_DIR="$HOME/.config/systemd/user"
    mkdir -p "$UNIT_DIR"
    cat > "$UNIT_DIR/token-meter-collector.service" <<EOF
[Unit]
Description=TokenMeter Local Log Collector
After=network-online.target

[Service]
Type=simple
ExecStart=$NODE_BIN $COLLECTOR watch --interval 30
Restart=always
RestartSec=10

[Install]
WantedBy=default.target
EOF
    systemctl --user daemon-reload
    systemctl --user enable --now token-meter-collector.service
    cat > "$TM_HOME/uninstall.sh" <<'EOF'
#!/usr/bin/env bash
systemctl --user disable --now token-meter-collector.service >/dev/null 2>&1 || true
rm -f "$HOME/.config/systemd/user/token-meter-collector.service" "$HOME/.token-meter/collector.mjs"
systemctl --user daemon-reload >/dev/null 2>&1 || true
echo "已卸载 TokenMeter 后台同步服务。"
EOF
    chmod +x "$TM_HOME/uninstall.sh"
    echo "[TokenMeter] 已配置 Linux systemd --user 后台自启服务。"
  else
    if [ -f "$TM_HOME/collector.pid" ]; then
      OLD_PID="$(cat "$TM_HOME/collector.pid" || true)"
      [ -n "$OLD_PID" ] && kill "$OLD_PID" >/dev/null 2>&1 || true
    fi
    nohup "$NODE_BIN" "$COLLECTOR" watch --interval 30 >> "$LOG_FILE" 2>&1 &
    echo $! > "$TM_HOME/collector.pid"
    cat > "$TM_HOME/uninstall.sh" <<'EOF'
#!/usr/bin/env bash
[ -f "$HOME/.token-meter/collector.pid" ] && kill "$(cat "$HOME/.token-meter/collector.pid")" >/dev/null 2>&1 || true
rm -f "$HOME/.token-meter/collector.pid" "$HOME/.token-meter/collector.mjs"
echo "已停止并卸载 TokenMeter 后台同步进程。"
EOF
    chmod +x "$TM_HOME/uninstall.sh"
    echo "[TokenMeter] 已启动后台监听进程 (PID: $(cat "$TM_HOME/collector.pid"))。"
  fi
fi

echo ""
echo "[完成] TokenMeter 正在后台每 30 秒自动同步本机用量到 ${serverUrl}"
echo "       日志文件: $LOG_FILE"
echo "       如需卸载: bash $TM_HOME/uninstall.sh"
`;
}

function renderInstallPs1(options: {
  serverUrl: string;
  code?: string;
  apiKey?: string;
}): string {
  const serverUrl = options.serverUrl;
  const code = (options.code ?? '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const apiKey = (options.apiKey ?? '').replace(/[^a-zA-Z0-9_-]/g, '');

  const authBlock = code
    ? `
Write-Host "[TokenMeter] 正在使用配对码 ${code} 自动绑定设备..." -ForegroundColor Cyan
$claimBody = @{ hostname = $env:COMPUTERNAME; os = 'win32' } | ConvertTo-Json
$claimRes = Invoke-RestMethod -Method Post -Uri "${serverUrl}/api/v1/agent/pair-codes/${code}/claim" -ContentType 'application/json' -Body $claimBody
$apiKey = $claimRes.apiKey
$deviceName = $claimRes.deviceName
`
    : `
$apiKey = "${apiKey}"
$deviceName = $env:COMPUTERNAME
`;

  return `$ErrorActionPreference = 'Stop'
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  TokenMeter Windows 一键同步安装脚本" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Write-Host "[错误] 未检测到 Node.js，请先安装 Node.js (>= 20): https://nodejs.org/" -ForegroundColor Red
  exit 1
}
$nodePath = $nodeCmd.Source

$tmHome = Join-Path $env:USERPROFILE '.token-meter'
$collectorPath = Join-Path $tmHome 'collector.mjs'
$vbsPath = Join-Path $tmHome 'run-hidden.vbs'
$uninstallPath = Join-Path $tmHome 'uninstall.ps1'

New-Item -ItemType Directory -Force -Path $tmHome | Out-Null

Write-Host "[TokenMeter] 正在从 ${serverUrl} 下载采集器..."
Invoke-WebRequest -UseBasicParsing -Uri "${serverUrl}/api/v1/agent/collector.mjs" -OutFile $collectorPath
${authBlock}
if (-not $apiKey) {
  Write-Host "[错误] 未获取到设备密钥，请检查配对码是否已过期。" -ForegroundColor Red
  exit 1
}

Write-Host "[TokenMeter] 已绑定设备: $deviceName" -ForegroundColor Green
& $nodePath $collectorPath init --server "${serverUrl}" --key $apiKey --interval 30
Write-Host "[TokenMeter] 正在首次同步历史与当前 AI 工具日志..."
& $nodePath $collectorPath sync --reset-state

# 停止旧的后台采集进程
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like "*$collectorPath*watch*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

# 使用静默 VBS 包装脚本避免后台弹出黑框
$vbsContent = @"
Set shell = CreateObject("WScript.Shell")
shell.Run """$nodePath"" ""$collectorPath"" watch --interval 30", 0, False
"@
Set-Content -Path $vbsPath -Value $vbsContent -Encoding ASCII

$taskRegistered = $false
try {
  schtasks.exe /Create /F /SC ONLOGON /TN "TokenMeterCollector" /TR "wscript.exe //B //Nologo \`"$vbsPath\`"" | Out-Null
  if ($LASTEXITCODE -eq 0) { $taskRegistered = $true }
} catch {}

if (-not $taskRegistered) {
  $startupDir = [Environment]::GetFolderPath('Startup')
  Copy-Item -Path $vbsPath -Destination (Join-Path $startupDir 'TokenMeterCollector.vbs') -Force
}

Start-Process -FilePath "wscript.exe" -ArgumentList "//B //Nologo \`"$vbsPath\`""

$uninstallContent = @'
$tmHome = Join-Path $env:USERPROFILE '.token-meter'
$collectorPath = Join-Path $tmHome 'collector.mjs'
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like "*$collectorPath*watch*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
schtasks.exe /Delete /F /TN "TokenMeterCollector" 2>$null | Out-Null
$startupFile = Join-Path ([Environment]::GetFolderPath('Startup')) 'TokenMeterCollector.vbs'
if (Test-Path $startupFile) { Remove-Item $startupFile -Force }
Write-Host "已停止并卸载 TokenMeter 后台同步服务。" -ForegroundColor Yellow
'@
Set-Content -Path $uninstallPath -Value $uninstallContent -Encoding UTF8

Write-Host ""
Write-Host "[完成] TokenMeter 已配置静默开机自启并在后台每 30 秒自动同步！" -ForegroundColor Green
Write-Host "       卸载脚本: $uninstallPath"
`;
}

export function createAgentRouter(
  db: TokenMeterDB,
  explicitBundlePath?: string,
): Hono {
  const router = new Hono();
  const sessions = new Map<string, PairingSession>();

  const pruneExpired = () => {
    const now = Date.now();
    for (const [k, s] of sessions.entries()) {
      if (s.expiresAtMs <= now) {
        sessions.delete(k);
      }
    }
  };

  router.post('/pair-codes', async (c) => {
    pruneExpired();
    const raw = await c.req.json().catch(() => ({}));
    const parsed = createPairCodeSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json({ error: '请求参数不合法', details: parsed.error.flatten() }, 400);
    }

    let deviceId: string | null = null;
    let deviceName: string | null = parsed.data.deviceName ?? null;

    if (parsed.data.deviceId) {
      const dev = db.getDeviceById(parsed.data.deviceId);
      if (!dev) {
        return c.json({ error: '未找到指定设备' }, 404);
      }
      deviceId = dev.id;
      deviceName = dev.name;
    }

    let code = generateCode();
    while (sessions.has(code)) {
      code = generateCode();
    }

    const session: PairingSession = {
      code,
      expiresAtMs: Date.now() + PAIR_TTL_MS,
      deviceId,
      deviceName,
      status: 'pending',
    };
    sessions.set(code, session);

    return c.json(toSessionStatus(session), 201);
  });

  router.get('/pair-codes/:code/status', (c) => {
    pruneExpired();
    const code = c.req.param('code').trim().toUpperCase();
    const session = sessions.get(code);
    if (!session) {
      return c.json({ error: '配对码不存在或已过期' }, 404);
    }
    return c.json(toSessionStatus(session));
  });

  router.post('/pair-codes/:code/claim', async (c) => {
    pruneExpired();
    const code = c.req.param('code').trim().toUpperCase();
    const session = sessions.get(code);
    if (!session) {
      return c.json({ error: '配对码不存在或已过期，请在主设备刷新配对码' }, 404);
    }
    if (session.status !== 'pending') {
      return c.json({ error: '该配对码已被使用，请重新生成' }, 409);
    }

    const raw = await c.req.json().catch(() => ({}));
    const parsed = claimPairCodeSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json({ error: '请求参数不合法', details: parsed.error.flatten() }, 400);
    }

    const body = parsed.data;
    let resultDeviceId: string;
    let resultDeviceName: string;
    let apiKey: string;

    if (session.deviceId) {
      const rotated = db.rotateDeviceKey(session.deviceId);
      if (!rotated) {
        return c.json({ error: '目标设备已不存在' }, 404);
      }
      db.updateDevice(session.deviceId, {
        hostname: body.hostname ?? rotated.device.hostname,
        os: body.os ?? rotated.device.os,
      });
      const updated = db.getDeviceById(session.deviceId)!;
      resultDeviceId = updated.id;
      resultDeviceName = updated.name;
      apiKey = rotated.apiKey;
      session.claimedDevice = {
        id: updated.id,
        name: updated.name,
        os: updated.os,
        hostname: updated.hostname,
      };
    } else {
      const name =
        session.deviceName ||
        body.name ||
        body.hostname ||
        '远程设备';
      const created = db.createDevice({
        name,
        hostname: body.hostname ?? null,
        os: body.os ?? null,
      });
      resultDeviceId = created.device.id;
      resultDeviceName = created.device.name;
      apiKey = created.apiKey;
      session.claimedDevice = {
        id: created.device.id,
        name: created.device.name,
        os: created.device.os,
        hostname: created.device.hostname,
      };
    }

    session.status = 'claimed';

    return c.json({
      deviceId: resultDeviceId,
      deviceName: resultDeviceName,
      apiKey,
    });
  });

  router.get('/collector.mjs', (c) => {
    const bundlePath = resolveCollectorBundlePath(explicitBundlePath);
    if (!bundlePath) {
      return c.json({ error: '未找到采集器单文件产物 collector.bundle.mjs' }, 404);
    }
    const content = fs.readFileSync(bundlePath, 'utf8');
    return c.body(content, 200, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-store',
    });
  });

  router.get('/install.sh', (c) => {
    const code = c.req.query('code');
    const key = c.req.query('key');
    if (!code && !key) {
      return c.text('# Error: missing code or key parameter\nexit 1\n', 400);
    }
    const serverUrl = resolveServerOrigin(
      c.req.query('server'),
      c.req.header('host'),
      c.req.header('x-forwarded-proto'),
    );
    return c.text(renderInstallSh({ serverUrl, code, apiKey: key }), 200, {
      'Content-Type': 'text/x-shellscript; charset=utf-8',
      'Cache-Control': 'no-store',
    });
  });

  router.get('/install.ps1', (c) => {
    const code = c.req.query('code');
    const key = c.req.query('key');
    if (!code && !key) {
      return c.text('Write-Error "missing code or key parameter"; exit 1', 400);
    }
    const serverUrl = resolveServerOrigin(
      c.req.query('server'),
      c.req.header('host'),
      c.req.header('x-forwarded-proto'),
    );
    return c.text(renderInstallPs1({ serverUrl, code, apiKey: key }), 200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    });
  });

  return router;
}
