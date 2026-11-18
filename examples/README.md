# Mock K8s API Server v2.0 - Examples

This directory contains example CRDs and controllers to demonstrate the new features.

## Quick Start

1. Start the server:
```bash
./scripts/compose.sh up -d
```

2. Apply a CRD:
```bash
npm run cli -- apply -f examples/database-crd.yaml
```

3. Register a controller:
```bash
npm run cli -- controller:register examples/database-controller.js
```

4. Watch the controller work:
```bash
./scripts/compose.sh logs -f
```

5. List custom resources:
```bash
npm run cli -- get databases --all-namespaces
```

## Examples

### Database CRD (`database-crd.yaml`)
A simple database custom resource with provisioning states.

**Apply it:**
```bash
npm run cli -- apply -f examples/database-crd.yaml
```

**Controller** (`database-controller.js`):
- Transitions databases through: pending -> provisioning -> ready
- Generates endpoint URLs
- Runs every 5 seconds

**Register it:**
```bash
npm run cli -- controller:register examples/database-controller.js
```

**Check status:**
```bash
npm run cli -- get databases -n default
```

### AutoScaler CRD (`autoscaler-crd.yaml`)
Custom autoscaler that simulates metric-based scaling.

**Apply it:**
```bash
npm run cli -- apply -f examples/autoscaler-crd.yaml
```

**Controller** (`autoscaler-controller.js`):
- Simulates scaling decisions based on metrics
- Updates replica counts
- Respects min/max boundaries
- Runs every 10 seconds

**Register it:**
```bash
npm run cli -- controller:register examples/autoscaler-controller.js
```

**Watch it scale:**
```bash
# List autoscalers
npm run cli -- get autoscalers -n default

# Trigger manually
npm run cli -- controller:trigger autoscaler-controller

# View logs
./scripts/compose.sh logs -f | grep AutoScaler
```

## Creating Your Own

### 1. Define a CRD

```yaml
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: myresources.mygroup.com
spec:
  group: mygroup.com
  names:
    kind: MyResource
    plural: myresources
    singular: myresource
  scope: Namespaced
  versions:
    - name: v1
      served: true
      storage: true
```

### 2. Create a Controller

```javascript
module.exports = {
  name: 'my-controller',
  apiVersion: 'mygroup.com/v1',
  kind: 'MyResource',
  interval: 5000, // milliseconds

  async handler(resources, dataService) {
    for (const resource of resources) {
      // Your logic here
      // Mutate resource.spec or resource.status
      
      // Save changes
      dataService.upsertResource(resource);
    }
  },
};
```

### 3. Apply and Register

```bash
npm run cli -- apply -f my-crd.yaml
npm run cli -- controller:register my-controller.js
```

## Controller API

Controllers have access to:

- **resources**: Array of custom resources of the specified kind
- **dataService**: Service with methods:
  - `upsertResource(resource)` - Create or update
  - `deleteResource(kind, name, namespace, apiVersion)` - Delete
  - `getCustomResources(apiVersion, kind, namespace?)` - Query
  - `getAllPods(namespace?)` - Get pods
  - `getAllDeployments(namespace?)` - Get deployments
  - etc.

## Tips

- Controllers run on intervals - keep them fast!
- Use `console.log()` to debug - logs appear in server output
- Test controllers before deploying in production
- Controllers survive server restarts if loaded from `./controllers/` directory
