import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

/** Max HAR entries to keep in memory to avoid excessive heap usage. */
const MAX_HAR_ENTRIES = 2000;
/** Skip storing response body if larger than this (bytes) to avoid OOM. */
const MAX_BODY_SIZE_BYTES = 512 * 1024; // 512KB

/**
 * Service that loads hardata.har and provides response content for console API paths.
 * Used to serve recorded OpenShift Console responses.
 * Memory-safe: caps entry count and skips very large bodies.
 */
@Injectable()
export class HarConsoleService {
  private harData: {
    path: string;
    method: string;
    response?: { status: number; contentType?: string; body?: unknown };
  }[] = [];
  private loaded = false;

  private getHarPath(): string {
    return path.join(process.cwd(), 'hardata.har');
  }

  loadHar(): void {
    if (this.loaded) return;
    const harPath = this.getHarPath();
    if (!fs.existsSync(harPath)) {
      this.loaded = true;
      return;
    }
    try {
      const har = JSON.parse(fs.readFileSync(harPath, 'utf8'));
      const entries = har.log?.entries ?? [];
      const seen = new Set<string>();
      for (const e of entries) {
        if (this.harData.length >= MAX_HAR_ENTRIES) break;
        const url = e.request?.url;
        const method = (e.request?.method ?? 'GET').toUpperCase();
        if (!url) continue;
        let pathname: string;
        try {
          const u = new URL(url);
          pathname = u.pathname;
        } catch {
          continue;
        }
        const key = `${method}\t${pathname}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const content = e.response?.content;
        let body: unknown = undefined;
        if (content?.text) {
          const textLen = Buffer.byteLength(content.text, 'utf8');
          if (textLen <= MAX_BODY_SIZE_BYTES) {
            try {
              body = content.mimeType?.includes('json') ? JSON.parse(content.text) : content.text;
            } catch {
              body = content.text;
            }
          }
          // Skip storing body if too large to avoid memory overhead
        }
        this.harData.push({
          path: pathname,
          method,
          response: body !== undefined
            ? { status: e.response?.status ?? 200, contentType: content?.mimeType, body }
            : undefined,
        });
      }
      this.loaded = true;
    } catch (err) {
      console.warn('Could not load hardata.har:', (err as Error).message);
      this.loaded = true;
    }
  }

  /**
   * Get recorded response for a path (pathname only, no query).
   * Query params can be matched optionally via pathKey including search.
   */
  getRecordedResponse(
    method: string,
    pathname: string,
    query?: string,
  ): { status: number; contentType?: string; body: unknown } | null {
    this.loadHar();
    const pathWithQuery = query ? `${pathname}?${query}` : pathname;
    const normalized = pathname.replace(/\/+$/, '') || '/';
    for (const r of this.harData) {
      if (r.method !== method.toUpperCase()) continue;
      const rNorm = r.path.replace(/\/+$/, '') || '/';
      if (rNorm !== normalized && rNorm !== pathWithQuery) continue;
      if (r.response?.body !== undefined) {
        return {
          status: r.response.status ?? 200,
          contentType: r.response.contentType,
          body: r.response.body,
        };
      }
    }
    return null;
  }

  /**
   * Get recorded response by path prefix (e.g. /locales/resource.json).
   */
  getRecordedByPathPrefix(method: string, pathPrefix: string): { status: number; body: unknown } | null {
    this.loadHar();
    for (const r of this.harData) {
      if (r.method !== method.toUpperCase() || !r.path.startsWith(pathPrefix)) continue;
      if (r.response?.body !== undefined) {
        return {
          status: r.response.status ?? 200,
          body: r.response.body,
        };
      }
    }
    return null;
  }
}
