# Persistent Storage

The mock Kubernetes API server now supports persistent storage of resources using JSON/YAML files. This allows you to define resources that persist across server restarts.

## Features

- 📁 **File-based storage** - Store resources in JSON or YAML format
- 🔄 **Auto-load on startup** - Resources are automatically loaded when the server starts
- 🎯 **CLI management** - Import, export, and manage resource files via CLI
- 🔀 **Flexible modes** - Use only persistent storage or combine with generated mock data

## Quick Start

### 1. Enable Persistent Storage

Create a `.env` file in the project root:

```bash
PERSISTENT_STORAGE_ENABLED=true
STORAGE_DIR=./data
GENERATE_MOCK_DATA=false  # Set to false to only use persistent storage
```

### 2. Create Resource Files

The server will create a `data/` directory on first run. Place your resource files there:

**Example: `data/my-deployment.json`**
```json
{
  "apiVersion": "apps/v1",
  "kind": "Deployment",
  "metadata": {
    "name": "my-app",
    "namespace": "default"
  },
  "spec": {
    "replicas": 3,
    "selector": {
      "matchLabels": {
        "app": "my-app"
      }
    },
    "template": {
      "metadata": {
        "labels": {
          "app": "my-app"
        }
      },
      "spec": {
        "containers": [
          {
            "name": "nginx",
            "image": "nginx:latest",
            "ports": [{ "containerPort": 80 }]
          }
        ]
      }
    }
  }
}
```

**Example: `data/odf-storage.yaml`**
```yaml
apiVersion: ocs.openshift.io/v1
kind: StorageCluster
metadata:
  name: ocs-cluster
  namespace: openshift-storage
  labels:
    cluster.ocs.openshift.io/openshift-storage: ""
spec:
  manageNodes: false
  monDataDirHostPath: /var/lib/rook
  resources:
    cephCluster:
      monCount: 3
  externalStorage:
    defaultStorageClass: true
    defaultVirtualizationStorageClass: true
```

### 3. Start the Server

```bash
npm run start:dev
```

The server will load all resources from the `data/` directory.

## CLI Commands

### Generate a Resource Template

```bash
# Generate a pod template
mock-kubectl generate pod --name my-pod -o pod.yaml

# Generate a deployment
mock-kubectl generate deployment --name my-app -o deployment.yaml

# Generate a StorageCluster (ODF)
mock-kubectl generate storagecluster --name odf-cluster -o storagecluster.json

# Available kinds: pod, deployment, service, storagecluster, namespace
```

### Import Resources

Import a local file into persistent storage:

```bash
# Import a single file
mock-kubectl import my-deployment.yaml

# Import with custom filename in storage
mock-kubectl import local-file.json --name deployment-prod.json
```

### Export Resources

Export resources from the running server to files:

```bash
# Export a specific resource
mock-kubectl export deployment my-app -n default -o my-app.yaml

# Export all resources to the storage directory
mock-kubectl export-all --format json
```

### Manage Storage

```bash
# List all resource files
mock-kubectl storage:list

# Show storage information
mock-kubectl storage:info

# Delete a resource file
mock-kubectl storage:delete my-deployment.json
```

## Directory Structure

```
data/
├── README.md                    # Auto-generated documentation
├── examples/                    # Example resource files
│   └── example-deployment.json
├── deployment-my-app.json       # Your resource files
├── storagecluster-odf.yaml
└── namespace-production.json
```

## Supported Formats

### JSON

```json
{
  "apiVersion": "v1",
  "kind": "Pod",
  "metadata": { "name": "my-pod", "namespace": "default" },
  "spec": { "containers": [{"name": "nginx", "image": "nginx"}] }
}
```

### YAML (Single Document)

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: my-pod
  namespace: default
spec:
  containers:
    - name: nginx
      image: nginx
```

### YAML (Multi-Document)

You can define multiple resources in a single YAML file separated by `---`:

```yaml
---
apiVersion: v1
kind: Namespace
metadata:
  name: my-app
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  namespace: my-app
spec:
  replicas: 3
  ...
---
apiVersion: v1
kind: Service
metadata:
  name: web
  namespace: my-app
spec:
  ...
```

## Configuration Options

Environment variables (in `.env` file):

```bash
# Enable/disable persistent storage
PERSISTENT_STORAGE_ENABLED=true

# Storage directory path (relative or absolute)
STORAGE_DIR=./data

# Generate mock data to supplement persistent storage
# Set to false to ONLY use persistent storage
GENERATE_MOCK_DATA=false

# Mock data counts (only used if GENERATE_MOCK_DATA=true)
NUM_PODS=10
NUM_DEPLOYMENTS=5
NUM_SERVICES=5
NUM_NODES=1
NUM_NAMESPACES=5
```

## Workflow Examples

### Example 1: Pure Persistent Storage

Use only resources from files, no generated data:

```bash
# 1. Configure
echo "PERSISTENT_STORAGE_ENABLED=true" > .env
echo "GENERATE_MOCK_DATA=false" >> .env

