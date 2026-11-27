# data/

Resource files loaded into the in-memory store on server startup (when `PERSISTENT_STORAGE_ENABLED=true`).

## Supported Formats

- **JSON** (`.json`) — single resource object or array
- **YAML** (`.yaml`, `.yml`) — single or multi-document (separated by `---`)

Each resource must have `apiVersion`, `kind`, and `metadata.name`.

## State Machines

`data/state-machines/*.yaml` define lifecycle transitions that simulate operator behavior. See [odf-lifecycle.yaml](state-machines/odf-lifecycle.yaml) and the [Development Guide](../DEVELOPMENT.md#simulating-operator-behavior-with-state-machines) for the format.

## Current Contents

- `odf-crds.yaml` — ODF/OCS/Ceph/NooBaa CRD definitions
- `odf-resources.yaml` — ODF resource instances (StorageClasses, OperatorGroup, CSV)
- `hci-crds.yaml` — HCI CRD definitions
- `hci-resources.yaml` — HCI resource instances
- `acm-cluster-seeds.yaml` — ACM ManagedCluster and related resources
- `acm-mco-seeds.yaml` — ACM MultiClusterObservability resources
- `state-machines/odf-lifecycle.yaml` — StorageCluster → CephCluster → CephBlockPool chain
- `state-machines/lso-lifecycle.yaml` — LocalVolumeDiscovery → discovery results, LocalVolumeSet → StorageClass + PVs
