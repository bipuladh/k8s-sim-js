# Development Guide

This guide covers how to add new simulations, extend the mock server, and test OCP console features against it.

## Setup

```bash
npm install
cp .env.example .env  # or just use the defaults
npm run start:dev      # hot-reload on file changes
```

The server starts on the port in `.env` (`API_PORT`, default 8443). To run the OCP console against it:

```bash
./scripts/start-console.sh ../path-to-console
# Open http://localhost:9000
```

## Architecture at a Glance

```
Browser → OCP Console (localhost:9000) → Bridge binary → Mock server (localhost:8444)
                                                              │
                                               ┌──────────────┼──────────────┐
                                               ▼              ▼              ▼
                                        Console Controller  CR Store    Fallback
                                        (auth, discovery)   (CRUD)     (empty lists)
```

The bridge proxies every K8s API call to `{server}/api/kubernetes/...`. NestJS routes match in controller registration order:

1. `KubernetesConsoleController` — exact-match routes for auth (`selfsubjectaccessreviews`, `tokenreviews`), discovery (`/api`, `/apis`), config (`clusterversions`, `infrastructures`), and user identity
2. `KubernetesRedirectedController` — parameterized CRUD routes (`/apis/:group/:version/:plural/...`) backed by the in-memory CR store
3. `KubernetesFallbackController` — catch-all `*` route that returns empty lists for GET requests and 404 otherwise

The watch middleware in `main.ts` intercepts `?watch=true` GET requests before they hit NestJS routing, streaming events via HTTP chunked transfer.

## Common Tasks

### Adding a New Resource Type

To make a new K8s resource type available to the console:

**1. Register the API group/resource in discovery**

Edit `src/kubernetes/services/api-discovery.service.ts` and add an entry to `GROUP_RESOURCES`:

```typescript
{
  group: 'example.io',
  version: 'v1',
  resources: [
    r('widgets', 'Widget', true, CRUD),   // true = namespaced
  ],
},
```

This makes `GET /apis/example.io/v1` return the resource in its resource list, which the console uses for discovery.

**2. (Optional) Add a CRD**

If the console checks for CRDs (e.g., the OCS plugin does for StorageCluster), add a CRD definition in `data/`:

```yaml
# data/example-crds.yaml
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: widgets.example.io
spec:
  group: example.io
  names: { kind: Widget, plural: widgets, singular: widget }
  scope: Namespaced
  versions: [{ name: v1, served: true, storage: true }]
```

**3. (Optional) Seed instances**

Add seed resources in `data/`:

```yaml
# data/example-resources.yaml
apiVersion: example.io/v1
kind: Widget
metadata:
  name: my-widget
  namespace: default
spec:
  color: blue
```

That's it. The CRUD routes, watch, and API discovery all work automatically — no new controller code needed.

### Simulating Operator Behavior with State Machines

State machines let you simulate what happens after a resource is created — the kind of status transitions and child resource creation that operators do.

Create a file in `data/state-machines/`:

```yaml
# data/state-machines/example-lifecycle.yaml
id: example-widget
apiVersion: example.io/v1
kind: Widget
transitions:
  # 1 second after creation: set status to Progressing
  - delay: 1000
    patch:
      status:
        phase: Progressing

  # 5 seconds after creation: set status to Ready, create a child
  - delay: 5000
    patch:
      status:
        phase: Ready
    creates:
      - apiVersion: example.io/v1
        kind: WidgetStatus
        metadata:
          name: "${parent.metadata.name}-status"
          namespace: "${parent.metadata.namespace}"
        ownerRef: true
        spec:
          widgetName: "${parent.metadata.name}"
```

**Key details:**
- `delay` is in milliseconds from resource creation (not from previous transition)
- `patch` is deep-merged into the existing resource
- `creates` spawns new resources, which can themselves trigger their own state machines
- `${parent.metadata.name}` and `${parent.metadata.namespace}` interpolate from the parent resource
- `ownerRef: true` adds an ownerReference pointing to the parent
- `metadata.namespace: null` creates a cluster-scoped resource
- State machines are loaded on startup from `data/state-machines/*.yaml`

