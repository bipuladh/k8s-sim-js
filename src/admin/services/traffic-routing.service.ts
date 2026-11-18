import { Injectable, OnModuleInit } from '@nestjs/common';
import { MockConfigService } from './mock-config.service';
import { MockRouteDestination, TrafficRouteRule } from '../types';
import { matchPath } from '../../common/path-match';

const DEFAULT_RULES: Omit<TrafficRouteRule, 'id' | 'createdAt' | 'updatedAt'>[] = [
  {
    pathPattern: '/api/kubernetes/apis/*',
    method: '*',
    destination: 'cr-store',
    priority: 50,
    enabled: true,
    description: 'Operator / CR API → in-memory store',
  },
  {
    pathPattern: '/api/kubernetes/*',
    method: '*',
    destination: 'handler',
    priority: 0,
    enabled: true,
    description: 'Default → saved response handlers',
  },
];

@Injectable()
export class TrafficRoutingService implements OnModuleInit {
  private rules: TrafficRouteRule[] = [];

  constructor(private readonly mockConfig: MockConfigService) {}

  onModuleInit(): void {
    this.load();
  }

  list(): TrafficRouteRule[] {
    return [...this.rules].sort((a, b) => b.priority - a.priority);
  }

  replaceAll(rules: TrafficRouteRule[]): TrafficRouteRule[] {
    const now = new Date().toISOString();
    this.rules = rules.map((r, i) => ({
      ...r,
      id: r.id || `route-${Date.now()}-${i}`,
      method: r.method || '*',
      priority: r.priority ?? 0,
      enabled: r.enabled !== false,
      createdAt: r.createdAt || now,
      updatedAt: now,
    }));
    this.save();
    return this.list();
  }

  upsert(rule: TrafficRouteRule): TrafficRouteRule {
    const now = new Date().toISOString();
    const idx = this.rules.findIndex((r) => r.id === rule.id);
    if (idx >= 0) {
      this.rules[idx] = { ...this.rules[idx], ...rule, updatedAt: now };
      this.save();
      return this.rules[idx];
    }
    const item: TrafficRouteRule = {
      ...rule,
      id: rule.id || `route-${Date.now()}`,
      method: rule.method || '*',
      priority: rule.priority ?? 0,
      enabled: rule.enabled !== false,
      createdAt: now,
      updatedAt: now,
    };
    this.rules.push(item);
    this.save();
    return item;
  }

  delete(id: string): void {
    this.rules = this.rules.filter((r) => r.id !== id);
    this.save();
  }

  resetDefaults(): TrafficRouteRule[] {
    const now = new Date().toISOString();
    this.rules = DEFAULT_RULES.map((r, i) => ({
      ...r,
      id: `route-default-${i}`,
      createdAt: now,
      updatedAt: now,
    }));
    this.save();
    return this.list();
  }

  match(method: string, path: string): TrafficRouteRule | null {
    const m = method.toUpperCase();
    const pathOnly = path.split('?')[0];
    const sorted = [...this.rules].filter((r) => r.enabled).sort((a, b) => b.priority - a.priority);
    for (const rule of sorted) {
      const methodOk = rule.method === '*' || rule.method.toUpperCase() === m;
      if (methodOk && matchPath(rule.pathPattern, pathOnly)) return rule;
    }
    return null;
  }

  getDestination(method: string, path: string): MockRouteDestination | 'fallback' {
    const rule = this.match(method, path);
    if (rule) return rule.destination;
    return 'fallback';
  }

  private load(): void {
    const raw = this.mockConfig.readJsonFile<TrafficRouteRule[]>('traffic-routing');
    if (Array.isArray(raw) && raw.length > 0) {
      this.rules = raw;
      return;
    }
    this.resetDefaults();
  }

  private save(): void {
    this.mockConfig.writeJsonFile('traffic-routing', this.rules);
  }
}
