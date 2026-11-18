import { Injectable } from '@nestjs/common';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { CustomResourceDefinition } from '../../types';

const execFileAsync = promisify(execFile);

/** Per-page buffer; full-cluster `oc get crd -o json` can exceed 1GB on large OpenShift. */
const RAW_PAGE_MAX_BUFFER = 128 * 1024 * 1024;
const CRD_PAGE_SIZE = 40;

export interface ClusterStatus {
  connected: boolean;
  context?: string;
  server?: string;
  user?: string;
  platform?: string;
  error?: string;
}

export interface CrdDiscoverItem {
  name: string;
  group: string;
  kind: string;
  plural: string;
  scope: string;
  versions: string[];
  storageVersion: string;
  hasSchema: boolean;
}

@Injectable()
export class ClusterClientService {
  async getStatus(): Promise<ClusterStatus> {
    try {
      const [{ stdout: ctx }, { stdout: user }, { stdout: server }] = await Promise.all([
        execFileAsync('oc', ['config', 'current-context'], { timeout: 5000 }),
        execFileAsync('oc', ['whoami'], { timeout: 5000 }),
        execFileAsync('oc', ['whoami', '--show-server'], { timeout: 5000 }),
      ]);
      await execFileAsync(
        'oc',
        ['get', '--raw', '/apis/apiextensions.k8s.io/v1/customresourcedefinitions?limit=1'],
        { timeout: 15000, maxBuffer: 4 * 1024 * 1024 },
      );
      return {
        connected: true,
        context: ctx.trim(),
        user: user.trim(),
        server: server.trim(),
        platform: 'openshift',
      };
    } catch (e) {
      return {
        connected: false,
        error: (e as Error).message,
      };
    }
  }

  async listCrds(search?: string, group?: string): Promise<{ items: CrdDiscoverItem[]; total: number }> {
    let crds: CustomResourceDefinition[];
    try {
      crds = await this.fetchCrdsPaginated();
    } catch (e) {
      const msg = (e as Error).message;
      if (msg.includes('maxBuffer') || msg.includes('STDIO_MAXBUFFER')) {
        crds = await this.fetchCrdsLightweight();
      } else {
        throw e;
      }
    }

    let items = crds.map((crd) => this.toDiscoverItem(crd));

    if (group) {
      items = items.filter((i) => i.group === group);
    }
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.kind.toLowerCase().includes(q) ||
          i.group.toLowerCase().includes(q),
      );
    }

    items.sort((a, b) => a.name.localeCompare(b.name));
    return { items, total: items.length };
  }

  async fetchCrdsByNames(names: string[]): Promise<CustomResourceDefinition[]> {
    const results: CustomResourceDefinition[] = [];
    for (const name of names) {
      const { stdout } = await execFileAsync(
        'oc',
        ['get', 'crd', name, '-o', 'json'],
        { timeout: 60000, maxBuffer: 32 * 1024 * 1024 },
      );
      results.push(JSON.parse(stdout));
    }
    return results;
  }

  /** Paginated API list — avoids single huge `oc get crd -o json`. */
  private async fetchCrdsPaginated(): Promise<CustomResourceDefinition[]> {
    const all: CustomResourceDefinition[] = [];
    let continueToken: string | undefined;

    do {
      let path = `/apis/apiextensions.k8s.io/v1/customresourcedefinitions?limit=${CRD_PAGE_SIZE}`;
      if (continueToken) {
        path += `&continue=${encodeURIComponent(continueToken)}`;
      }

      const { stdout } = await execFileAsync('oc', ['get', '--raw', path], {
        timeout: 120000,
        maxBuffer: RAW_PAGE_MAX_BUFFER,
      });

      const page = JSON.parse(stdout) as {
        items?: CustomResourceDefinition[];
        metadata?: { continue?: string };
      };

      all.push(...(page.items ?? []));
      continueToken = page.metadata?.continue;
    } while (continueToken);

    return all;
  }

  /**
   * Fallback when CRD objects are too large to page with schemas.
   * Omits schema info (hasSchema assumed true until import).
   */
  private async fetchCrdsLightweight(): Promise<CustomResourceDefinition[]> {
    const { stdout } = await execFileAsync(
      'oc',
      [
        'get',
        'crd',
        '-o',
        'jsonpath={range .items[*]}{.metadata.name}|{.spec.group}|{.spec.names.kind}|{.spec.names.plural}|{.spec.scope}{"\\n"}{end}',
      ],
      { timeout: 120000, maxBuffer: 16 * 1024 * 1024 },
    );

    return stdout
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [name, group, kind, plural, scope] = line.split('|');
        return {
          apiVersion: 'apiextensions.k8s.io/v1',
          kind: 'CustomResourceDefinition',
          metadata: { name },
          spec: {
            group,
            names: { kind, plural, singular: plural.replace(/s$/, '') },
            scope: scope as 'Namespaced' | 'Cluster',
            versions: [{ name: 'v1', served: true, storage: true }],
          },
        } as CustomResourceDefinition;
      });
  }

  private toDiscoverItem(crd: CustomResourceDefinition): CrdDiscoverItem {
    const storage = crd.spec.versions.find((v) => v.storage) ?? crd.spec.versions[0];
    const schema = storage?.schema?.openAPIV3Schema;
    const versions = crd.spec.versions?.map((v) => v.name) ?? ['v1'];
    return {
      name: crd.metadata?.name ?? '',
      group: crd.spec.group,
      kind: crd.spec.names.kind,
      plural: crd.spec.names.plural,
      scope: crd.spec.scope,
      versions,
      storageVersion: storage?.name ?? versions[0] ?? 'v1',
      hasSchema: schema ? Object.keys(schema).length > 0 : true,
    };
  }
}
