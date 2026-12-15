# TokenMeter

[中文](./README.md) | English

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.13-339933.svg)](https://nodejs.org/)
[![Electron](https://img.shields.io/badge/Desktop-Electron-47848F.svg)](https://www.electronjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6.svg)](https://www.typescriptlang.org/)

**TokenMeter** is a local-first, open-source desktop application for tracking AI token usage across multiple devices (Windows, macOS, and Linux servers). It aggregates **Input, Output, Cache Read, Cache Write**, and **Total Tokens** from local AI coding tools into one unified desktop dashboard.

---

## Features

- **Ready-to-Use Electron Desktop App**: Bundles the embedded HTTP server, SQLite storage, local collector, and system tray into a standalone desktop app.
- **Multi-Device LAN / Mesh Sync**: Your primary desktop app listens on the local network while your laptops and remote servers push incremental usage via lightweight CLI collector with idempotent `eventId` deduplication.
- **Full Token & Cost Breakdown**: Tracks Input, Output, Cache Read, Cache Write, cache hit rate, and estimated USD cost based on official model pricing; normalizes model case and groups thinking-effort variants with expandable details.
- **Interactive Analytics & Heatmap**: Supports Today / 7D / 30D / All / minute-precision custom calendar range, GitHub-style activity heatmap, and stacked trend charts.
- **Authentic Brand Logos & Bilingual UI**: Bundles official brand SVGs via `@lobehub/icons-static-svg` and supports instant Chinese / English switching across the Web UI and Electron tray.
- **Zero Native DB Tooling**: Powered by Node.js built-in `node:sqlite` in WAL mode.
- **Cross-Platform Packaging**: Build installers for Windows (`.exe`), macOS (`.dmg`), and Linux (`.AppImage` / `.deb`) via `electron-builder`.

## Architecture

```mermaid
flowchart LR
  D1["Primary Desktop (TokenMeter App)"] -->|"Embedded Auto-Collector"| S["Embedded Server + SQLite"]
  D2["Laptop (Collector CLI)"] -->|"HTTP POST /api/v1/ingest"| S
  D3["Linux Server (Collector CLI)"] -->|"HTTP POST /api/v1/ingest"| S
  S --> UI["Electron Desktop Window + System Tray"]
```

## Quick Start

> Requirement: Node.js `>= 22.13` (Node 24 LTS recommended).

```bash
# Clone the repository, install dependencies, and build all workspaces
git clone https://github.com/2497436958-code/TokenMeter.git
cd TokenMeter
npm install
npm run build

# Launch the Electron Desktop App
npm run desktop
```

To download prebuilt desktop installers, visit [GitHub Releases](https://github.com/2497436958-code/TokenMeter/releases). To package standalone desktop installers into `release/` yourself:

```bash
npm run desktop:dist
```

Windows packaging produces both an NSIS installer (`TokenMeter-Setup-*.exe`) and a portable executable (`TokenMeter-Portable-*.exe`); macOS outputs `.dmg` / `.zip` and Linux outputs `.AppImage` / `.deb`. Packaged desktop builds also support **Launch at Login** (starts minimized to the system tray) from the tray menu.

To run only the headless server (e.g., on a NAS or VPS):

```bash
npm start
```

## Connecting Additional Devices (One-Line Zero-Install)

1. Click **Connect Device** in the TokenMeter header (or click **Quick Connect** on any existing device).
2. On your secondary machine (requires only Node.js >= 20, no repo clone or `npm install` needed), run the generated one-line command to download the standalone collector, pair the device, sync history, and install a background auto-start service:

```bash
# macOS / Linux
curl -fsSL "http://<HOST_IP>:3100/api/v1/agent/install.sh?code=<PAIR_CODE>" | bash
```

```powershell
# Windows (PowerShell)
irm "http://<HOST_IP>:3100/api/v1/agent/install.ps1?code=<PAIR_CODE>" | iex
```

## Supported Local AI Tools

| Tool | Default Log Path | Notes |
| :--- | :--- | :--- |
| **Claude Code** | `~/.claude/projects/**/*.jsonl` | Parses input, output, cache read, and cache creation tokens |
| **OpenAI Codex CLI** | `~/.codex/sessions/**/*.jsonl` | Parses `token_count` deltas and subtracts cached tokens from input |
| **Gemini CLI** | `~/.gemini/tmp/**/chats/*.json`, `~/.gemini/logs/**/*.jsonl` | Parses input, output, thoughts, and cached tokens |
| **OpenCode** | `~/.local/share/opencode/storage/message/**/*.json` | Parses assistant message token summaries |
| **Cline / Roo Code** | VS Code / Cursor `globalStorage` `ui_messages.json` | Parses `api_req_started` token records |
| **Cursor / Custom** | `~/.token-meter/events/*.jsonl` | Drop-in JSONL ingestion |
| **CC-Switch** | `~/.cc-switch/cc-switch.db` | Syncs proxy request logs and daily rollups cleanly without double-counting |

## Contributing & License

- Read [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) before opening a PR.
- Security guidelines are documented in [SECURITY.md](./SECURITY.md).
- Licensed under the [MIT License](./LICENSE).
