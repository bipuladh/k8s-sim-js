# K8s Mock API Server

Mock Kubernetes / OpenShift API server (NestJS) that lets the OpenShift Console boot and function without a real cluster. Includes a browser extension for redirecting UI traffic and an admin dashboard.

## Quick Start

```bash
npm install
npm run start:dev          # Nest API + admin UI watch build → http://localhost:8444/admin
npm run start:dev:api      # API only (no admin rebuild)
```

To run the OpenShift Console against this server:

```bash
./scripts/start-console.sh ../console
```

The bridge connects to `http://localhost:8444/api/kubernetes` and the console loads at `http://localhost:9000`.

## Features

- **API Discovery** — serves `/api`, `/apis`, and per-group resource lists so the console's discovery layer boots
- **Full CRUD** — GET, POST, PUT, PATCH (JSON Patch + merge patch), DELETE for any K8s resource
- **In-memory CR store** — resources stored in memory, seeded from `data/` on startup
- **WebSocket watch** — real watch protocol (`?watch=true`) with event filtering by apiVersion, kind, namespace
- **State machines** — YAML-defined lifecycle transitions that simulate operator behavior (e.g., StorageCluster → Progressing → Ready)
- **Prometheus mock** — `/federate`, `/api/v2/alerts`, `/api/v2/silences` endpoints for console monitoring pages
- **CRD loading** — CRDs from `data/` are served via the apiextensions API
- **Traffic routing** — configurable per-path routing to saved handlers, CR store, or fallback
- **Admin dashboard** — traffic log, endpoint overrides, redirect rules, API routing, operator mocks
- **Browser extension** — redirects matching requests from web pages to the mock server

## Persistent Storage

Resources are loaded from `data/` on startup (JSON and YAML, including multi-document YAML). See [data/README.md](data/README.md).

State machine definitions go in `data/state-machines/*.yaml`. See [data/state-machines/odf-lifecycle.yaml](data/state-machines/odf-lifecycle.yaml) for an example.

## Configuration

Environment variables (`.env` file):

| Variable | Default | Description |
|----------|---------|-------------|
| `API_PORT` | `8443` | Server port (use `8444` if 8443 is occupied) |
| `PERSISTENT_STORAGE_ENABLED` | `false` | Load resources from `data/` on startup |
| `GENERATE_MOCK_DATA` | `true` | Seed random resources on startup |

## Admin API

Base URL: `http://localhost:8444/api/admin/`

| Endpoint | Purpose |
|----------|---------|
| `GET/PUT settings` | Admin options |
| `GET/POST/DELETE traffic-routing` | Per-path routing rules |
| `GET/POST/DELETE responses` | Saved JSON response handlers |
| `GET/POST/DELETE overrides` | Endpoint overrides (wildcard patterns) |
| `GET/POST/DELETE redirect-rules` | Browser extension redirect patterns |
| `GET/POST/DELETE state-machines` | State machine definitions |
| `GET traffic` | Traffic log |

## Project Layout

```
src/                    NestJS API server
  kubernetes/           K8s API routes, services (CRUD, watch, state machines, discovery)
  admin/                Admin dashboard API
admin-ui/               React admin dashboard (Vite → public/admin/)
browser-extension/      Chrome extension (redirect + bridge)
data/                   Resource files loaded on startup
config/                 Admin config (routing rules, overrides, settings)
scripts/                Helper scripts (start-console.sh)
```

## Browser Extension

See [browser-extension/README.md](browser-extension/README.md).

## License

MIT
