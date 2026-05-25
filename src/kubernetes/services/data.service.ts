import { Injectable, Inject, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Pod,
  Deployment,
  Service,
  Node,
  Namespace,
  ConfigMap,
  Secret,
  StatefulSet,
  DaemonSet,
  CustomResourceDefinition,
  CustomResource,
} from '../../types';
import {
  generateNamespaces,
  generatePods,
  generateDeployments,
  generateServices,
  generateNodes,
  generateConfigMaps,
  generateSecrets,
  generateStatefulSets,
  generateDaemonSets,
  generateDefaultStorageCluster,
} from '../../dataGenerator';
import { PersistentStorageService } from './persistent-storage.service';

type AnyResource = Pod | Deployment | Service | Node | Namespace | ConfigMap | Secret | StatefulSet | DaemonSet | CustomResource;

@Injectable()
export class DataService {
  private namespaces: Namespace[] = [];
  private pods: Pod[] = [];
  private deployments: Deployment[] = [];
  private services: Service[] = [];
  private nodes: Node[] = [];
  private configMaps: ConfigMap[] = [];
  private secrets: Secret[] = [];
  private statefulSets: StatefulSet[] = [];
  private daemonSets: DaemonSet[] = [];

  // CRD support
  private crds: Map<string, CustomResourceDefinition> = new Map();
  private customResources: Map<string, CustomResource[]> = new Map();

  constructor(
    private configService: ConfigService,
    @Inject(forwardRef(() => PersistentStorageService))
    private persistentStorage: PersistentStorageService,
  ) {}

  onModuleInit() {
    this.initializeData();
  }

  private initializeData() {
    console.log('🔄 Initializing Kubernetes data...');

    // Step 1: Load resources from persistent storage
    this.loadFromPersistentStorage();

    // Step 2: Generate mock data if needed
    const shouldGenerateMockData = this.configService.get('GENERATE_MOCK_DATA', 'true') === 'true';

    if (shouldGenerateMockData) {
      console.log('🎲 Generating mock data...');

      const generatorConfig = {
        numPods: parseInt(this.configService.get('NUM_PODS', '10')),
        numDeployments: parseInt(this.configService.get('NUM_DEPLOYMENTS', '5')),
        numServices: parseInt(this.configService.get('NUM_SERVICES', '5')),
        numNodes: parseInt(this.configService.get('NUM_NODES', '1')),
        numNamespaces: parseInt(this.configService.get('NUM_NAMESPACES', '5')),
        numConfigMaps: parseInt(this.configService.get('NUM_CONFIGMAPS', '3')),
        numSecrets: parseInt(this.configService.get('NUM_SECRETS', '3')),
        numStatefulSets: parseInt(this.configService.get('NUM_STATEFULSETS', '2')),
        numDaemonSets: parseInt(this.configService.get('NUM_DAEMONSETS', '1')),
      };

      // Only generate if we don't have any from persistent storage
      if (this.namespaces.length === 0) {
        this.namespaces.push(...generateNamespaces(generatorConfig));
      }

      const namespaceNames = this.namespaces.map((ns) => ns.metadata?.name).filter((n): n is string => n != null);

      if (this.nodes.length === 0) {
        this.nodes.push(...generateNodes(generatorConfig));
      }
      if (this.pods.length === 0) {
        this.pods.push(...generatePods(namespaceNames, generatorConfig));
      }
      if (this.deployments.length === 0) {
        this.deployments.push(...generateDeployments(namespaceNames, generatorConfig));
      }
      if (this.services.length === 0) {
        this.services.push(...generateServices(namespaceNames, generatorConfig));
      }
      if (this.configMaps.length === 0) {
        this.configMaps.push(...generateConfigMaps(namespaceNames, generatorConfig));
      }
      if (this.secrets.length === 0) {
        this.secrets.push(...generateSecrets(namespaceNames, generatorConfig));
      }
      if (this.statefulSets.length === 0) {
        this.statefulSets.push(...generateStatefulSets(namespaceNames, generatorConfig));
      }
      if (this.daemonSets.length === 0) {
        this.daemonSets.push(...generateDaemonSets(namespaceNames, generatorConfig));
      }
    }

    // Step 3: Register default CRDs
    this.registerStorageClusterCRDAndSeed();

    console.log('✅ Data initialization complete!');
    this.printDataSummary();
  }

  private loadFromPersistentStorage(): void {
    if (!this.persistentStorage.isEnabled()) {
      console.log('📁 Persistent storage disabled, skipping file loading');
      return;
    }

    try {
      const resources = this.persistentStorage.loadAllResources();

      for (const resource of resources) {
        try {
          // Handle CRDs specially
          if (resource.kind === 'CustomResourceDefinition') {
            this.registerCRD(resource as CustomResourceDefinition);
            continue;
          }

          // Upsert regular resources
          this.upsertResource(resource as AnyResource);
        } catch (error) {
          console.error(
            `⚠️  Error loading resource ${resource.kind}/${resource.metadata?.name}:`,
            (error as Error).message
          );
        }
      }
    } catch (error) {
      console.error('⚠️  Error loading from persistent storage:', (error as Error).message);
    }
  }