# 2. Generate templates
mock-kubectl generate namespace --name prod -o data/namespace-prod.json
mock-kubectl generate deployment --name api --namespace prod -o data/deployment-api.json
mock-kubectl generate service --name api --namespace prod -o data/service-api.json

# 3. Edit the files as needed
vi data/deployment-api.json

# 4. Start server
npm run start:dev

# Resources from data/ are now available via API!
```

### Example 2: Export Current State

Capture current resources to files for later use:

```bash
# Export all current resources
mock-kubectl export-all --format yaml

# Now all resources are saved in data/
# Restart server - resources will be reloaded
npm run start:dev
```

### Example 3: ODF Testing

Create a persistent ODF storage cluster:

```bash
# Generate template
mock-kubectl generate storagecluster \
  --name ocs-cluster \
  --namespace openshift-storage \
  -o data/odf-cluster.yaml

# Edit to match your needs
vi data/odf-cluster.yaml

# Start server
npm run start:dev

# Now test with browser extension
# Add redirect rule: */apis/ocs.openshift.io/* -> http://localhost:8443
```

### Example 4: Create with Console Headers

Create resources with browser-style headers (for testing browser extension):

```bash
# Create a deployment with impersonation headers
mock-kubectl create data/my-deployment.yaml \
  --impersonate-user admin@example.com \
  --impersonate-group developers admins \
  --csrf-token abc123

# The CLI will show the headers sent (matching browser fetch)
```

## Hot Reload

Currently, changes to files in the `data/` directory require a server restart. The resources are loaded once on startup.

To reload:

```bash
# Restart the dev server (auto-restarts on code changes)
npm run start:dev

# Or restart production
npm run start:prod
```

## File Naming Conventions

While any filename works, we recommend:

- `{kind}-{name}.json` - Example: `deployment-nginx.json`
- `{kind}-{name}.yaml` - Example: `pod-redis.yaml`
- Descriptive names - Example: `odf-storage-cluster.yaml`

## Troubleshooting

### Resources not loading

1. Check server logs for parsing errors:
   ```bash
   npm run start:dev
   # Look for "⚠️  Error loading..." messages
   ```

2. Validate JSON/YAML syntax:
   ```bash
   # For JSON
   cat data/my-file.json | jq

   # For YAML
   cat data/my-file.yaml | yq
   ```

3. Check file permissions:
   ```bash
   ls -la data/
   # Files should be readable
   ```

### Storage directory not created

Ensure `PERSISTENT_STORAGE_ENABLED=true` in your `.env` file, then restart the server.

### Duplicate resources

If you have the same resource in persistent storage and also generate mock data, the persistent storage version takes precedence (it's loaded first).

To avoid duplicates:
```bash
GENERATE_MOCK_DATA=false  # Only use persistent storage
```

## Advanced Usage

### Programmatic Import

You can also use the API directly:

```bash
curl -X POST http://localhost:8443/api/storage/import \
  -H "Content-Type: application/json" \
  -d '{
    "filename": "my-resources.json",
    "resources": [{
      "apiVersion": "v1",
      "kind": "Pod",
      "metadata": {"name": "test", "namespace": "default"},
      "spec": {"containers": [{"name": "nginx", "image": "nginx"}]}
    }]
  }'
```

### Storage API Endpoints

- `GET /api/storage/info` - Get storage information
- `GET /api/storage/files` - List all resource files
- `POST /api/storage/import` - Import resources
- `POST /api/storage/export-all` - Export all resources
- `DELETE /api/storage/files/:filename` - Delete a file

## Best Practices

1. **Version Control**: Commit your `data/` directory (excluding generated data) to git for team sharing

2. **Organize by Environment**: Use subdirectories or prefixes
   ```
   data/
   ├── prod-namespace.yaml
   ├── prod-deployment.yaml
   ├── dev-namespace.yaml
   └── dev-deployment.yaml
   ```

3. **Use Templates**: Generate templates, then customize
   ```bash
   mock-kubectl generate deployment --name app -o template.yaml
   # Edit template.yaml
   cp template.yaml data/deployment-v1.yaml
   ```

4. **Clean Exports**: When exporting, metadata like `uid`, `resourceVersion`, etc. are automatically removed

5. **Multi-document YAML**: Use for related resources
   ```yaml
   # app-stack.yaml
   ---
   # Namespace
   ---
   # Deployment
   ---
   # Service
   ```

## Migration from Generated Data

If you currently use generated mock data and want to switch to persistent storage:

```bash
# 1. Export current state
mock-kubectl export-all --format yaml

# 2. Review and clean up generated files in data/
ls data/

# 3. Disable mock generation
echo "GENERATE_MOCK_DATA=false" >> .env

# 4. Restart server
npm run start:dev
```

## See Also

- [Browser Extension Setup](browser-extension/README.md)
- [CLI Usage Guide](USAGE_GUIDE.md)
- [Quick Start](QUICK_START.md)
