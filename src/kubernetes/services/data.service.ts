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
    if (this.getCustomResources('v1', 'Namespace').length === 0) {
      for (const name of ['default', 'openshift-storage', 'openshift-operators', 'openshift-console', 'openshift-monitoring', 'openshift-machine-api', 'openshift-local-storage']) {
        this.upsertResource({
          apiVersion: 'v1',
          kind: 'Namespace',
          metadata: { name } as any,
          status: { phase: 'Active' },
        }, true);
      }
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
    return this.getCustomResources('v1', 'Namespace') as unknown as Namespace[];
  }

}
