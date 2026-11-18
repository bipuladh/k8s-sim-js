import { Injectable } from '@nestjs/common';
import { DataService } from './data.service';
import { CustomResource } from '../../types';
import { pluralToKind } from '../../common/path-match';

export interface CrApiResult {
  status: number;
  body: unknown;
}

@Injectable()
export class CrApiService {
  constructor(private readonly dataService: DataService) {}

  canHandle(path: string): boolean {
    return this.parseApisPath(path) !== null;
  }

  handle(method: string, path: string, body?: unknown): CrApiResult | null {
    const parsed = this.parseApisPath(path);
    if (!parsed) return null;

    const m = method.toUpperCase();
    const kind = this.resolveKind(parsed.group, parsed.plural);
    const apiVersion = `${parsed.group}/${parsed.version}`;

    if (m === 'GET' && parsed.name && parsed.namespace) {
      const resource = this.dataService.getCustomResource(
        apiVersion,
        kind,
        parsed.name,
        parsed.namespace,
      );
      if (!resource) {
        return { status: 404, body: { message: `${kind} ${parsed.name} not found` } };
      }
      return { status: 200, body: resource };
    }

    if (m === 'GET' && parsed.namespace && !parsed.name) {
      const items = this.dataService.getCustomResources(apiVersion, kind, parsed.namespace);
      return {
        status: 200,
        body: {
          kind: `${kind}List`,
          apiVersion,
          metadata: { resourceVersion: '1' },
          items,
        },
      };
    }

    if (m === 'GET' && !parsed.namespace && !parsed.name) {
      const items = this.dataService.getCustomResources(apiVersion, kind);
      return {
        status: 200,
        body: {
          kind: `${kind}List`,
          apiVersion,
          metadata: { resourceVersion: '1' },
          items,
        },
      };
    }

    if ((m === 'POST' || m === 'PUT' || m === 'PATCH') && parsed.namespace) {
      const resource = (body ?? {}) as CustomResource;
      resource.apiVersion = apiVersion;
      resource.kind = kind;
      resource.metadata = {
        ...resource.metadata,
        name: parsed.name ?? resource.metadata?.name ?? `mock-${Date.now()}`,
        namespace: parsed.namespace,
      } as CustomResource['metadata'];
      return { status: m === 'POST' ? 201 : 200, body: this.dataService.upsertResource(resource) };
    }

    if (m === 'DELETE' && parsed.name && parsed.namespace) {
      const deleted = this.dataService.deleteResource(
        kind,
        parsed.name,
        parsed.namespace,
        apiVersion,
      );
      if (!deleted) {
        return { status: 404, body: { message: `${kind} ${parsed.name} not found` } };
      }
      return { status: 200, body: { status: 'Success' } };
    }

    return { status: 405, body: { message: `Method ${method} not supported` } };
  }

  private resolveKind(group: string, plural: string): string {
    const crd = this.dataService
      .getAllCRDs()
      .find((c) => c.spec.group === group && c.spec.names.plural === plural);
    return crd?.spec.names.kind ?? pluralToKind(plural);
  }

  private parseApisPath(path: string): {
    group: string;
    version: string;
    namespace?: string;
    plural: string;
    name?: string;
  } | null {
    const pathOnly = path.split('?')[0];
    const prefix = '/api/kubernetes/apis/';
    if (!pathOnly.startsWith(prefix)) return null;

    const rest = pathOnly.slice(prefix.length);
    const namespacedGet = rest.match(
      /^([^/]+)\/([^/]+)\/namespaces\/([^/]+)\/([^/]+)\/([^/]+)$/,
    );
    if (namespacedGet) {
      const [, group, version, namespace, plural, name] = namespacedGet;
      return { group, version, namespace, plural, name };
    }

    const namespacedList = rest.match(/^([^/]+)\/([^/]+)\/namespaces\/([^/]+)\/([^/]+)$/);
    if (namespacedList) {
      const [, group, version, namespace, plural] = namespacedList;
      return { group, version, namespace, plural };
    }

    const clusterList = rest.match(/^([^/]+)\/([^/]+)\/([^/]+)$/);
    if (clusterList) {
      const [, group, version, plural] = clusterList;
      return { group, version, plural };
    }

    return null;
  }
}
