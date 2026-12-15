# TokenMeter

中文 | [English](./README.en.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.13-339933.svg)](https://nodejs.org/)
[![Electron](https://img.shields.io/badge/Desktop-Electron-47848F.svg)](https://www.electronjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6.svg)](https://www.typescriptlang.org/)

**TokenMeter** 是一个本地优先（Local-First）的开源跨设备 AI Token 用量聚合桌面应用。它帮助你在一台主设备上统一查看你在多台电脑与服务器（Windows / macOS / Linux）上使用各类 AI 编程工具的 **Input / Output / Cache Read / Cache Write** 与 **总 Token** 消耗。

---

## 核心特性

- **开箱即用桌面 App（Electron）**：内置服务端与本机采集器，打开 App 即可自动扫描本机 AI 工具日志并常驻系统托盘后台运行。
- **多设备局域网 / 组网聚合**：主设备开启桌面端后自动监听局域网端口，其他设备运行轻量 CLI 采集器即可安全增量上报（基于 `eventId` 幂等去重，绝不重复计算）。
- **细粒度 Token 与成本统计**：完整区分 `Input`、`Output`、`Cache Read`、`Cache Write` 与缓存命中率；内置主流模型官方 API 费率估算总成本；自动合并同模型大小写及不同思考强度（展开可看明细）。
- **多维交互式看板**：支持 **今日 / 近 7 天 / 近 30 天 / 全部 / 分钟级自定义日历范围**，内置日历热力图、趋势图与设备/模型/工具筛选，支持深浅色主题自适应。
- **官方品牌图标与中英双语**：内置基于 `@lobehub/icons-static-svg` 的真实品牌 Logo，支持 Web 界面与系统托盘实时切换中文 / English。
- **零外部数据库依赖**：基于 Node.js 内置 `node:sqlite` 单文件持久化，全部数据掌握在自己本地。

## 系统架构

```mermaid
flowchart LR
  D1["本机设备 (TokenMeter Desktop)"] -->|"内置自动采集"| S["Embedded Server + SQLite"]
  D2["MacBook / 笔记本 (Collector CLI)"] -->|"HTTP POST /api/v1/ingest"| S
  D3["Linux 云服务器 (Collector CLI)"] -->|"HTTP POST /api/v1/ingest"| S
  S --> UI["Electron 原生桌面界面 + 系统托盘"]
```

## 快速开始

> 环境要求：Node.js `>= 22.13`（推荐 Node 24 LTS，内置 `node:sqlite`）。

### 1. 克隆仓库、安装依赖并构建

```bash
git clone https://github.com/2497436958-code/TokenMeter.git
cd TokenMeter
npm install
npm run build
```

### 2. 启动桌面端 App（推荐）

```bash
npm run desktop
```

启动后将打开 TokenMeter 桌面窗口并最小化常驻系统托盘：
- 自动创建本机设备并每 30 秒扫描本机 AI 日志入库；
- 顶部显示 **「同步本机」**、**「打开数据目录」** 快捷操作；
- 托盘菜单可实时查看今日 / 总计 Token 并一键复制局域网接入地址。

### 3. 打包独立安装包（Windows / macOS / Linux）

也可以直接前往 [GitHub Releases](https://github.com/2497436958-code/TokenMeter/releases) 下载预编译的桌面端安装包；如需自行构建：

```bash
npm run desktop:dist
```

安装包将输出到 `release/` 目录（Windows 生成 `TokenMeter-Setup-*.exe` 安装程序与 `TokenMeter-Portable-*.exe` 便携版，macOS 生成 `.dmg` / `.zip`，Linux 生成 `.AppImage` / `.deb`）。打包后的桌面端托盘菜单支持 **「开机自启动」**（静默驻留托盘）。

### 4. 仅运行无头服务端（适合 NAS / VPS）

```bash
npm start
```

环境变量：
- `PORT`：监听端口（默认 `3100`）
- `HOST`：监听地址（默认 `0.0.0.0`）
- `DB_PATH`：SQLite 数据库文件路径
- `ADMIN_TOKEN`：可选的管理接口保护令牌

## 多设备一键接入（无需克隆仓库）

1. 在主设备桌面端右上角点击 **「连接其他设备」**（或在 **「设备管理」** 中点击某台设备的 **「一键连接」**），自动生成 6 位配对码与推荐局域网地址。
2. 在另外一台电脑（无需拉取源码、无需 `npm install`，仅需安装 Node.js >= 20）粘贴执行对应的一行命令即可自动下载单文件采集器、绑定设备、立即同步历史记录并配置后台开机自启：

```bash
# macOS / Linux
curl -fsSL "http://<主设备IP>:3100/api/v1/agent/install.sh?code=<6位配对码>" | bash
```

```powershell
# Windows (PowerShell)
irm "http://<主设备IP>:3100/api/v1/agent/install.ps1?code=<6位配对码>" | iex
```

> 卸载后台自启服务：macOS/Linux 执行 `bash ~/.token-meter/uninstall.sh`，Windows 执行 `powershell -File "$env:USERPROFILE\.token-meter\uninstall.ps1"`。

## 支持的 AI 工具日志

| 工具 | 默认日志路径 | 统计说明 |
| :--- | :--- | :--- |
| **Claude Code** | `~/.claude/projects/**/*.jsonl` | 提取 `input_tokens`、`output_tokens`、`cache_read_input_tokens`、`cache_creation_input_tokens` |
| **OpenAI Codex CLI** | `~/.codex/sessions/**/*.jsonl` | 解析增量 `token_count`，自动从 `input_tokens` 扣除 `cached_input_tokens` 防重复统计 |
| **Gemini CLI** | `~/.gemini/tmp/**/chats/*.json`、`~/.gemini/logs/**/*.jsonl` | 提取 `input`、`output`、`thoughts`、`cached` |
| **OpenCode** | `~/.local/share/opencode/storage/message/**/*.json` | 提取 assistant 消息 `tokens` 与 `cache` |
| **Cline / Roo Code** | VS Code / Cursor `globalStorage` 下 `ui_messages.json` | 提取 `api_req_started` 用量 |
| **Cursor / 自定义工具** | `~/.token-meter/events/*.jsonl` | 支持投递自定义 JSONL 事件 |
| **CC-Switch** | `~/.cc-switch/cc-switch.db` | 自动读取代理请求日志与历史汇总（含 `codex` / `agy` / `dsh` 等，避免重复统计） |

自定义 JSONL 行格式示例：

```json
{"eventId":"req-001","tool":"cursor","model":"claude-sonnet-4-20250514","inputTokens":3200,"outputTokens":850,"cacheReadTokens":12000,"cacheWriteTokens":0,"project":"my-app","recordedAt":"2026-12-14T08:00:00Z"}
```

## 开源贡献与安全

- 欢迎提交 Issue 或 Pull Request，详情请阅读 [贡献指南](./CONTRIBUTING.md) 与 [行为准则](./CODE_OF_CONDUCT.md)。
- 安全与隐私策略请参阅 [SECURITY.md](./SECURITY.md)。
- 本项目基于 [MIT License](./LICENSE) 开源。
