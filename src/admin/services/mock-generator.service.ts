import { Injectable } from '@nestjs/common';
import { SchemaRegistryEntry, SchemaRegistryService } from './schema-registry.service';
import { DataService } from '../../kubernetes/services/data.service';
import { CustomResource } from '../../types';

const MANAGED_LABEL = 'app.kubernetes.io/managed-by';
const MANAGED_VALUE = 'k8s-fake-api-server';

@Injectable()
export class MockGeneratorService {
  constructor(
    private readonly registry: SchemaRegistryService,
    private readonly dataService: DataService,
  ) {}

  seed(input: {
    group: string;
    version: string;
    kind: string;
    namespace: string;
    count: number;
    namePrefix?: string;
  }): { created: number; names: string[] } {
    const entry = this.registry.getByKind(input.group, input.kind);
    if (!entry) {
      throw new Error(`Kind ${input.kind} not imported. Import CRD in Operator mocks tab first.`);
    }

    const prefix = input.namePrefix ?? `mock-${entry.plural}-`;
    const names: string[] = [];

    for (let i = 0; i < input.count; i++) {
      const name = `${prefix}${i + 1}`;
      const resource: CustomResource = {
        apiVersion: `${input.group}/${input.version}`,
        kind: input.kind,
        metadata: {
          name,
          namespace: input.namespace,
          labels: { [MANAGED_LABEL]: MANAGED_VALUE },
        } as unknown as CustomResource['metadata'],
        spec: this.generateFromSchema(
          (entry.schema as Record<string, unknown> | undefined)?.properties as Record<string, unknown> | undefined
            ? ((entry.schema as Record<string, unknown>).properties as Record<string, unknown>).spec as Record<string, unknown>
            : undefined,
        ),
        status: this.generateFromSchema(
          (entry.schema as Record<string, unknown> | undefined)?.properties
            ? ((entry.schema as Record<string, unknown>).properties as Record<string, unknown>).status as Record<string, unknown>
            : undefined,
        ),
      };
      this.dataService.upsertResource(resource);
      names.push(name);
    }

    return { created: names.length, names };
  }

  cleanupManaged(): number {
    return this.dataService.deleteResourcesByLabel(MANAGED_LABEL, MANAGED_VALUE);
  }

  private generateFromSchema(node?: Record<string, unknown>): Record<string, unknown> {
    if (!node || node.type !== 'object') return {};
    const result: Record<string, unknown> = {};
    const props = (node.properties ?? {}) as Record<string, Record<string, unknown>>;
    const required = (node.required as string[]) ?? [];

    for (const key of required) {
      result[key] = this.generateValue(props[key], key);
    }
    return result;
  }

  private generateValue(node: Record<string, unknown> | undefined, field: string): unknown {
    if (!node) return null;
    const t = node.type as string;
    if (node.enum && Array.isArray(node.enum) && node.enum.length > 0) return node.enum[0];
    if (t === 'string') return `mock-${field}`;
    if (t === 'integer' || t === 'number') return 1;
    if (t === 'boolean') return false;
    if (t === 'array') {
      const items = node.items as Record<string, unknown> | undefined;
      return items ? [this.generateValue(items, field)] : [];
    }
    if (t === 'object') return this.generateFromSchema(node);
    return null;
  }
}
