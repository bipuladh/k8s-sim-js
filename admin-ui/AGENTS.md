# Admin UI (React + Vite)

React dashboard served at `/admin` (built into `public/admin/`). Feature parity with the legacy `public/admin/app.js` vanilla UI.

## Architecture

```
admin-ui/
  src/
    api/           Types + fetch client for /api/admin/*
    bridge/        postMessage bridge to browser extension (k8s-mock-admin-bridge)
    lib/           k8s-utils, redirect-utils (ported from legacy JS)
    hooks/         TanStack Query hooks (useAdminQueries.ts)
    components/    Page shell, tabs, drawer, modals
    styles/        SCSS variables (dark theme), BEM blocks
  vite.config.ts   base /admin/, proxy /api → :8443, outDir ../public/admin
```

## Data flow

- **Server**: NestJS `AdminController` at `/api/admin/*` (traffic, responses, redirect-rules, overrides, settings, oc/sync).
- **Extension**: Content script answers `window.postMessage` bridge; admin UI pings extension and pushes redirect rules.
- **State**: React Query for server data; local React state for redirect rule table edits before PUT.

## Tabs

| Tab | Components | Notes |
|-----|------------|-------|
| Traffic | `TrafficTab`, `TrafficDrawer` | Virtual list, auto-refresh when drawer closed |
| Mock routes | `MockRoutesTab`, `ResponseHandlerModal` | Handlers + redirect rules + auto-capture setting |
| Overrides | `OverridesTab`, `OverrideModal` | Global path-pattern overrides |
| API routing | `TrafficRoutingTab` | Path → handler / cr-store / 404 |
| Operator mocks | `OperatorMocksTab` | CRD discover, import, bulk seed |

## Conventions

- PatternFly 5 components for layout/controls; custom SCSS BEM blocks for dark console styling.
- Monaco via `@monaco-editor/react` (lazy) in `JsonEditor`.
- K8s list tooling in `K8sToolsPanel` + `lib/k8s-utils.ts`.

## Commands

Uses **pnpm** (see `packageManager` in `package.json`). Install: `pnpm install` in `admin-ui/`.

```bash
# Recommended: Nest serves compiled UI at http://localhost:8443/admin
npm run start:dev             # nest --watch + vite build --watch → public/admin/

npm run build:admin           # one-off production build (from repo root)
pnpm run dev                  # optional: Vite HMR on :5173 (proxies /api only)
```

Production flow: `pnpm run build` writes to `../public/admin/`; Nest [`src/main.ts`](../../src/main.ts) serves that folder at `/admin`.