  private printDataSummary(): void {
    console.log('\n📊 Resource Summary:');
    console.log(`   Namespaces: ${this.namespaces.length}`);
    console.log(`   Nodes: ${this.nodes.length}`);
    console.log(`   Pods: ${this.pods.length}`);
    console.log(`   Deployments: ${this.deployments.length}`);
    console.log(`   Services: ${this.services.length}`);
    console.log(`   ConfigMaps: ${this.configMaps.length}`);
    console.log(`   Secrets: ${this.secrets.length}`);
    console.log(`   StatefulSets: ${this.statefulSets.length}`);
    console.log(`   DaemonSets: ${this.daemonSets.length}`);
    console.log(`   CRDs: ${this.crds.size}`);

    let totalCustomResources = 0;
    this.customResources.forEach((resources) => {
      totalCustomResources += resources.length;
    });
    console.log(`   Custom Resources: ${totalCustomResources}\n`);
  }

  private registerStorageClusterCRDAndSeed(): void {
    const storageClusterCRD: CustomResourceDefinition = {
      kind: 'CustomResourceDefinition',
      apiVersion: 'apiextensions.k8s.io/v1',
      metadata: {
        name: 'storageclusters.ocs.openshift.io',
        uid: 'xxxxxxxx-xxxx-4xxx-yxxx-storagecluster',
        resourceVersion: '1',
        creationTimestamp: new Date().toISOString(),
        labels: {},
        annotations: {},
      },
      spec: {
        group: 'ocs.openshift.io',
        names: {
          kind: 'StorageCluster',
          plural: 'storageclusters',
          singular: 'storagecluster',
          shortNames: ['osc'],
        },
        scope: 'Namespaced',
        versions: [
          { name: 'v1', served: true, storage: true },
        ],
      },
      status: {
        conditions: [{
          type: 'Established',
          status: 'True',
          lastTransitionTime: new Date().toISOString(),
        }],
        acceptedNames: { kind: 'StorageCluster', plural: 'storageclusters' },
      },
    };
    this.registerCRD(storageClusterCRD);
    const defaultStorageCluster = generateDefaultStorageCluster();
    const key = 'ocs.openshift.io/v1/StorageCluster';
    const store = this.customResources.get(key);
    if (store) {
      store.push(defaultStorageCluster);
    }
  }

  // Generic CRUD operations
  private getResourceStore(kind: string, apiVersion?: string): AnyResource[] | null {
    switch (kind) {
      case 'Namespace': return this.namespaces;
      case 'Pod': return this.pods;
      case 'Deployment': return this.deployments;
      case 'Service': return this.services;
      case 'Node': return this.nodes;
      case 'ConfigMap': return this.configMaps;
      case 'Secret': return this.secrets;
      case 'StatefulSet': return this.statefulSets;
      case 'DaemonSet': return this.daemonSets;
      default:
        // Check if it's a custom resource
        if (apiVersion) {
          const crdKey = `${apiVersion}/${kind}`;
          return this.customResources.get(crdKey) || null;
        }
        return null;
    }
  }

  // Create/Update resource
  upsertResource(resource: AnyResource): AnyResource {
    const store = this.getResourceStore(resource.kind, resource.apiVersion);
    if (!store) {
      throw new Error(`Unknown resource kind: ${resource.kind}`);
    }

    const meta = resource.metadata;
    if (!meta) throw new Error('Resource metadata is required');
    const index = store.findIndex((r: AnyResource) =>
      r.metadata?.name === meta.name &&
      r.metadata?.namespace === meta.namespace
    );

    if (index >= 0) {
      meta.resourceVersion = (parseInt(meta.resourceVersion ?? '0', 10) + 1).toString();
      store[index] = resource;
    } else {
      meta.uid = meta.uid || this.generateUID();
      meta.creationTimestamp = new Date().toISOString();
      meta.resourceVersion = '1';
      store.push(resource);
    }

    return resource;
  }

  // Delete resource
  deleteResource(kind: string, name: string, namespace?: string, apiVersion?: string): boolean {
    const store = this.getResourceStore(kind, apiVersion);
    if (!store) {
      return false;
    }

    const index = store.findIndex((r: AnyResource) =>
      r.metadata?.name === name &&
      (namespace ? r.metadata?.namespace === namespace : true)
    );

    if (index >= 0) {
      store.splice(index, 1);
      return true;
    }
    return false;
  }

