import { Injectable, Inject, forwardRef, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Namespace,
  CustomResourceDefinition,
  CustomResource,
} from '../../types';
import { PersistentStorageService } from './persistent-storage.service';
import { WatchService } from './watch.service';
import { registerPluralKind } from '../../common/path-match';

@Injectable()
export class DataService implements OnModuleInit {
  private crds: Map<string, CustomResourceDefinition> = new Map();
  private customResources: Map<string, CustomResource[]> = new Map();

  constructor(
    private configService: ConfigService,
    @Inject(forwardRef(() => PersistentStorageService))
    private persistentStorage: PersistentStorageService,
    private watchService: WatchService,
  ) {}

  onModuleInit() {
    this.initializeData();
  }

  private initializeData() {
    console.log('🔄 Initializing mock data (CR-only store)...');
    this.loadFromPersistentStorage();
    for (const name of ['default', 'openshift-storage', 'openshift-operators', 'openshift-console', 'openshift-monitoring', 'openshift-machine-api', 'openshift-local-storage', 'openshift-config-managed', 'open-cluster-management', 'multicluster-engine', 'open-cluster-management-agent', 'open-cluster-management-agent-addon', 'local-cluster', 'managed-1']) {
      if (!this.getCustomResource('v1', 'Namespace', name)) {
        this.upsertResource({
          apiVersion: 'v1',
          kind: 'Namespace',
          metadata: { name } as any,
          status: { phase: 'Active' },
        }, true);
      }
    }
    this.seedACMResources();
    console.log(`✅ CRDs: ${this.crds.size}, custom resources: ${this.countCustomResources()}`);
  }

  private countCustomResources(): number {
    let n = 0;
    this.customResources.forEach((r) => (n += r.length));
    return n;
  }

  private loadFromPersistentStorage(): void {
    if (!this.persistentStorage.isEnabled()) return;
    try {
      const resources = this.persistentStorage.loadAllResources();
      for (const resource of resources) {
        try {
          if (resource.kind === 'CustomResourceDefinition') {
            this.registerCRD(resource as CustomResourceDefinition);
            continue;
          }
          this.upsertResource(resource as CustomResource, true);
        } catch (error) {
          console.error(`⚠️  Load error:`, (error as Error).message);
        }
      }
    } catch (error) {
      console.error('⚠️  Persistent storage load failed:', (error as Error).message);
    }
  }

  upsertResource(resource: CustomResource, silent = false): CustomResource {
    const store = this.getResourceStore(resource.kind, resource.apiVersion);
    if (!store) {
      throw new Error(`Unknown resource kind: ${resource.kind} (${resource.apiVersion})`);
    }
    const meta = resource.metadata;
    if (!meta) throw new Error('Resource metadata is required');

    const index = store.findIndex(
      (r) => r.metadata?.name === meta.name && r.metadata?.namespace === meta.namespace,
    );
    const isCreate = index < 0;
    meta.resourceVersion = this.watchService.nextResourceVersion();
    if (isCreate) {
      meta.uid = meta.uid || this.generateUID();
      meta.creationTimestamp = meta.creationTimestamp || new Date().toISOString();
      store.push(resource);
    } else {
      store[index] = resource;
    }

    if (!silent) {
      this.watchService.emit(isCreate ? 'ADDED' : 'MODIFIED', resource as unknown as Record<string, unknown>);
    }
    return resource;
  }

  deleteResource(kind: string, name: string, namespace?: string, apiVersion?: string): CustomResource | null {
    const store = this.getResourceStore(kind, apiVersion);
    if (!store) return null;
    const index = store.findIndex(
      (r) => r.metadata?.name === name && (namespace ? r.metadata?.namespace === namespace : true),
    );
    if (index < 0) return null;
    const [removed] = store.splice(index, 1);
    this.watchService.emit('DELETED', removed as unknown as Record<string, unknown>);
    return removed;
  }

  deleteResourcesByLabel(labelKey: string, labelValue: string): number {
    let removed = 0;
    for (const [key, store] of this.customResources.entries()) {
      const kept = store.filter((r) => r.metadata?.labels?.[labelKey] !== labelValue);
      removed += store.length - kept.length;
      this.customResources.set(key, kept);
    }
    return removed;
  }

  private getResourceStore(kind: string, apiVersion?: string): CustomResource[] | null {
    if (apiVersion) {
      const crdKey = `${apiVersion}/${kind}`;
      if (!this.customResources.has(crdKey)) {
        this.customResources.set(crdKey, []);
      }
      return this.customResources.get(crdKey)!;
    }
    return null;
  }

  private generateUID(): string {
    return crypto.randomUUID();
  }

