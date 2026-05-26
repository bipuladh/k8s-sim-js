# K8s Fake API Server

Mock Kubernetes / OpenShift API server (NestJS) with a **browser extension** for redirecting UI traffic and an **admin dashboard** for traffic, endpoint overrides, and redirect rules.

## Quick start

```bash
npm install
npm run start:dev          # API at http://localhost:8443/api
npm run build:extension    # Extension package in browser-extension/build/
```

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

Admin API: `http://localhost:8443/api/admin/*` (traffic, overrides, redirect-rules, `POST /api/admin/oc/sync`).

## CLI (`mock-kubectl`)

```bash
npm run build
npm run cli -- get pods -A
npm run cli -- apply -f examples/database-crd.yaml
npm run cli -- controller:list
```

Set `MOCK_K8S_API=http://localhost:8443/api` if needed.

## Sync from a real cluster (`oc`)

With `oc` logged in:

```bash
# Dashboard: "Sync from oc", or:
curl -X POST http://localhost:8443/api/admin/oc/sync \
  -H "Content-Type: application/json" \
  -d '{"namespace":"default"}'
```

Imports namespaces, pods, deployments, and services into the in-memory store.

## Persistent storage

Optional file-backed resources under `./data`. See [PERSISTENT_STORAGE.md](PERSISTENT_STORAGE.md).

| Variable | Default | Description |
|----------|---------|-------------|
| `API_PORT` | `8443` | Server port (use `8444` if Docker Desktop occupies 8443) |
| `PERSISTENT_STORAGE_ENABLED` | `false` | Load/save resources from `./data` |
| `GENERATE_MOCK_DATA` | `true` | Seed random resources on startup |

## Project layout

```
src/                    NestJS API + admin module
public/admin/           Hosted dashboard (HTML/JS/CSS)
browser-extension/      Chrome extension (redirect + bridge)
cli/                    mock-kubectl CLI
examples/               Sample CRDs, controllers, hooks
```

## Browser extension

See [browser-extension/README.md](browser-extension/README.md).

## Docker

```bash
docker-compose up -d
```

## License

MIT
