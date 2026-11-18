import { Injectable, OnModuleInit } from '@nestjs/common';
import { EndpointOverride } from '../types';
import { MockConfigService } from './mock-config.service';

@Injectable()
export class EndpointOverrideService implements OnModuleInit {
  private overrides: EndpointOverride[] = [];

  constructor(private readonly mockConfig: MockConfigService) {}

  onModuleInit(): void {
    this.load();
  }

  list(): EndpointOverride[] {
    return [...this.overrides];
  }

  get(id: string): EndpointOverride | undefined {
    return this.overrides.find((o) => o.id === id);
  }

  create(dto: Omit<EndpointOverride, 'id' | 'createdAt' | 'updatedAt'>): EndpointOverride {
    const now = new Date().toISOString();
    const item: EndpointOverride = {
      ...dto,
      id: `ov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      enabled: dto.enabled ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.overrides.push(item);
    this.save();
    return item;
  }

  update(id: string, patch: Partial<EndpointOverride>): EndpointOverride {
    const idx = this.overrides.findIndex((o) => o.id === id);
    if (idx < 0) throw new Error(`Override ${id} not found`);
    this.overrides[idx] = {
      ...this.overrides[idx],
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.overrides[idx];
  }

  delete(id: string): void {
    this.overrides = this.overrides.filter((o) => o.id !== id);
    this.save();
  }

  match(method: string, path: string): EndpointOverride | null {
    const m = method.toUpperCase();
    for (const o of this.overrides) {
      if (!o.enabled) continue;
      if (o.method.toUpperCase() !== m && o.method !== '*') continue;
      if (pathToRegex(o.pathPattern).test(path)) return o;
    }
    return null;
  }

  private load(): void {
    try {
      const raw = this.mockConfig.readJsonFile<EndpointOverride[]>('endpoint-overrides');
      this.overrides = Array.isArray(raw) ? raw : [];
    } catch {
      this.overrides = [];
    }
  }

  private save(): void {
    this.mockConfig.writeJsonFile('endpoint-overrides', this.overrides);
  }
}

function pathToRegex(pattern: string): RegExp {
  const parts = pattern.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp('^' + parts.join('.*') + '$');
}