  private generateUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  // CRD Management
  registerCRD(crd: CustomResourceDefinition): void {
    const key = `${crd.spec.group}/${crd.spec.names.kind}`;
    this.crds.set(key, crd);
    
    // Initialize storage for this CRD
    const apiVersion = `${crd.spec.group}/${crd.spec.versions[0].name}`;
    const crdKey = `${apiVersion}/${crd.spec.names.kind}`;
    if (!this.customResources.has(crdKey)) {
      this.customResources.set(crdKey, []);
    }
    
    console.log(`✅ Registered CRD: ${crd.spec.names.kind}`);
  }

  getCRD(group: string, kind: string): CustomResourceDefinition | undefined {
    return this.crds.get(`${group}/${kind}`);
  }

  getAllCRDs(): CustomResourceDefinition[] {
    return Array.from(this.crds.values());
  }

  deleteCRD(group: string, kind: string): boolean {
    const key = `${group}/${kind}`;
    return this.crds.delete(key);
  }

  // Custom Resource Management
  getCustomResources(apiVersion: string, kind: string, namespace?: string): CustomResource[] {
    const key = `${apiVersion}/${kind}`;
    const resources = this.customResources.get(key) || [];
    
    if (namespace) {
      return resources.filter(r => r.metadata?.namespace === namespace);
    }
    return resources;
  }

  getCustomResource(apiVersion: string, kind: string, name: string, namespace?: string): CustomResource | undefined {
    const resources = this.getCustomResources(apiVersion, kind, namespace);
    return resources.find(r => r.metadata?.name === name);
  }

  // Existing methods (unchanged)
  getAllNamespaces(): Namespace[] {
    return this.namespaces;
  }

  getNamespaceByName(name: string): Namespace | undefined {
    return this.namespaces.find((ns) => ns.metadata?.name === name);
  }

  getAllPods(namespace?: string): Pod[] {
    if (namespace) {
      return this.pods.filter((pod) => pod.metadata?.namespace === namespace);
    }
    return this.pods;
  }

  getPodByName(namespace: string, name: string): Pod | undefined {
    return this.pods.find(
      (pod) => pod.metadata?.namespace === namespace && pod.metadata?.name === name,
    );
  }

  getAllDeployments(namespace?: string): Deployment[] {
    if (namespace) {
      return this.deployments.filter((dep) => dep.metadata?.namespace === namespace);
    }
    return this.deployments;
  }

  getDeploymentByName(namespace: string, name: string): Deployment | undefined {
    return this.deployments.find(
      (dep) => dep.metadata?.namespace === namespace && dep.metadata?.name === name,
    );
  }

  getAllServices(namespace?: string): Service[] {
    if (namespace) {
      return this.services.filter((svc) => svc.metadata?.namespace === namespace);
    }
    return this.services;
  }

  getServiceByName(namespace: string, name: string): Service | undefined {
    return this.services.find(
      (svc) => svc.metadata?.namespace === namespace && svc.metadata?.name === name,
    );
  }

  getAllNodes(): Node[] {
    return this.nodes;
  }

  getNodeByName(name: string): Node | undefined {
    return this.nodes.find((node) => node.metadata?.name === name);
  }

  getAllConfigMaps(namespace?: string): ConfigMap[] {
    if (namespace) {
      return this.configMaps.filter((cm) => cm.metadata?.namespace === namespace);
    }
    return this.configMaps;
  }

  getConfigMapByName(namespace: string, name: string): ConfigMap | undefined {
    return this.configMaps.find(
      (cm) => cm.metadata?.namespace === namespace && cm.metadata?.name === name,
    );
  }

  getAllSecrets(namespace?: string): Secret[] {
    if (namespace) {
      return this.secrets.filter((secret) => secret.metadata?.namespace === namespace);
    }
    return this.secrets;
  }

  getSecretByName(namespace: string, name: string): Secret | undefined {
    return this.secrets.find(
      (secret) => secret.metadata?.namespace === namespace && secret.metadata?.name === name,
    );
  }

  getAllStatefulSets(namespace?: string): StatefulSet[] {
    if (namespace) {
      return this.statefulSets.filter((sts) => sts.metadata?.namespace === namespace);
    }
    return this.statefulSets;
  }

  getStatefulSetByName(namespace: string, name: string): StatefulSet | undefined {
    return this.statefulSets.find(
      (sts) => sts.metadata?.namespace === namespace && sts.metadata?.name === name,
    );
  }

  getAllDaemonSets(namespace?: string): DaemonSet[] {
    if (namespace) {
      return this.daemonSets.filter((ds) => ds.metadata?.namespace === namespace);
    }
    return this.daemonSets;
  }

  getDaemonSetByName(namespace: string, name: string): DaemonSet | undefined {
    return this.daemonSets.find(
      (ds) => ds.metadata?.namespace === namespace && ds.metadata?.name === name,
    );
  }
}
