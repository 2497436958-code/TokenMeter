# Contributing to TokenMeter

Thank you for considering contributing to **TokenMeter**!

## Monorepo Layout

- `packages/shared` — Shared TypeScript interfaces and provider inference helpers.
- `apps/server` — Hono API server + `node:sqlite` database layer.
- `apps/collector` — Multi-tool local log parsers, state cursor, and uploader CLI.
- `apps/web` — React 19 + Vite + Tailwind CSS v4 + native SVG charts frontend.
- `apps/desktop` — Electron main process, preload bridge, tray integration, and `electron-builder` packaging.

## Development Setup

```bash
npm install
npm run build
npm run dev       # Starts server (3100) + Vite dev server (5173)
npm run desktop   # Launches the Electron Desktop App
```

Before opening a Pull Request, verify all workspaces compile cleanly:

```bash
npm run typecheck
npm run build
```

## Adding a New AI Tool Log Parser

1. Create a new parser in `apps/collector/src/parsers/<tool>.ts` implementing the `LogParser` interface from `apps/collector/src/parsers/types.ts`.
2. Use `makeEventId(tool, ...uniqueParts)` so repeated scans produce deterministic IDs and never double-count tokens.
3. Subtract cached token counts from `inputTokens` if the upstream tool reports total input inclusive of cache reads.
4. Register your parser in `apps/collector/src/parsers/index.ts`.
5. Update `README.md` and `README.en.md` with the new tool's default log path.

## Pull Request Checklist

- [ ] `npm run typecheck` passes with 0 errors.
- [ ] `npm run build` completes cleanly across all workspaces.
- [ ] No local `.db` files, `.token-meter` state files, or API keys are committed.
- [ ] Documentation is updated if behavior or configuration changed.
