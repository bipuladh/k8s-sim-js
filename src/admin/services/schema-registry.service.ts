import { Injectable, OnModuleInit } from '@nestjs/common';
import { MockConfigService } from './mock-config.service';
import { DataService } from '../../kubernetes/services/data.service';
import { ClusterClientService } from './cluster-client.service';
import { CustomResourceDefinition } from '../../types';

export interface SchemaRegistryEntry {
  name: string;
  group: string;
  version: string;
  kind: string;
  plural: string;
  scope: string;
  schema?: Record<string, unknown>;
  importedAt: string;
}

@Injectable()
export class SchemaRegistryService implements OnModuleInit {
  private entries: SchemaRegistryEntry[] = [];

  constructor(
    private readonly mockConfig: MockConfigService,
    private readonly dataService: DataService,
    private readonly cluster: ClusterClientService,
  ) {}

  onModuleInit(): void {
    this.load();
    for (const entry of this.entries) {
      this.ensureCrdRegistered(entry);
    }
  }

  list(): SchemaRegistryEntry[] {
    return [...this.entries];
  }

  getByKind(group: string, kind: string): SchemaRegistryEntry | undefined {
    return this.entries.find((e) => e.group === group && e.kind === kind);
  }

  async importFromCluster(crdNames: string[]): Promise<SchemaRegistryEntry[]> {
    const crds = await this.cluster.fetchCrdsByNames(crdNames);
    const imported: SchemaRegistryEntry[] = [];
    const now = new Date().toISOString();

    for (const crd of crds) {
      const storage = crd.spec.versions.find((v) => v.storage) ?? crd.spec.versions[0];
      const entry: SchemaRegistryEntry = {
        name: crd.metadata?.name ?? '',
        group: crd.spec.group,
        version: storage?.name ?? 'v1',
        kind: crd.spec.names.kind,
        plural: crd.spec.names.plural,
        scope: crd.spec.scope,
        schema: storage?.schema?.openAPIV3Schema as Record<string, unknown> | undefined,
        importedAt: now,
      };
      const idx = this.entries.findIndex((e) => e.name === entry.name);
      if (idx >= 0) this.entries[idx] = entry;
      else this.entries.push(entry);
      this.dataService.registerCRD(crd);
      imported.push(entry);
    }

    this.save();
    return imported;
  }

  remove(name: string): boolean {
    const before = this.entries.length;
    this.entries = this.entries.filter((e) => e.name !== name);
    if (this.entries.length === before) return false;
    this.save();
    return true;
  }

  private ensureCrdRegistered(entry: SchemaRegistryEntry): void {
    const crd: CustomResourceDefinition = {
      apiVersion: 'apiextensions.k8s.io/v1',
      kind: 'CustomResourceDefinition',
      metadata: { name: entry.name },
      spec: {
        group: entry.group,
        names: { kind: entry.kind, plural: entry.plural, singular: entry.plural.replace(/s$/, '') },
        scope: entry.scope as 'Namespaced' | 'Cluster',
        versions: [{ name: entry.version, served: true, storage: true, schema: { openAPIV3Schema: entry.schema } }],
      },
    };
    this.dataService.registerCRD(crd);
  }

  private load(): void {
    const raw = this.mockConfig.readJsonFile<SchemaRegistryEntry[]>('schema-registry');
    this.entries = Array.isArray(raw) ? raw : [];
  }

  private save(): void {
    this.mockConfig.writeJsonFile('schema-registry', this.entries);
  }
}
