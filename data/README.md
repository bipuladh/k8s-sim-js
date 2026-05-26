# Persistent Storage for K8s Mock API Server

This directory contains persistent resource definitions that will be loaded when the server starts.

## Directory Structure

- `data/*.json` - Resource files in JSON format
- `data/*.yaml` - Resource files in YAML format
- `data/examples/` - Example resource files

## Usage

1. **Add a resource file:**
   Create a JSON or YAML file with your K8s resource definition.

   Example: `data/my-deployment.json`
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
       ...
     }
   }
   ```

2. **Restart the server:**
   The server will automatically load all resources from this directory on startup.

3. **Using the CLI:**
   ```bash
   # Import a resource file
   mock-kubectl import my-deployment.json

   # Export current resources to files
   mock-kubectl export-all

   # List resource files
   mock-kubectl storage:list
   ```

## Supported Formats

- **JSON** (`.json`)
- **YAML** (`.yaml`, `.yml`)

## Multi-document YAML

You can include multiple resources in a single YAML file separated by `---`:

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
...
```

## Notes

- Resources are loaded once on server startup
- Changes to files require server restart to take effect
- Duplicate resources (same name/namespace) will be merged
