import { Injectable } from '@nestjs/common';
import { TrafficEntry } from '../types';

const MAX_ENTRIES = 500;
/** Large enough for typical OpenShift list responses (DRPolicy, etc.) */
const MAX_BODY_LEN = 512 * 1024;

@Injectable()
export class TrafficLogService {
  private entries: TrafficEntry[] = [];

  add(entry: Omit<TrafficEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string }): TrafficEntry {
    const full: TrafficEntry = {
      id: entry.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      timestamp: entry.timestamp ?? new Date().toISOString(),
      method: entry.method,
      path: entry.path,
      query: entry.query,
      status: entry.status,
      durationMs: entry.durationMs,
      requestHeaders: entry.requestHeaders,
      requestBody: truncate(entry.requestBody).value ?? entry.requestBody,
      responseHeaders: entry.responseHeaders,
      responseBody: truncate(entry.responseBody).value,
      responseBodyTruncated: truncate(entry.responseBody).truncated,
      source: entry.source,
      originalUrl: entry.originalUrl,
      rewrittenUrl: entry.rewrittenUrl,
      tabTitle: entry.tabTitle,
      tabUrl: entry.tabUrl,
    };
    this.entries.unshift(full);
    if (this.entries.length > MAX_ENTRIES) {
      this.entries = this.entries.slice(0, MAX_ENTRIES);
    }
    return full;
  }

  list(limit = 100): TrafficEntry[] {
    return this.entries.slice(0, Math.min(limit, MAX_ENTRIES));
  }

  get(id: string): TrafficEntry | undefined {
    return this.entries.find((e) => e.id === id);
  }

  clear(): void {
    this.entries = [];
  }
}

function truncate(value?: string): { value?: string; truncated?: boolean } {
  if (value == null) return {};
  if (value.length <= MAX_BODY_LEN) return { value };
  return {
    value: value.slice(0, MAX_BODY_LEN) + '\n… [truncated]',
    truncated: true,
  };
}
