import { Injectable, Inject, forwardRef, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Namespace,
  CustomResourceDefinition,
  CustomResource,
} from '../../types';
import { PersistentStorageService } from './persistent-storage.service';

@Injectable()
export class DataService implements OnModuleInit {
  private namespaces: Namespace[] = [];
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
    console.log('🔄 Initializing mock data (CR-only store)...');
    this.loadFromPersistentStorage();
    if (this.namespaces.length === 0) {
      this.namespaces.push({
        apiVersion: 'v1',
        kind: 'Namespace',
        metadata: {
          name: 'default',
          uid: 'ns-default',
          resourceVersion: '1',
          creationTimestamp: new Date().toISOString(),
        },
      });
    }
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
          if (resource.apiVersion?.includes('/')) {
            this.upsertResource(resource as CustomResource);
          }
        } catch (error) {
          console.error(`⚠️  Load error:`, (error as Error).message);
        }
      }
    } catch (error) {
      console.error('⚠️  Persistent storage load failed:', (error as Error).message);
    }
  }

  upsertResource(resource: CustomResource): CustomResource {
    const store = this.getResourceStore(resource.kind, resource.apiVersion);
    if (!store) {
      throw new Error(`Unknown resource kind: ${resource.kind} (${resource.apiVersion})`);
    }
    const meta = resource.metadata;
    if (!meta) throw new Error('Resource metadata is required');
    const index = store.findIndex(
      (r) => r.metadata?.name === meta.name && r.metadata?.namespace === meta.namespace,
    );
    if (index >= 0) {
      meta.resourceVersion = (parseInt(meta.resourceVersion ?? '0', 10) + 1).toString();
      store[index] = resource;
    } else {
      meta.uid = meta.uid || this.generateUID();
      meta.creationTimestamp = meta.creationTimestamp || new Date().toISOString();
      meta.resourceVersion = '1';
      store.push(resource);
    }
    return resource;
  }

  deleteResource(kind: string, name: string, namespace?: string, apiVersion?: string): boolean {
    const store = this.getResourceStore(kind, apiVersion);
    if (!store) return false;
    const index = store.findIndex(
      (r) => r.metadata?.name === name && (namespace ? r.metadata?.namespace === namespace : true),
    );
    if (index >= 0) {
      store.splice(index, 1);
      return true;
    }
    return false;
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
    if (kind === 'Namespace') return null;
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
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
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
    console.log(`✅ Registered CRD: ${crd.spec.names.kind}`);
  }

  getCRD(group: string, kind: string): CustomResourceDefinition | undefined {
    return this.crds.get(`${group}/${kind}`);
  }

  getAllCRDs(): CustomResourceDefinition[] {
    return Array.from(this.crds.values());
  }

  deleteCRD(group: string, kind: string): boolean {
    return this.crds.delete(`${group}/${kind}`);
  }

  getCustomResources(apiVersion: string, kind: string, namespace?: string): CustomResource[] {
    const key = `${apiVersion}/${kind}`;
    const resources = this.customResources.get(key) || [];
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
    return this.getCustomResources(apiVersion, kind, namespace).find((r) => r.metadata?.name === name);
  }

  getAllNamespaces(): Namespace[] {
    return this.namespaces;
  }

  getNamespaceByName(name: string): Namespace | undefined {
    return this.namespaces.find((ns) => ns.metadata?.name === name);
  }
}
