import { Injectable } from '@nestjs/common';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { DataService } from '../../kubernetes/services/data.service';

const execFileAsync = promisify(execFile);

export interface OcSyncResult {
  ok: boolean;
  message: string;
  imported: { kind: string; count: number }[];
  errors: string[];
}

@Injectable()
export class OcBridgeService {
  constructor(private readonly dataService: DataService) {}

  async sync(namespace = 'default'): Promise<OcSyncResult> {
    const imported: { kind: string; count: number }[] = [];
    const errors: string[] = [];

    const resources: { kind: string; apiPath: string; namespaced: boolean }[] = [
      { kind: 'Namespace', apiPath: 'v1/namespaces', namespaced: false },
      { kind: 'Pod', apiPath: `v1/namespaces/${namespace}/pods`, namespaced: true },
      { kind: 'Deployment', apiPath: `apis/apps/v1/namespaces/${namespace}/deployments`, namespaced: true },
      { kind: 'Service', apiPath: `v1/namespaces/${namespace}/services`, namespaced: true },
    ];

    for (const r of resources) {
      try {
        const list = await this.ocGet(r.apiPath);
        const items = (list?.items ?? (list?.kind ? [list] : [])) as Record<string, unknown>[];
        let count = 0;
        for (const item of items) {
          if (!item?.kind) continue;
          try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            this.dataService.upsertResource(item as any);
            count += 1;
          } catch (e) {
            errors.push(`${r.kind}: ${(e as Error).message}`);
          }
        }
        if (count > 0) imported.push({ kind: r.kind, count });
      } catch (e) {
        errors.push(`${r.kind}: ${(e as Error).message}`);
      }
    }

    return {
      ok: errors.length === 0 || imported.length > 0,
      message:
        imported.length > 0
          ? `Synced ${imported.reduce((s, i) => s + i.count, 0)} resource(s) via oc`
          : 'No resources imported. Is oc logged in?',
      imported,
      errors,
    };
  }

  private async ocGet(apiPath: string): Promise<{ items?: unknown[]; kind?: string }> {
    const { stdout } = await execFileAsync('oc', ['get', '--raw', `/${apiPath}`], {
      timeout: 60_000,
      maxBuffer: 10 * 1024 * 1024,
    });
    return JSON.parse(stdout);
  }
}
