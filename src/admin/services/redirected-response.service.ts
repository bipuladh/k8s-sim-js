import { Injectable, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { RedirectedResponse } from '../types';
import { MockConfigService } from './mock-config.service';
import { pathToRegex, normalizePathPattern } from '../../common/path-match';

export interface ResolveResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
  source: 'saved' | 'default' | 'cr-store' | 'passthrough';
}

@Injectable()
export class RedirectedResponseService implements OnModuleInit {
  private handlers: RedirectedResponse[] = [];

  constructor(private readonly mockConfig: MockConfigService) {}

  onModuleInit(): void {
    this.load();
    this.mergeLegacyOverrides();
  }

  isAutoCaptureEnabled(): boolean {
    return this.mockConfig.isAutoCaptureEnabled();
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
  resolve(method: string, path: string, _query?: Record<string, string>): ResolveResult | null {
    const saved = this.match(method, path);
    if (saved) {
      return {
        status: saved.status,
        body: saved.body,
        headers: saved.headers,
        source: 'saved',
      };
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
    if (!this.isAutoCaptureEnabled() || entry.intercepted !== true) return null;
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

  private load(): void {
    try {
      const raw = this.mockConfig.readJsonFile<RedirectedResponse[]>('response-handlers');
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
      let added = 0;
      for (const o of legacy) {
        const pattern = o.pathPattern as string;
        if (!pattern || this.handlers.some((h) => h.pathPattern === pattern)) continue;
        added += 1;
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
      if (added > 0) this.save();
    } catch {
      /* ignore */
    }
  }

  private save(): void {
    this.mockConfig.writeJsonFile('response-handlers', this.handlers);
  }
}

export { normalizePathPattern } from '../../common/path-match';
