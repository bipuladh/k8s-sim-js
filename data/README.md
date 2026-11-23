# data/

Resource files loaded into the in-memory store on server startup when `PERSISTENT_STORAGE_ENABLED=true`.

## Supported Formats

- **JSON** (`.json`) — single resource object
- **YAML** (`.yaml`, `.yml`) — single or multi-document (separated by `---`)

Each file must contain a valid K8s resource with `apiVersion`, `kind`, and `metadata.name`.

## State Machines

`data/state-machines/*.yaml` define lifecycle transitions. See [odf-lifecycle.yaml](state-machines/odf-lifecycle.yaml) for the format.

## Current Contents

- `odf-crds.yaml` — ODF CRD definitions (StorageCluster, CephCluster, etc.)
- `odf-resources.yaml` — ODF resource instances
- `state-machines/odf-lifecycle.yaml` — StorageCluster and CephCluster lifecycle transitions
