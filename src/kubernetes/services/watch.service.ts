import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';
import type { WebSocket } from 'ws';
import { pluralToKind } from '../../common/path-match';

export type WatchEventType = 'ADDED' | 'MODIFIED' | 'DELETED';

export interface WatchEvent {
  type: WatchEventType;
  object: Record<string, unknown>;
}

interface WatchClient {
  ws: WebSocket;
  apiVersion: string;
  plural: string;
  kind: string;
  namespace?: string;
  name?: string;
}

@Injectable()
export class WatchService {
  private clients: WatchClient[] = [];
  private resourceVersion = 1;
  readonly events = new EventEmitter();

  nextResourceVersion(): string {
    return String(++this.resourceVersion);
  }

  currentResourceVersion(): string {
    return String(this.resourceVersion);
  }

  register(ws: WebSocket, url: string): void {
    const parsed = this.parseWatchUrl(url);
    if (!parsed) return;
    const client: WatchClient = { ws, ...parsed };
    this.clients.push(client);
    ws.on('close', () => {
      this.clients = this.clients.filter((c) => c !== client);
    });
  }

  // ponytail: reverse map, add entries if more aliases appear
  private static readonly REVERSE_ALIASES: Record<string, string[]> = {
    'cluster.open-cluster-management.io/v1': ['clusterview.open-cluster-management.io/v1'],
  };

  emit(type: WatchEventType, resource: Record<string, unknown>): void {
    const apiVersion = resource.apiVersion as string;
    const kind = resource.kind as string;
    const ns = (resource.metadata as Record<string, unknown>)?.namespace as string | undefined;
    const name = (resource.metadata as Record<string, unknown>)?.name as string | undefined;
    if (!apiVersion || !kind) return;

    const event: WatchEvent = { type, object: resource };
    const msg = JSON.stringify(event);
    const matchVersions = [apiVersion, ...(WatchService.REVERSE_ALIASES[apiVersion] || [])];

    for (const client of this.clients) {
      if (!matchVersions.includes(client.apiVersion)) continue;
      if (client.kind !== kind) continue;
      if (client.namespace && client.namespace !== ns) continue;
      if (client.name && client.name !== name) continue;
      try {
        client.ws.send(msg);
      } catch {}
    }

    this.events.emit('mutation', { type, apiVersion, kind, name, namespace: ns, object: resource });
  }

  private parseWatchUrl(url: string): Omit<WatchClient, 'ws'> | null {
    const [path, qs] = url.split('?');
    const params = new URLSearchParams(qs || '');

    let name: string | undefined;
    const fieldSelector = params.get('fieldSelector') || '';
    const nameMatch = fieldSelector.match(/metadata\.name[=]([^,&]+)/);
    if (nameMatch) name = nameMatch[1];

    // apis/{group}/{version}/namespaces/{ns}/{plural}
    let m = path.match(/\/api\/kubernetes\/apis\/([^/]+)\/([^/]+)\/namespaces\/([^/]+)\/([^/]+)/);
    if (m) {
      return { apiVersion: `${m[1]}/${m[2]}`, plural: m[4], kind: pluralToKind(m[4]), namespace: m[3], name };
    }

    // apis/{group}/{version}/{plural}
    m = path.match(/\/api\/kubernetes\/apis\/([^/]+)\/([^/]+)\/([^/]+)/);
    if (m) {
      return { apiVersion: `${m[1]}/${m[2]}`, plural: m[3], kind: pluralToKind(m[3]), name };
    }

    // api/v1/namespaces/{ns}/{plural}
    m = path.match(/\/api\/kubernetes\/api\/v1\/namespaces\/([^/]+)\/([^/]+)/);
    if (m) {
      return { apiVersion: 'v1', plural: m[2], kind: pluralToKind(m[2]), namespace: m[1], name };
    }

    // api/v1/{plural}
    m = path.match(/\/api\/kubernetes\/api\/v1\/([^/]+)/);
    if (m) {
      return { apiVersion: 'v1', plural: m[1], kind: pluralToKind(m[1]), name };
    }

    return null;
  }
}
