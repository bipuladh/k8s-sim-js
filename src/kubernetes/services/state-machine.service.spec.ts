import { WatchService } from './watch.service';
import { DataService } from './data.service';
import { StateMachineService, StateMachineDefinition } from './state-machine.service';
import { CustomResource } from '../../types';

jest.useFakeTimers();

function createServices() {
  const watchService = new WatchService();

  const mockPersistentStorage = { isEnabled: () => false, loadAllResources: () => [] };
  const mockConfigService = { get: (key: string, fallback?: string) => fallback ?? '' };
  const dataService = new (DataService as any)(mockConfigService, mockPersistentStorage, watchService);
  // Skip full onModuleInit (skips loading from persistent storage which we already disabled)
  // Just initialize the namespace list so getResourceStore doesn't fail
  (dataService as any).initializeData();

  const stateMachine = new (StateMachineService as any)(dataService, watchService);
  // Wire up the ADDED event listener (normally done in onModuleInit, but we skip loadFromDisk)
  watchService.events.on('mutation', (evt: { type: string; apiVersion: string; kind: string; name?: string; namespace?: string }) => {
    if (evt.type === 'ADDED') {
      (stateMachine as any).onResourceCreated(evt.apiVersion, evt.kind, evt.name, evt.namespace);
    }
  });

  return { watchService, dataService, stateMachine };
}

function addDef(sm: StateMachineService, def: Omit<StateMachineDefinition, 'id'>) {
  sm.addDefinition(def);
}

function upsertResource(ds: DataService, resource: CustomResource): CustomResource {
  return ds.upsertResource(resource);
}

function getResource(ds: DataService, apiVersion: string, kind: string, name: string, ns?: string) {
  return ds.getCustomResource(apiVersion, kind, name, ns);
}

function listResources(ds: DataService, apiVersion: string, kind: string, ns?: string) {
  return ds.getCustomResources(apiVersion, kind, ns);
}