  registerCRD(crd: CustomResourceDefinition): void {
    const key = `${crd.spec.group}/${crd.spec.names.kind}`;
    this.crds.set(key, crd);
    const storageVersion =
      crd.spec.versions.find((v) => v.storage)?.name ?? crd.spec.versions[0]?.name;
    const apiVersion = `${crd.spec.group}/${storageVersion}`;
    const crdKey = `${apiVersion}/${crd.spec.names.kind}`;
    if (!this.customResources.has(crdKey)) {
      this.customResources.set(crdKey, []);
    }
    registerPluralKind(crd.spec.names.plural, crd.spec.names.kind);
    console.log(`✅ Registered CRD: ${crd.spec.names.kind}`);
  }

  getAllCRDs(): CustomResourceDefinition[] {
    return Array.from(this.crds.values());
  }

  // ponytail: linear scan of aliases, add a Map if list grows past ~5
  private static readonly API_ALIASES: [string, string][] = [
    ['clusterview.open-cluster-management.io/v1', 'cluster.open-cluster-management.io/v1'],
  ];

  getCustomResources(apiVersion: string, kind: string, namespace?: string): CustomResource[] {
    const key = `${apiVersion}/${kind}`;
    let resources = this.customResources.get(key) || [];
    if (resources.length === 0) {
      const alias = DataService.API_ALIASES.find(([from]) => from === apiVersion);
      if (alias) resources = this.customResources.get(`${alias[1]}/${kind}`) || [];
    }
    if (namespace) {
      return resources.filter((r) => r.metadata?.namespace === namespace);
    }
    return resources;
  }

  getCustomResource(
    apiVersion: string,
    kind: string,
    name: string,
    namespace?: string,
  ): CustomResource | undefined {
    return this.getCustomResources(apiVersion, kind, namespace)
      .find((r) => r.metadata?.name === name);
  }

  getAllNamespaces(): Namespace[] {
    return this.getCustomResources('v1', 'Namespace') as unknown as Namespace[];
  }

