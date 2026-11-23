# examples/

Sample CRD and resource YAML files. Place these in `data/` and set `PERSISTENT_STORAGE_ENABLED=true` to load them on startup.

## Files

- `database-crd.yaml` — example CRD for a Database custom resource
- `autoscaler-crd.yaml` — example CRD for an AutoScaler custom resource
- `deployment-cascade.yaml` — sample Deployment
- `new-node.yaml` — sample Node

## Usage

```bash
cp examples/database-crd.yaml data/
# restart server — CRD will be available via the apiextensions API
```

To simulate lifecycle transitions for custom resources, add a state machine definition in `data/state-machines/`. See [../data/state-machines/odf-lifecycle.yaml](../data/state-machines/odf-lifecycle.yaml) for the format.