describe('StateMachineService', () => {
  afterEach(() => {
    jest.clearAllTimers();
  });

  describe('patch transitions', () => {
    it('applies a status patch after the configured delay', () => {
      const { dataService, stateMachine } = createServices();
      addDef(stateMachine, {
        apiVersion: 'test.io/v1',
        kind: 'Widget',
        transitions: [
          { delay: 1000, patch: { status: { phase: 'Ready' } } },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'test.io/v1',
        kind: 'Widget',
        metadata: { name: 'w1', namespace: 'default' } as any,
      });

      expect(getResource(dataService, 'test.io/v1', 'Widget', 'w1', 'default')?.status).toBeUndefined();

      jest.advanceTimersByTime(1000);

      const updated = getResource(dataService, 'test.io/v1', 'Widget', 'w1', 'default');
      expect(updated?.status).toEqual({ phase: 'Ready' });
    });

    it('applies multiple transitions in sequence', () => {
      const { dataService, stateMachine } = createServices();
      addDef(stateMachine, {
        apiVersion: 'test.io/v1',
        kind: 'Widget',
        transitions: [
          { delay: 500, patch: { status: { phase: 'Progressing' } } },
          { delay: 2000, patch: { status: { phase: 'Ready' } } },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'test.io/v1',
        kind: 'Widget',
        metadata: { name: 'w1', namespace: 'default' } as any,
      });

      jest.advanceTimersByTime(500);
      expect(getResource(dataService, 'test.io/v1', 'Widget', 'w1', 'default')?.status).toEqual({ phase: 'Progressing' });

      jest.advanceTimersByTime(1500);
      expect(getResource(dataService, 'test.io/v1', 'Widget', 'w1', 'default')?.status).toEqual({ phase: 'Ready' });
    });
  });

  describe('child resource creation', () => {
    it('creates child resources from a transition', () => {
      const { dataService, stateMachine } = createServices();
      addDef(stateMachine, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        transitions: [
          {
            delay: 100,
            creates: [
              {
                apiVersion: 'child.io/v1',
                kind: 'Child',
                metadata: { name: 'child-1', namespace: 'ns1' },
                spec: { size: 3 },
              },
            ],
          },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        metadata: { name: 'p1', namespace: 'ns1' } as any,
      });

      expect(listResources(dataService, 'child.io/v1', 'Child', 'ns1')).toHaveLength(0);

      jest.advanceTimersByTime(100);

      const children = listResources(dataService, 'child.io/v1', 'Child', 'ns1');
      expect(children).toHaveLength(1);
      expect(children[0].metadata?.name).toBe('child-1');
      expect(children[0].spec).toEqual({ size: 3 });
    });

    it('injects ownerReferences when ownerRef is true', () => {
      const { dataService, stateMachine } = createServices();
      addDef(stateMachine, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        transitions: [
          {
            delay: 100,
            creates: [
              {
                apiVersion: 'child.io/v1',
                kind: 'Child',
                metadata: { name: 'owned-child' },
                ownerRef: true,
              },
            ],
          },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        metadata: { name: 'p1', namespace: 'ns1' } as any,
      });

      jest.advanceTimersByTime(100);

      const child = getResource(dataService, 'child.io/v1', 'Child', 'owned-child', 'ns1');
      expect(child?.metadata?.ownerReferences).toHaveLength(1);
      expect(child?.metadata?.ownerReferences?.[0]).toMatchObject({
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        name: 'p1',
      });
      expect(child?.metadata?.ownerReferences?.[0].uid).toBeDefined();
    });

    it('propagates metadata labels to child resources', () => {
      const { dataService, stateMachine } = createServices();
      addDef(stateMachine, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        transitions: [
          {
            delay: 100,
            creates: [
              {
                apiVersion: 'child.io/v1',
                kind: 'Child',
                metadata: { name: 'labeled-child', labels: { 'app': 'test', 'tier': 'backend' } },
              },
            ],
          },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        metadata: { name: 'p1', namespace: 'ns1' } as any,
      });

      jest.advanceTimersByTime(100);

      const child = getResource(dataService, 'child.io/v1', 'Child', 'labeled-child', 'ns1');
      expect(child?.metadata?.labels).toEqual({ app: 'test', tier: 'backend' });
    });

    it('interpolates ${parent.metadata.namespace} and ${parent.metadata.name}', () => {
      const { dataService, stateMachine } = createServices();
      addDef(stateMachine, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        transitions: [
          {
            delay: 100,
            creates: [
              {
                apiVersion: 'child.io/v1',
                kind: 'Child',
                metadata: {
                  name: '${parent.metadata.name}-child',
                  namespace: '${parent.metadata.namespace}',
                },
              },
            ],
          },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        metadata: { name: 'my-parent', namespace: 'my-ns' } as any,
      });

      jest.advanceTimersByTime(100);

      const child = getResource(dataService, 'child.io/v1', 'Child', 'my-parent-child', 'my-ns');
      expect(child).toBeDefined();
      expect(child?.metadata?.name).toBe('my-parent-child');
      expect(child?.metadata?.namespace).toBe('my-ns');
    });
  });

  describe('cascade', () => {
    it('child ADDED event triggers child state machine', () => {
      const { dataService, stateMachine } = createServices();

      addDef(stateMachine, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        transitions: [
          {
            delay: 100,
            creates: [
              { apiVersion: 'child.io/v1', kind: 'Child', metadata: { name: 'c1' } },
            ],
          },
        ],
      });

      addDef(stateMachine, {
        apiVersion: 'child.io/v1',
        kind: 'Child',
        transitions: [
          { delay: 200, patch: { status: { phase: 'ChildReady' } } },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        metadata: { name: 'p1', namespace: 'ns1' } as any,
      });

      jest.advanceTimersByTime(100);
      const child = getResource(dataService, 'child.io/v1', 'Child', 'c1', 'ns1');
      expect(child).toBeDefined();
      expect(child?.status).toBeUndefined();

      jest.advanceTimersByTime(200);
      const updatedChild = getResource(dataService, 'child.io/v1', 'Child', 'c1', 'ns1');
      expect(updatedChild?.status).toEqual({ phase: 'ChildReady' });
    });

    it('supports multi-level cascade (grandchild creation)', () => {
      const { dataService, stateMachine } = createServices();

      addDef(stateMachine, {
        apiVersion: 'level1.io/v1',
        kind: 'L1',
        transitions: [
          { delay: 100, creates: [{ apiVersion: 'level2.io/v1', kind: 'L2', metadata: { name: 'l2' } }] },
        ],
      });

      addDef(stateMachine, {
        apiVersion: 'level2.io/v1',
        kind: 'L2',
        transitions: [
          { delay: 100, creates: [{ apiVersion: 'level3.io/v1', kind: 'L3', metadata: { name: 'l3' } }] },
        ],
      });

      addDef(stateMachine, {
        apiVersion: 'level3.io/v1',
        kind: 'L3',
        transitions: [
          { delay: 100, patch: { status: { phase: 'Done' } } },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'level1.io/v1',
        kind: 'L1',
        metadata: { name: 'root', namespace: 'ns' } as any,
      });

      jest.advanceTimersByTime(100);
      expect(getResource(dataService, 'level2.io/v1', 'L2', 'l2', 'ns')).toBeDefined();

      jest.advanceTimersByTime(100);
      expect(getResource(dataService, 'level3.io/v1', 'L3', 'l3', 'ns')).toBeDefined();

      jest.advanceTimersByTime(100);
      expect(getResource(dataService, 'level3.io/v1', 'L3', 'l3', 'ns')?.status).toEqual({ phase: 'Done' });
    });
  });

  describe('ODF lifecycle', () => {
    function setupODFDefinitions(sm: StateMachineService) {
      addDef(sm, {
        apiVersion: 'ocs.openshift.io/v1',
        kind: 'StorageCluster',
        transitions: [
          {
            delay: 1000,
            patch: { status: { phase: 'Progressing' } },
            creates: [
              {
                apiVersion: 'ceph.rook.io/v1',
                kind: 'CephCluster',
                metadata: { name: 'ocs-storagecluster-cephcluster', namespace: '${parent.metadata.namespace}' },
                ownerRef: true,
                spec: { cephVersion: { image: 'quay.io/ceph/ceph:v18' } },
              },
              {
                apiVersion: 'noobaa.io/v1alpha1',
                kind: 'NooBaa',
                metadata: { name: 'noobaa', namespace: '${parent.metadata.namespace}' },
                ownerRef: true,
              },
            ],
          },
          {
            delay: 5000,
            patch: { status: { phase: 'Ready' } },
          },
        ],
      });

      addDef(sm, {
        apiVersion: 'ceph.rook.io/v1',
        kind: 'CephCluster',
        transitions: [
          { delay: 1000, patch: { status: { phase: 'Progressing', state: 'Creating' } } },
          {
            delay: 3000,
            patch: { status: { phase: 'Ready', state: 'Created', ceph: { health: 'HEALTH_OK' } } },
            creates: [
              {
                apiVersion: 'ceph.rook.io/v1',
                kind: 'CephBlockPool',
                metadata: { name: 'ocs-storagecluster-cephblockpool', namespace: '${parent.metadata.namespace}' },
                ownerRef: true,
                spec: { replicated: { size: 3 } },
              },
            ],
          },
        ],
      });

      addDef(sm, {
        apiVersion: 'noobaa.io/v1alpha1',
        kind: 'NooBaa',
        transitions: [
          { delay: 1000, patch: { status: { phase: 'Connecting' } } },
          { delay: 3000, patch: { status: { phase: 'Ready' } } },
        ],
      });
    }

    it('creating StorageCluster spawns CephCluster and NooBaa at t=1s', () => {
      const { dataService, stateMachine } = createServices();
      setupODFDefinitions(stateMachine);

      upsertResource(dataService, {
        apiVersion: 'ocs.openshift.io/v1',
        kind: 'StorageCluster',
        metadata: { name: 'ocs-storagecluster', namespace: 'openshift-storage' } as any,
        spec: {},
      });

      jest.advanceTimersByTime(1000);

      expect(getResource(dataService, 'ocs.openshift.io/v1', 'StorageCluster', 'ocs-storagecluster', 'openshift-storage')?.status)
        .toEqual({ phase: 'Progressing' });

      const ceph = getResource(dataService, 'ceph.rook.io/v1', 'CephCluster', 'ocs-storagecluster-cephcluster', 'openshift-storage');
      expect(ceph).toBeDefined();
      expect(ceph?.metadata?.ownerReferences?.[0].kind).toBe('StorageCluster');

      const noobaa = getResource(dataService, 'noobaa.io/v1alpha1', 'NooBaa', 'noobaa', 'openshift-storage');
      expect(noobaa).toBeDefined();
      expect(noobaa?.metadata?.ownerReferences?.[0].kind).toBe('StorageCluster');
    });

    it('CephCluster transitions Progressing → Ready and spawns CephBlockPool', () => {
      const { dataService, stateMachine } = createServices();
      setupODFDefinitions(stateMachine);

      upsertResource(dataService, {
        apiVersion: 'ocs.openshift.io/v1',
        kind: 'StorageCluster',
        metadata: { name: 'ocs-storagecluster', namespace: 'openshift-storage' } as any,
      });

      // t=1s: StorageCluster → Progressing, creates CephCluster + NooBaa
      jest.advanceTimersByTime(1000);

      // t=2s: CephCluster at Progressing (1s after its creation at t=1s)
      jest.advanceTimersByTime(1000);
      expect(getResource(dataService, 'ceph.rook.io/v1', 'CephCluster', 'ocs-storagecluster-cephcluster', 'openshift-storage')?.status)
        .toMatchObject({ phase: 'Progressing', state: 'Creating' });

      // t=4s: CephCluster at Ready (3s after creation), spawns CephBlockPool
      jest.advanceTimersByTime(2000);
      expect(getResource(dataService, 'ceph.rook.io/v1', 'CephCluster', 'ocs-storagecluster-cephcluster', 'openshift-storage')?.status)
        .toMatchObject({ phase: 'Ready', state: 'Created', ceph: { health: 'HEALTH_OK' } });

      const pool = getResource(dataService, 'ceph.rook.io/v1', 'CephBlockPool', 'ocs-storagecluster-cephblockpool', 'openshift-storage');
      expect(pool).toBeDefined();
      expect(pool?.spec).toEqual({ replicated: { size: 3 } });
      expect(pool?.metadata?.ownerReferences?.[0].kind).toBe('CephCluster');
    });

    it('NooBaa transitions Connecting → Ready', () => {
      const { dataService, stateMachine } = createServices();
      setupODFDefinitions(stateMachine);

      upsertResource(dataService, {
        apiVersion: 'ocs.openshift.io/v1',
        kind: 'StorageCluster',
        metadata: { name: 'ocs-storagecluster', namespace: 'openshift-storage' } as any,
      });

      // t=1s: StorageCluster creates NooBaa
      jest.advanceTimersByTime(1000);

      // t=2s: NooBaa at Connecting
      jest.advanceTimersByTime(1000);
      expect(getResource(dataService, 'noobaa.io/v1alpha1', 'NooBaa', 'noobaa', 'openshift-storage')?.status)
        .toEqual({ phase: 'Connecting' });

      // t=4s: NooBaa at Ready
      jest.advanceTimersByTime(2000);
      expect(getResource(dataService, 'noobaa.io/v1alpha1', 'NooBaa', 'noobaa', 'openshift-storage')?.status)
        .toEqual({ phase: 'Ready' });
    });

    it('StorageCluster reaches Ready at t=5s', () => {
      const { dataService, stateMachine } = createServices();
      setupODFDefinitions(stateMachine);

      upsertResource(dataService, {
        apiVersion: 'ocs.openshift.io/v1',
        kind: 'StorageCluster',
        metadata: { name: 'ocs-storagecluster', namespace: 'openshift-storage' } as any,
      });

      jest.advanceTimersByTime(5000);

      expect(getResource(dataService, 'ocs.openshift.io/v1', 'StorageCluster', 'ocs-storagecluster', 'openshift-storage')?.status)
        .toEqual({ phase: 'Ready' });
    });

    it('full ODF tree exists after all transitions complete', () => {
      const { dataService, stateMachine } = createServices();
      setupODFDefinitions(stateMachine);

      upsertResource(dataService, {
        apiVersion: 'ocs.openshift.io/v1',
        kind: 'StorageCluster',
        metadata: { name: 'ocs-storagecluster', namespace: 'openshift-storage' } as any,
      });

      jest.advanceTimersByTime(10000);

      const ns = 'openshift-storage';
      expect(getResource(dataService, 'ocs.openshift.io/v1', 'StorageCluster', 'ocs-storagecluster', ns)?.status)
        .toMatchObject({ phase: 'Ready' });
      expect(getResource(dataService, 'ceph.rook.io/v1', 'CephCluster', 'ocs-storagecluster-cephcluster', ns)?.status)
        .toMatchObject({ phase: 'Ready' });
      expect(getResource(dataService, 'noobaa.io/v1alpha1', 'NooBaa', 'noobaa', ns)?.status)
        .toMatchObject({ phase: 'Ready' });
      expect(getResource(dataService, 'ceph.rook.io/v1', 'CephBlockPool', 'ocs-storagecluster-cephblockpool', ns))
        .toBeDefined();
    });
  });

  describe('LSO lifecycle', () => {
    function setupLSODefinitions(sm: StateMachineService) {
      addDef(sm, {
        apiVersion: 'local.storage.openshift.io/v1alpha1',
        kind: 'LocalVolumeDiscovery',
        transitions: [
          {
            delay: 500,
            patch: { status: { phase: 'Discovering' } },
            creates: [
              {
                apiVersion: 'local.storage.openshift.io/v1alpha1',
                kind: 'LocalVolumeDiscoveryResult',
                metadata: {
                  name: 'discovery-result-node-1',
                  labels: { 'discovery-result-node': 'node-1' },
                },
                spec: { nodeName: 'node-1' },
                status: {
                  discoveredDevices: [
                    {
                      deviceID: '/dev/disk/by-id/mock-sdb',
                      path: '/dev/sdb',
                      model: 'MOCK_SSD',
                      vendor: 'MOCK',
                      serial: 'SN001',
                      fstype: '',
                      size: 3840755982336,
                      type: 'disk',
                      property: 'NonRotational',
                      status: { state: 'Available' },
                    },
                  ],
                },
              },
              {
                apiVersion: 'local.storage.openshift.io/v1alpha1',
                kind: 'LocalVolumeDiscoveryResult',
                metadata: {
                  name: 'discovery-result-node-2',
                  labels: { 'discovery-result-node': 'node-2' },
                },
                spec: { nodeName: 'node-2' },
                status: {
                  discoveredDevices: [
                    {
                      deviceID: '/dev/disk/by-id/mock-sdb',
                      path: '/dev/sdb',
                      model: 'MOCK_SSD',
                      vendor: 'MOCK',
                      serial: 'SN002',
                      fstype: '',
                      size: 3840755982336,
                      type: 'disk',
                      property: 'NonRotational',
                      status: { state: 'Available' },
                    },
                  ],
                },
              },
            ],
          },
          {
            delay: 2000,
            patch: { status: { phase: 'Succeeded' } },
          },
        ],
      });

      addDef(sm, {
        apiVersion: 'local.storage.openshift.io/v1alpha1',
        kind: 'LocalVolumeSet',
        transitions: [
          {
            delay: 500,
            patch: { status: { totalProvisionedDeviceCount: 2, conditions: [{ type: 'DaemonSetsAvailable', status: 'True' }] } },
            creates: [
              {
                apiVersion: 'storage.k8s.io/v1',
                kind: 'StorageClass',
                metadata: { name: '${parent.metadata.name}', namespace: null },
                provisioner: 'kubernetes.io/no-provisioner',
                volumeBindingMode: 'WaitForFirstConsumer',
                reclaimPolicy: 'Delete',
              } as any,
              {
                apiVersion: 'v1',
                kind: 'PersistentVolume',
                metadata: { name: 'local-pv-node-1-sdb', namespace: null },
                spec: {
                  capacity: { storage: '3576Gi' },
                  volumeMode: 'Block',
                  accessModes: ['ReadWriteOnce'],
                  storageClassName: 'ibm-spectrum-fusion-local',
                  local: { path: '/dev/sdb' },
                  nodeAffinity: { required: { nodeSelectorTerms: [{ matchExpressions: [{ key: 'kubernetes.io/hostname', operator: 'In', values: ['node-1'] }] }] } },
                },
                status: { phase: 'Available' },
              },
              {
                apiVersion: 'v1',
                kind: 'PersistentVolume',
                metadata: { name: 'local-pv-node-2-sdb', namespace: null },
                spec: {
                  capacity: { storage: '3576Gi' },
                  volumeMode: 'Block',
                  accessModes: ['ReadWriteOnce'],
                  storageClassName: 'ibm-spectrum-fusion-local',
                  local: { path: '/dev/sdb' },
                  nodeAffinity: { required: { nodeSelectorTerms: [{ matchExpressions: [{ key: 'kubernetes.io/hostname', operator: 'In', values: ['node-2'] }] }] } },
                },
                status: { phase: 'Available' },
              },
            ],
          },
          {
            delay: 2000,
            patch: { status: { totalProvisionedDeviceCount: 2, conditions: [{ type: 'DaemonSetsAvailable', status: 'True' }, { type: 'Available', status: 'True' }] } },
          },
        ],
      });
    }

    it('user-created LVD triggers operator to spawn LVDResults with labels and disk data', () => {
      const { dataService, stateMachine } = createServices();
      setupLSODefinitions(stateMachine);

      // Wizard creates LVD — state machine reacts to the ADDED event
      upsertResource(dataService, {
        apiVersion: 'local.storage.openshift.io/v1alpha1',
        kind: 'LocalVolumeDiscovery',
        metadata: { name: 'auto-discover-devices', namespace: 'openshift-local-storage' } as any,
        spec: {},
      });

      jest.advanceTimersByTime(500);

      const lvd = getResource(dataService, 'local.storage.openshift.io/v1alpha1', 'LocalVolumeDiscovery', 'auto-discover-devices', 'openshift-local-storage');
      expect(lvd?.status).toEqual({ phase: 'Discovering' });

      const results = listResources(dataService, 'local.storage.openshift.io/v1alpha1', 'LocalVolumeDiscoveryResult', 'openshift-local-storage');
      expect(results).toHaveLength(2);

      const r1 = results.find(r => r.metadata?.name === 'discovery-result-node-1');
      expect(r1?.metadata?.labels?.['discovery-result-node']).toBe('node-1');
      expect((r1?.spec as any)?.nodeName).toBe('node-1');
      expect((r1?.status as any)?.discoveredDevices).toHaveLength(1);
      expect((r1?.status as any)?.discoveredDevices[0].status.state).toBe('Available');
      expect((r1?.status as any)?.discoveredDevices[0].size).toBe(3840755982336);
    });

    it('user-created LVD transitions Discovering → Succeeded', () => {
      const { dataService, stateMachine } = createServices();
      setupLSODefinitions(stateMachine);

      upsertResource(dataService, {
        apiVersion: 'local.storage.openshift.io/v1alpha1',
        kind: 'LocalVolumeDiscovery',
        metadata: { name: 'auto-discover-devices', namespace: 'openshift-local-storage' } as any,
      });

      jest.advanceTimersByTime(2000);

      const lvd = getResource(dataService, 'local.storage.openshift.io/v1alpha1', 'LocalVolumeDiscovery', 'auto-discover-devices', 'openshift-local-storage');
      expect(lvd?.status).toEqual({ phase: 'Succeeded' });
    });

    it('user-created LVS transitions to Available and provisions StorageClass + PVs', () => {
      const { dataService, stateMachine } = createServices();
      setupLSODefinitions(stateMachine);

      upsertResource(dataService, {
        apiVersion: 'local.storage.openshift.io/v1alpha1',
        kind: 'LocalVolumeSet',
        metadata: { name: 'ibm-spectrum-fusion-local', namespace: 'openshift-local-storage' } as any,
        spec: { storageClassName: 'ibm-spectrum-fusion-local', volumeMode: 'Block' },
      });

      jest.advanceTimersByTime(500);

      const lvs1 = getResource(dataService, 'local.storage.openshift.io/v1alpha1', 'LocalVolumeSet', 'ibm-spectrum-fusion-local', 'openshift-local-storage');
      expect((lvs1?.status as any)?.totalProvisionedDeviceCount).toBe(2);

      // StorageClass created (cluster-scoped, no namespace)
      const sc = getResource(dataService, 'storage.k8s.io/v1', 'StorageClass', 'ibm-spectrum-fusion-local');
      expect(sc).toBeDefined();
      expect(sc?.metadata?.namespace).toBeUndefined();
      expect((sc as any)?.provisioner).toBe('kubernetes.io/no-provisioner');
      expect((sc as any)?.volumeBindingMode).toBe('WaitForFirstConsumer');

      // PVs created (cluster-scoped, no namespace)
      const pvs = listResources(dataService, 'v1', 'PersistentVolume');
      expect(pvs).toHaveLength(2);
      for (const pv of pvs) {
        expect(pv.metadata?.namespace).toBeUndefined();
        expect((pv.spec as any)?.storageClassName).toBe('ibm-spectrum-fusion-local');
        expect((pv.spec as any)?.volumeMode).toBe('Block');
        expect((pv.status as any)?.phase).toBe('Available');
      }

      jest.advanceTimersByTime(1500);
      const lvs2 = getResource(dataService, 'local.storage.openshift.io/v1alpha1', 'LocalVolumeSet', 'ibm-spectrum-fusion-local', 'openshift-local-storage');
      expect((lvs2?.status as any)?.conditions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: 'DaemonSetsAvailable', status: 'True' }),
          expect.objectContaining({ type: 'Available', status: 'True' }),
        ]),
      );
    });
  });

  describe('edge cases', () => {
    it('does not crash when parent is deleted before transition fires', () => {
      const { dataService, stateMachine } = createServices();
      addDef(stateMachine, {
        apiVersion: 'test.io/v1',
        kind: 'Widget',
        transitions: [
          { delay: 1000, patch: { status: { phase: 'Ready' } } },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'test.io/v1',
        kind: 'Widget',
        metadata: { name: 'w1', namespace: 'default' } as any,
      });

      dataService.deleteResource('Widget', 'w1', 'default', 'test.io/v1');

      expect(() => jest.advanceTimersByTime(1000)).not.toThrow();
    });

    it('transition with only creates and no patch works', () => {
      const { dataService, stateMachine } = createServices();
      addDef(stateMachine, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        transitions: [
          {
            delay: 100,
            creates: [
              { apiVersion: 'child.io/v1', kind: 'Child', metadata: { name: 'c1' } },
            ],
          },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        metadata: { name: 'p1', namespace: 'ns1' } as any,
      });

      jest.advanceTimersByTime(100);

      expect(getResource(dataService, 'child.io/v1', 'Child', 'c1', 'ns1')).toBeDefined();
    });

    it('child inherits parent namespace when template namespace is not set', () => {
      const { dataService, stateMachine } = createServices();
      addDef(stateMachine, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        transitions: [
          {
            delay: 100,
            creates: [
              { apiVersion: 'child.io/v1', kind: 'Child', metadata: { name: 'c1' } },
            ],
          },
        ],
      });

      upsertResource(dataService, {
        apiVersion: 'parent.io/v1',
        kind: 'Parent',
        metadata: { name: 'p1', namespace: 'custom-ns' } as any,
      });

      jest.advanceTimersByTime(100);

      const child = getResource(dataService, 'child.io/v1', 'Child', 'c1', 'custom-ns');
      expect(child).toBeDefined();
      expect(child?.metadata?.namespace).toBe('custom-ns');
    });
  });

  describe('HCI wizard flow (end-to-end)', () => {
    function setupAllDefinitions(sm: StateMachineService) {
      // LSO state machines
      addDef(sm, {
        apiVersion: 'local.storage.openshift.io/v1alpha1',
        kind: 'LocalVolumeDiscovery',
        transitions: [
          {
            delay: 500,
            patch: { status: { phase: 'Discovering' } },
            creates: [
              {
                apiVersion: 'local.storage.openshift.io/v1alpha1',
                kind: 'LocalVolumeDiscoveryResult',
                metadata: { name: 'discovery-result-node-1', labels: { 'discovery-result-node': 'node-1' } },
                spec: { nodeName: 'node-1' },
                status: { discoveredDevices: [{ deviceID: '/dev/sdb', path: '/dev/sdb', size: 3840755982336, type: 'disk', property: 'NonRotational', status: { state: 'Available' }, model: 'SSD', vendor: 'MOCK', serial: 'SN1', fstype: '' }] },
              },
            ],
          },
          { delay: 2000, patch: { status: { phase: 'Succeeded' } } },
        ],
      });

      addDef(sm, {
        apiVersion: 'local.storage.openshift.io/v1alpha1',
        kind: 'LocalVolumeSet',
        transitions: [
          {
            delay: 500,
            patch: { status: { conditions: [{ type: 'Available', status: 'True' }] } },
            creates: [
              {
                apiVersion: 'storage.k8s.io/v1',
                kind: 'StorageClass',
                metadata: { name: '${parent.metadata.name}', namespace: null },
                provisioner: 'kubernetes.io/no-provisioner',
                volumeBindingMode: 'WaitForFirstConsumer',
              } as any,
              {
                apiVersion: 'v1',
                kind: 'PersistentVolume',
                metadata: { name: 'local-pv-1', namespace: null },
                spec: { capacity: { storage: '3576Gi' }, volumeMode: 'Block', storageClassName: 'ibm-spectrum-fusion-local', local: { path: '/dev/sdb' } },
                status: { phase: 'Available' },
              },
            ],
          },
        ],
      });

      // ODF state machines
      addDef(sm, {
        apiVersion: 'ocs.openshift.io/v1',
        kind: 'StorageCluster',
        transitions: [
          {
            delay: 1000,
            patch: { status: { phase: 'Progressing' } },
            creates: [
              { apiVersion: 'ceph.rook.io/v1', kind: 'CephCluster', metadata: { name: 'cephcluster', namespace: '${parent.metadata.namespace}' }, ownerRef: true },
              { apiVersion: 'noobaa.io/v1alpha1', kind: 'NooBaa', metadata: { name: 'noobaa', namespace: '${parent.metadata.namespace}' }, ownerRef: true },
            ],
          },
          { delay: 5000, patch: { status: { phase: 'Ready' } } },
        ],
      });

      addDef(sm, {
        apiVersion: 'ceph.rook.io/v1',
        kind: 'CephCluster',
        transitions: [
          { delay: 1000, patch: { status: { phase: 'Progressing' } } },
          { delay: 3000, patch: { status: { phase: 'Ready', ceph: { health: 'HEALTH_OK' } } } },
        ],
      });

      addDef(sm, {
        apiVersion: 'noobaa.io/v1alpha1',
        kind: 'NooBaa',
        transitions: [
          { delay: 1000, patch: { status: { phase: 'Connecting' } } },
          { delay: 3000, patch: { status: { phase: 'Ready' } } },
        ],
      });
    }

    it('simulates full wizard: user creates LVD → LVS → StorageCluster, operators handle the rest', () => {
      const { dataService, stateMachine } = createServices();
      setupAllDefinitions(stateMachine);

      const ns = 'openshift-storage';
      const lsoNs = 'openshift-local-storage';

      // Step 1: Wizard creates LocalVolumeDiscovery
      upsertResource(dataService, {
        apiVersion: 'local.storage.openshift.io/v1alpha1',
        kind: 'LocalVolumeDiscovery',
        metadata: { name: 'auto-discover-devices', namespace: lsoNs } as any,
        spec: { nodeSelector: { nodeSelectorTerms: [{ matchExpressions: [{ key: 'kubernetes.io/hostname', operator: 'In', values: ['node-1'] }] }] } },
      });

      jest.advanceTimersByTime(500);

      // LSO operator created LVDResults
      const lvdResults = listResources(dataService, 'local.storage.openshift.io/v1alpha1', 'LocalVolumeDiscoveryResult', lsoNs);
      expect(lvdResults).toHaveLength(1);
      expect(lvdResults[0].metadata?.labels?.['discovery-result-node']).toBe('node-1');

      jest.advanceTimersByTime(1500);

      // LVD reached Succeeded
      expect(getResource(dataService, 'local.storage.openshift.io/v1alpha1', 'LocalVolumeDiscovery', 'auto-discover-devices', lsoNs)?.status)
        .toEqual({ phase: 'Succeeded' });

      // Step 2: Wizard creates LocalVolumeSet
      upsertResource(dataService, {
        apiVersion: 'local.storage.openshift.io/v1alpha1',
        kind: 'LocalVolumeSet',
        metadata: { name: 'ibm-spectrum-fusion-local', namespace: lsoNs } as any,
        spec: { storageClassName: 'ibm-spectrum-fusion-local', volumeMode: 'Block' },
      });

      jest.advanceTimersByTime(500);

      // LSO operator marked LVS Available + created StorageClass and PVs
      const lvs = getResource(dataService, 'local.storage.openshift.io/v1alpha1', 'LocalVolumeSet', 'ibm-spectrum-fusion-local', lsoNs);
      expect((lvs?.status as Record<string, unknown>)?.conditions).toEqual(
        expect.arrayContaining([expect.objectContaining({ type: 'Available', status: 'True' })]),
      );

      const sc = getResource(dataService, 'storage.k8s.io/v1', 'StorageClass', 'ibm-spectrum-fusion-local');
      expect(sc).toBeDefined();
      expect((sc as any)?.provisioner).toBe('kubernetes.io/no-provisioner');

      const pvs = listResources(dataService, 'v1', 'PersistentVolume');
      expect(pvs.length).toBeGreaterThanOrEqual(1);
      expect(pvs[0].metadata?.namespace).toBeUndefined();

      // Step 3: Wizard creates StorageCluster (final step)
      upsertResource(dataService, {
        apiVersion: 'ocs.openshift.io/v1',
        kind: 'StorageCluster',
        metadata: { name: 'ocs-storagecluster', namespace: ns } as any,
        spec: { hostNetwork: true },
      });

      // t=1s: OCS operator creates CephCluster + NooBaa
      jest.advanceTimersByTime(1000);
      expect(getResource(dataService, 'ocs.openshift.io/v1', 'StorageCluster', 'ocs-storagecluster', ns)?.status)
        .toEqual({ phase: 'Progressing' });
      expect(getResource(dataService, 'ceph.rook.io/v1', 'CephCluster', 'cephcluster', ns)).toBeDefined();
      expect(getResource(dataService, 'noobaa.io/v1alpha1', 'NooBaa', 'noobaa', ns)).toBeDefined();

      // t=5s: everything settles
      jest.advanceTimersByTime(4000);
      expect(getResource(dataService, 'ocs.openshift.io/v1', 'StorageCluster', 'ocs-storagecluster', ns)?.status)
        .toEqual({ phase: 'Ready' });
      expect(getResource(dataService, 'ceph.rook.io/v1', 'CephCluster', 'cephcluster', ns)?.status)
        .toMatchObject({ phase: 'Ready', ceph: { health: 'HEALTH_OK' } });
      expect(getResource(dataService, 'noobaa.io/v1alpha1', 'NooBaa', 'noobaa', ns)?.status)
        .toEqual({ phase: 'Ready' });
    });
  });
});