  private seedACMResources() {
    const plurals: Record<string, string> = {
      multiclusterhubs: 'MultiClusterHub',
      multiclusterengines: 'MultiClusterEngine',
      managedclusters: 'ManagedCluster',
      managedclusterinfos: 'ManagedClusterInfo',
      managedclustersets: 'ManagedClusterSet',
      managedclustersetbindings: 'ManagedClusterSetBinding',
      managedclusteraddons: 'ManagedClusterAddOn',
      clustermanagementaddons: 'ClusterManagementAddOn',
      clusterdeployments: 'ClusterDeployment',
      clusterimagesets: 'ClusterImageSet',
      clusterpools: 'ClusterPool',
      clusterclaims: 'ClusterClaim',
      clusterprovisions: 'ClusterProvision',
      clustercurators: 'ClusterCurator',
      placementrules: 'PlacementRule',
      placements: 'Placement',
      placementdecisions: 'PlacementDecision',
      placementbindings: 'PlacementBinding',
      policies: 'Policy',
      policysets: 'PolicySet',
      policyautomations: 'PolicyAutomation',
      policyreports: 'PolicyReport',
      channels: 'Channel',
      gitopsclusters: 'GitOpsCluster',
      helmreleases: 'HelmRelease',
      applications: 'Application',
      applicationsets: 'ApplicationSet',
      discoveredclusters: 'DiscoveredCluster',
      discoveryconfigs: 'DiscoveryConfig',
      agentclusterinstalls: 'AgentClusterInstall',
      agents: 'Agent',
      agentserviceconfigs: 'AgentServiceConfig',
      infraenvs: 'InfraEnv',
      nmstateconfigs: 'NMStateConfig',
      baremetalhosts: 'BareMetalHost',
      hostedclusters: 'HostedCluster',
      nodepools: 'NodePool',
      agentmachines: 'AgentMachine',
      searches: 'Search',
      submarinerconfigs: 'SubmarinerConfig',
      subscriptionreports: 'SubscriptionReport',
      multiclusterglobalhubs: 'MulticlusterGlobalHub',
      multiclusterroleassignments: 'MulticlusterRoleAssignment',
      selfsubjectaccessreviews: 'SelfSubjectAccessReview',
      tokenreviews: 'TokenReview',
      certificatesigningrequests: 'CertificateSigningRequest',
      ansiblejobs: 'AnsibleJob',
      ansibleworkflows: 'AnsibleWorkflow',
      // Hive
      machinepools: 'MachinePool',
      // Argo
      argocds: 'ArgoCD',
      // OLM v1
      clusterextensions: 'ClusterExtension',
      // config.openshift.io
      authentications: 'Authentication',
      // MCO / ODF DR
      drpolicies: 'DRPolicy',
      drclusters: 'DRCluster',
      drclusterconfigs: 'DRClusterConfig',
      drplacementcontrols: 'DRPlacementControl',
      volumereplicationgroups: 'VolumeReplicationGroup',
      mirrorpeers: 'MirrorPeer',
      protectedapplicationviews: 'ProtectedApplicationView',
      storagesystems: 'StorageSystem',
      storageclusters: 'StorageCluster',
      cephclusters: 'CephCluster',
      // MCO-specific
      s3configurations: 'S3Configuration',
      managedclusterview: 'ManagedClusterView',
      managedclusterviews: 'ManagedClusterView',
      managedclusteractions: 'ManagedClusterAction',
      multiclusterobservabilities: 'MultiClusterObservability',
      storageclasses: 'StorageClass',
      clusterserviceversions: 'ClusterServiceVersion',
      consoleplugins: 'ConsolePlugin',
      consoles: 'Console',
    };
    for (const [p, k] of Object.entries(plurals)) registerPluralKind(p, k);

    const seed = (r: CustomResource) => {
      if (!this.getCustomResource(r.apiVersion, r.kind, r.metadata!.name, r.metadata!.namespace)) {
        this.upsertResource(r, true);
      }
    };

    seed({
      apiVersion: 'operator.open-cluster-management.io/v1',
      kind: 'MultiClusterHub',
      metadata: { name: 'multiclusterhub', namespace: 'open-cluster-management' } as any,
      spec: { overrides: { components: [] } },
      status: { currentVersion: '2.12.0', phase: 'Running' },
    });

    seed({
      apiVersion: 'multicluster.openshift.io/v1',
      kind: 'MultiClusterEngine',
      metadata: { name: 'multiclusterengine', namespace: 'multicluster-engine' } as any,
      spec: {},
      status: { currentVersion: '2.7.0', phase: 'Available', conditions: [{ type: 'Available', status: 'True' }] },
    });

    seed({
      apiVersion: 'cluster.open-cluster-management.io/v1',
      kind: 'ManagedCluster',
      metadata: {
        name: 'local-cluster',
        labels: { 'local-cluster': 'true', name: 'local-cluster', cloud: 'Other', vendor: 'OpenShift' },
      } as any,
      spec: { hubAcceptsClient: true, leaseDurationSeconds: 60 },
      status: {
        conditions: [
          { type: 'ManagedClusterConditionAvailable', status: 'True', reason: 'ManagedClusterAvailable' },
          { type: 'ManagedClusterJoined', status: 'True', reason: 'ManagedClusterJoined' },
          { type: 'HubAcceptedManagedCluster', status: 'True', reason: 'HubClusterAdminAccepted' },
        ],
        version: { kubernetes: 'v1.31.0' },
        clusterClaims: [
          { name: 'id.k8s.io', value: 'local-cluster' },
          { name: 'platform.open-cluster-management.io', value: 'Other' },
          { name: 'product.open-cluster-management.io', value: 'OpenShift' },
        ],
      },
    });

    seed({
      apiVersion: 'internal.open-cluster-management.io/v1beta1',
      kind: 'ManagedClusterInfo',
      metadata: { name: 'local-cluster', namespace: 'local-cluster' } as any,
      spec: {},
      status: {
        conditions: [{ type: 'ManagedClusterInfoSynced', status: 'True' }],
        version: 'v1.31.0',
        kubeVendor: 'OpenShift',
        cloudVendor: 'Other',
        consoleURL: 'https://localhost:9000',
      },
    });

    seed({
      apiVersion: 'config.openshift.io/v1',
      kind: 'Infrastructure',
      metadata: { name: 'cluster' } as any,
      spec: {},
      status: {
        platform: 'None',
        platformStatus: { type: 'None' },
        controlPlaneTopology: 'HighlyAvailable',
        infrastructureTopology: 'HighlyAvailable',
        apiServerURL: 'https://localhost:8443',
      },
    });

    seed({
      apiVersion: 'config.openshift.io/v1',
      kind: 'ClusterVersion',
      metadata: { name: 'version' } as any,
      spec: { clusterID: 'mock-00000000-0000-0000-0000-000000000000', channel: 'stable-4.17' },
      status: {
        desired: { version: '4.17.0' },
        history: [{ state: 'Completed', version: '4.17.0' }],
        conditions: [
          { type: 'Available', status: 'True' },
          { type: 'Progressing', status: 'False' },
        ],
      },
    });

    seed({
      apiVersion: 'operator.openshift.io/v1',
      kind: 'Console',
      metadata: { name: 'cluster' } as any,
      spec: {
        managementState: 'Managed',
        logLevel: 'Normal',
        plugins: ['odf-console'],
      },
      status: {
        conditions: [
          { type: 'Available', status: 'True', lastTransitionTime: '2024-01-01T00:00:00Z' },
        ],
      },
    });
  }

  getAllResources(): CustomResource[] {
    const all: CustomResource[] = [];
    for (const store of this.customResources.values()) {
      all.push(...store);
    }
    return all;
  }
}
