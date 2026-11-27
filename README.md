# K8s Mock API Server

Mock Kubernetes / OpenShift API server (NestJS) that lets the OpenShift Console boot and function without a real cluster. Seed resources and CRDs from YAML files, simulate operator behavior with state machines, and develop UI features against a fully controllable backend.

## Quick Start

```bash
npm install
npm run start:dev      # API server with hot-reload
```

To run the OpenShift Console against this server:

```bash
# Build the console bridge binary first (one-time):
#   cd ../console && make build-backend

./scripts/start-console.sh ../console
# Console loads at http://localhost:9000
```

The script auto-detects HTTP vs HTTPS (based on whether `certs/` exists) and reads `API_PORT` from `.env`.

### TLS (optional)

```bash
./scripts/gen-certs.sh   # generates self-signed certs in certs/
```

The server uses HTTPS when certs are present, plain HTTP otherwise.

## How It Works

Every request the console makes goes through the bridge to this server at `/api/kubernetes/...`. The server handles it in priority order:

1. **Console controller** — hardcoded auth, discovery, and config endpoints the console needs to boot
2. **Redirected controller** — CRUD routes backed by the in-memory CR store
3. **Fallback controller** — returns empty lists for unknown GETs, 404 for everything else

Resources are stored in memory, seeded from YAML files in `data/` on startup. State machines simulate operator behavior — when a resource is created, timed transitions patch its status and optionally create child resources.

## Features

- **API Discovery** — `/api`, `/apis`, per-group resource lists
- **Full CRUD** — GET, POST, PUT, PATCH (merge + JSON Patch RFC 6902), DELETE
- **Watch** — HTTP long-poll (`?watch=true`) and WebSocket, with filtering by apiVersion/kind/namespace
- **State machines** — YAML-defined lifecycle transitions that simulate operators (create StorageCluster → auto-creates CephCluster, NooBaa, transitions to Ready)
- **CRD loading** — CRDs from `data/` served via apiextensions API
- **Persistent seed data** — YAML/JSON resources loaded from `data/` on startup
- **Prometheus mock** — query, query_range, rules, alerts, silences
- **ACM/MCE mock** — ManagedCluster, search API (GraphQL)

## Configuration

Environment variables (`.env` file):

| Variable | Default | Description |
|----------|---------|-------------|
| `API_PORT` | `8443` | Server port |
| `API_HOST` | `::` | Bind address |
| `PERSISTENT_STORAGE_ENABLED` | `true` | Load resources from `data/` on startup |
| `STORAGE_DIR` | `./data` | Directory for seed YAML/JSON files |

## Project Layout

```
src/
  main.ts                          Server bootstrap, TLS, watch middleware
  kubernetes/
    controllers/
      kubernetes-console.controller.ts   Auth, discovery, config endpoints
      kubernetes-redirected.controller.ts Full CRUD routes → CR store
      kubernetes-fallback.controller.ts   Empty-list fallback, 404
      prometheus.controller.ts            Prometheus API mock
      search.controller.ts               ACM search GraphQL
      olm.controller.ts                  OLM package manifests
    services/
      data.service.ts                In-memory resource store
      cr-api.service.ts              CRUD logic, path parsing, JSON Patch
      api-discovery.service.ts       K8s API group/resource definitions
      watch.service.ts               Watch event bus (WebSocket + HTTP)
      state-machine.service.ts       Timed lifecycle transitions
      persistent-storage.service.ts  YAML/JSON loader from data/
      mock-request-router.service.ts Request → CR store routing
data/
  *-crds.yaml                      CRD definitions
  *-resources.yaml                 Seed resource instances
  state-machines/*.yaml            Lifecycle transition definitions
scripts/
  start-console.sh                 Launch OCP console bridge
  start-acm.sh                     Launch with ACM plugins
  gen-certs.sh                     Generate self-signed TLS certs
```

## License

MIT
