# K8s Fake API Server

Mock Kubernetes / OpenShift API server (NestJS) with a **browser extension** for redirecting UI traffic and an **admin dashboard** for traffic, endpoint overrides, and redirect rules.

## Quick start

```bash
npm install                # also runs pnpm install in admin-ui (requires pnpm)
npm run start:dev          # Nest API + admin UI watch build → http://localhost:8443/admin
npm run start:dev:api      # API only (no admin rebuild)
npm run build:admin        # Build admin UI into public/admin/ (pnpm)
npm run build:extension    # Extension package in browser-extension/build/
```

Admin UI uses **pnpm** in [`admin-ui/`](admin-ui/). Optional HMR: `npm run dev:admin` (Vite on :5173). Default dev compiles React into `public/admin/` and Nest serves it on port 8443.

1. Load the extension: `chrome://extensions` → Developer mode → Load unpacked → `browser-extension/build/`
2. Open the dashboard: http://localhost:8443/admin (or extension popup → **Open Dashboard**)
3. Add redirect rules in the dashboard **Redirect rules** tab, then **Push to extension**
4. Browse your app; matching API calls go to the mock server

## Admin dashboard (`/admin`)

Hosted by the NestJS server. Works with the extension via an admin bridge content script on `localhost:8443`.

| Tab | Purpose |
|-----|---------|
| **Traffic** | All requests hitting the mock server plus extension-proxied calls (method, path, status, bodies) |
| **Endpoint overrides** | Return fixed JSON for path patterns (`*` wildcards), e.g. `/api/v1/namespaces/*/pods` |
| **Redirect rules** | URL patterns → mock server; save on server and push to the extension |
| **API routing** | Per-path routing to handlers vs in-memory operator CR store |
| **Operator mocks** | Import CRDs from cluster and bulk-seed mock custom resources |

Admin API: `http://localhost:8443/api/admin/*` (traffic, responses, redirect-rules, traffic-routing, schemas, mock-seed, cluster status).

## Operator mocks & API routing

Use the admin dashboard tabs:

| Tab | Purpose |
|-----|--------|
| **API routing** | Map path patterns → saved JSON handlers, in-memory CR store, or 404 |
| **Operator mocks** | Discover CRDs from cluster (`oc login`), import selected types, bulk-seed instances |

Cluster access runs **on the server** (same kubeconfig as your shell). The browser never sees credentials.


## Persistent storage

Optional file-backed resources under `./data`. See [PERSISTENT_STORAGE.md](PERSISTENT_STORAGE.md).

| Variable | Default | Description |
|----------|---------|-------------|
| `API_PORT` | `8443` | Server port (use `8444` if another process occupies 8443) |
| `PERSISTENT_STORAGE_ENABLED` | `false` | Load/save resources from `./data` |
| `GENERATE_MOCK_DATA` | `true` | Seed random resources on startup |

## Project layout

```
src/                    NestJS API + admin module
admin-ui/               React admin dashboard (Vite → public/admin/)
public/admin/           Built admin static assets (served at /admin)
browser-extension/      Chrome extension (redirect + bridge)
examples/               Sample CRDs, controllers, hooks
```

## Browser extension

See [browser-extension/README.md](browser-extension/README.md).

## Podman (container)

Requires [Podman](https://podman.io/) and [podman-compose](https://github.com/containers/podman-compose) (`brew install podman podman-compose`).

```bash
./start.sh                    # or: make start
./scripts/compose.sh logs -f  # or: make logs
./scripts/compose.sh down     # or: make stop
```

## License

MIT
