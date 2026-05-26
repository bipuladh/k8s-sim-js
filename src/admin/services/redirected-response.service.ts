import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { RedirectedResponse } from '../types';

export interface ResolveResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
  source: 'saved' | 'default' | 'passthrough';
}

@Injectable()
export class RedirectedResponseService implements OnModuleInit {
  private handlers: RedirectedResponse[] = [];
  private readonly filePath: string;
  private autoCapture: boolean;

  constructor(private configService: ConfigService) {
    this.filePath = path.join(process.cwd(), 'data', 'redirected-responses.json');
    this.autoCapture =
      this.configService.get('AUTO_CAPTURE_REDIRECTED_RESPONSES', 'true') === 'true';
  }

  onModuleInit(): void {
    this.load();
    this.mergeLegacyOverrides();
  }

  isAutoCaptureEnabled(): boolean {
    return this.autoCapture;
  }

  list(): RedirectedResponse[] {
    return [...this.handlers];
  }

  get(id: string): RedirectedResponse | undefined {
    return this.handlers.find((h) => h.id === id);
  }

  create(dto: Omit<RedirectedResponse, 'id' | 'createdAt' | 'updatedAt'>): RedirectedResponse {
    const now = new Date().toISOString();
    const item: RedirectedResponse = {
      ...dto,
      id: `rh-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      enabled: dto.enabled ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.handlers.push(item);
    this.save();
    return item;
  }

  update(id: string, patch: Partial<RedirectedResponse>): RedirectedResponse {
    const idx = this.handlers.findIndex((h) => h.id === id);
    if (idx < 0) throw new Error(`Response handler ${id} not found`);
    this.handlers[idx] = {
      ...this.handlers[idx],
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.handlers[idx];
  }

  delete(id: string): void {
    this.handlers = this.handlers.filter((h) => h.id !== id);
    this.save();
  }

  /**
   * Match saved handler for incoming mock-server path (includes /api/kubernetes/...).
   */
  match(method: string, path: string): RedirectedResponse | null {
    const pathOnly = path.split('?')[0];
    const m = method.toUpperCase();
    for (const h of this.handlers) {
      if (!h.enabled) continue;
      if (h.method.toUpperCase() !== m && h.method !== '*') continue;
      if (pathToRegex(h.pathPattern).test(pathOnly)) return h;
    }
    return null;
  }

  /**
   * Resolve response for redirected traffic hitting the mock server.
   */
  resolve(method: string, path: string, query?: Record<string, string>): ResolveResult | null {
    const saved = this.match(method, path);
    if (saved) {
      return {
        status: saved.status,
        body: saved.body,
        headers: saved.headers,
        source: 'saved',
      };
    }

    const pathOnly = path.split('?')[0];
    if (!pathOnly.includes('/api/kubernetes/') && !pathOnly.startsWith('/api/kubernetes')) {
      return null;
    }

    const m = method.toUpperCase();
    if (m === 'GET') {
      const body = this.buildDefaultGetBody(pathOnly, query);
      if (body) {
        return { status: 200, body, source: 'default' };
      }
    }

    if (m === 'POST' || m === 'PUT' || m === 'PATCH') {
      return {
        status: m === 'POST' ? 201 : 200,
        body: this.buildDefaultWriteBody(pathOnly, m),
        source: 'default',
      };
    }

    if (m === 'DELETE') {
      return { status: 200, body: { status: 'Success' }, source: 'default' };
    }

    if (m === 'OPTIONS') {
      return { status: 204, body: null, source: 'default' };
    }

    return null;
  }

  /**
   * Save or update a handler from an observed traffic entry (extension redirect).
   */
  captureFromTraffic(input: {
    method: string;
    path: string;
    status: number;
    responseBody?: string;
    originalUrl?: string;
    description?: string;
  }): RedirectedResponse | null {
    if (!input.responseBody || input.status < 200 || input.status >= 300) {
      return null;
    }

    let body: unknown;
    try {
      body = JSON.parse(input.responseBody);
    } catch {
      return null;
    }

    const pathPattern = normalizePathPattern(input.path);
    const existing = this.handlers.find(
      (h) =>
        h.enabled &&
        h.method.toUpperCase() === input.method.toUpperCase() &&
        h.pathPattern === pathPattern,
    );

    if (existing) {
      return this.update(existing.id, {
        status: input.status,
        body,
        description: input.description ?? existing.description,
        originalUrl: input.originalUrl ?? existing.originalUrl,
        source: 'traffic',
      });
    }

    return this.create({
      method: input.method,
      pathPattern,
      status: input.status,
      body,
      enabled: true,
      source: 'traffic',
      description: input.description ?? `Captured from traffic`,
      originalUrl: input.originalUrl,
    });
  }

  tryAutoCaptureFromIngest(entry: {
    method?: string;
    path?: string;
    status?: number;
    responseBody?: string;
    originalUrl?: string;
    rewrittenUrl?: string;
    intercepted?: boolean;
  }): RedirectedResponse | null {
    if (!this.autoCapture || entry.intercepted !== true) return null;
    const path = entry.rewrittenUrl
      ? new URL(entry.rewrittenUrl, 'http://localhost').pathname
      : entry.path;
    if (!path) return null;
    return this.captureFromTraffic({
      method: entry.method || 'GET',
      path,
      status: entry.status ?? 200,
      responseBody: entry.responseBody,
      originalUrl: entry.originalUrl,
    });
  }

  private buildDefaultGetBody(pathOnly: string, _query?: Record<string, string>): unknown | null {
    const namespacedGet = pathOnly.match(
      /^\/api\/kubernetes\/apis\/([^/]+)\/([^/]+)\/namespaces\/([^/]+)\/([^/]+)\/([^/]+)$/,
    );
    if (namespacedGet) {
      const [, group, version, namespace, plural, name] = namespacedGet;
      const apiVersion = `${group}/${version}`;
      const kind = pluralToKind(plural);
      return {
        apiVersion,
        kind,
        metadata: {
          name,
          namespace,
          uid: `mock-${name}`,
          resourceVersion: '1',
          creationTimestamp: new Date().toISOString(),
        },
        spec: {},
        status: {},
      };
    }

    const namespacedList = pathOnly.match(
      /^\/api\/kubernetes\/apis\/([^/]+)\/([^/]+)\/namespaces\/([^/]+)\/([^/]+)$/,
    );
    if (namespacedList) {
      const [, group, version, , plural] = namespacedList;
      const apiVersion = `${group}/${version}`;
      const kind = pluralToKind(plural);
      return {
        kind: `${kind}List`,
        apiVersion,
        metadata: { resourceVersion: '1' },
        items: [],
      };
    }

    const clusterList = pathOnly.match(
      /^\/api\/kubernetes\/apis\/([^/]+)\/([^/]+)\/([^/]+)$/,
    );
    if (!clusterList) return null;

    const [, group, version, plural] = clusterList;
    const apiVersion = `${group}/${version}`;
    const kind = pluralToKind(plural);
    return {
      kind: `${kind}List`,
      apiVersion,
      metadata: { resourceVersion: '1' },
      items: [],
    };
  }

  private buildDefaultWriteBody(pathOnly: string, method: string): unknown {
    const apisMatch = pathOnly.match(
      /^\/api\/kubernetes\/apis\/([^/]+)\/([^/]+)\/namespaces\/([^/]+)\/([^/]+)(?:\/([^/]+))?$/,
    );
    if (apisMatch) {
      const [, group, version, namespace, plural, name] = apisMatch;
      const kind = pluralToKind(plural);
      return {
        apiVersion: `${group}/${version}`,
        kind,
        metadata: {
          name: name || `mock-${Date.now()}`,
          namespace,
          resourceVersion: '1',
          creationTimestamp: new Date().toISOString(),
        },
        spec: {},
      };
    }
    return { status: method === 'POST' ? 'Created' : 'Updated' };
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      this.handlers = Array.isArray(raw) ? raw : [];
    } catch {
      this.handlers = [];
    }
  }

  /** Import legacy endpoint-overrides.json entries into redirected handlers. */
  private mergeLegacyOverrides(): void {
    const legacyPath = path.join(process.cwd(), 'data', 'endpoint-overrides.json');
    if (!fs.existsSync(legacyPath)) return;
    try {
      const legacy = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
      if (!Array.isArray(legacy)) return;
      for (const o of legacy) {
        const pattern = o.pathPattern as string;
        if (!pattern || this.handlers.some((h) => h.pathPattern === pattern)) continue;
        this.handlers.push({
          id: o.id || `rh-legacy-${this.handlers.length}`,
          method: o.method,
          pathPattern: pattern,
          status: o.status ?? 200,
          body: o.body ?? {},
          headers: o.headers,
          enabled: o.enabled !== false,
          source: 'manual',
          description: o.description,
          createdAt: o.createdAt || new Date().toISOString(),
          updatedAt: o.updatedAt || new Date().toISOString(),
        });
      }
    } catch {
      /* ignore */
    }
  }

  private save(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.handlers, null, 2));
  }
}

function pathToRegex(pattern: string): RegExp {
  const parts = pattern.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp('^' + parts.join('.*') + '$');
}

/** Path pattern used when saving handlers from traffic (exact path, no query). */
export function normalizePathPattern(path: string): string {
  return path.split('?')[0];
}

function pluralToKind(plural: string): string {
  if (plural === 'drpolicies') return 'DRPolicy';
  if (plural.endsWith('ies')) return plural.charAt(0).toUpperCase() + plural.slice(1, -3) + 'y';
  if (plural.endsWith('ses')) return plural.charAt(0).toUpperCase() + plural.slice(1, -2);
  if (plural.endsWith('s')) return plural.charAt(0).toUpperCase() + plural.slice(1, -1);
  return plural.charAt(0).toUpperCase() + plural.slice(1);
}