See `data/state-machines/odf-lifecycle.yaml` for a real example (StorageCluster → CephCluster → CephBlockPool chain).

### Adding a Hardcoded Endpoint

For endpoints that need specific response shapes (not generic CRUD), add a method to `KubernetesConsoleController`:

```typescript
@Get('apis/example.io/v1/something-special')
getSomethingSpecial() {
  return {
    apiVersion: 'example.io/v1',
    kind: 'SomethingSpecial',
    // ... exact shape the console expects
  };
}
```

Use this sparingly — only when the console expects a specific shape that the generic CR store can't provide (auth reviews, cluster config singletons, etc.).

### Adding Namespaces

Namespaces are seeded in `data.service.ts` → `initializeData()`. Add to the list:

```typescript
for (const name of ['default', 'openshift-storage', ..., 'your-new-namespace']) {
```

### Handling a New Console Plugin

If you're testing a console plugin (like ODF or ACM):

1. Add its CRDs in `data/your-plugin-crds.yaml`
2. Add seed resources in `data/your-plugin-resources.yaml`
3. Add state machines in `data/state-machines/your-plugin-lifecycle.yaml`
4. Register API groups in `api-discovery.service.ts` if not already there
5. Start the plugin dev server and pass it to the bridge:

```bash
BRIDGE_PLUGINS="your-plugin=http://localhost:9001" ./scripts/start-console.sh ../console
```

## Request Lifecycle

Understanding what happens to a request helps when debugging:

```
GET /api/kubernetes/apis/ocs.openshift.io/v1/namespaces/openshift-storage/storageclusters

1. main.ts watch middleware checks: is ?watch=true? → no, skip
2. NestJS routing tries controllers in order:
   a. KubernetesConsoleController — no matching route → skip
   b. KubernetesRedirectedController — matches /apis/:group/:version/namespaces/:ns/:plural
      → CrApiService.handle('GET', path)
      → DataService.getCustomResources('ocs.openshift.io/v1', 'StorageCluster', 'openshift-storage')
      → returns list
3. If nothing matched: KubernetesFallbackController → empty list or 404
```

For watch requests:

```
GET /api/kubernetes/apis/ocs.openshift.io/v1/storageclusters?watch=true

1. main.ts middleware intercepts (watch=true)
2. Sends current resources as ADDED events
3. Subscribes to WatchService mutation events
4. Streams ADDED/MODIFIED/DELETED as they happen
5. Sends keepalive newlines every 30s
```

## Data Files

All `.yaml` and `.json` files in `data/` are loaded on startup (when `PERSISTENT_STORAGE_ENABLED=true`, which is the default).

**CRDs** (files typically named `*-crds.yaml`):
- Must have `kind: CustomResourceDefinition`
- Registered in the apiextensions API and used to resolve plural → kind mapping

**Resources** (files typically named `*-resources.yaml`):
- Any valid K8s resource with `apiVersion`, `kind`, `metadata.name`
- Multi-document YAML supported (separated by `---`)
- Loaded into the in-memory store

**State machines** (`data/state-machines/*.yaml`):
- Not K8s resources — they're state machine definitions
- Must have `id`, `apiVersion`, `kind`, `transitions`

## Debugging Tips

- Check what the server loaded on startup — look for the `📦 Loaded N resource(s)` and `✅ CRDs:` log lines
- Use `curl -sk https://localhost:8444/api/kubernetes/apis/your.group/v1/yourresources` to test endpoints directly
- The fallback controller adds `X-Mock-Response-Source` header — check it to see where a response came from (`cr-store` vs `empty-list-fallback`)
- If a resource isn't found, verify: (a) the CRD is loaded, (b) the API group is in `api-discovery.service.ts`, (c) the resource `apiVersion` and `kind` match exactly
- State machine not triggering? Check that the `apiVersion` and `kind` in the YAML match the resource being created exactly

## Tests

```bash
npm test                  # run all tests
npm test -- --watch       # watch mode
```

State machine tests are in `src/kubernetes/services/state-machine.service.spec.ts`.
