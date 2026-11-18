import { Injectable, OnModuleInit } from '@nestjs/common';
import { RedirectRule } from '../types';
import { MockConfigService } from './mock-config.service';

@Injectable()
export class RedirectRulesService implements OnModuleInit {
  private rules: RedirectRule[] = [];

  constructor(private readonly mockConfig: MockConfigService) {}

  onModuleInit(): void {
    this.load();
    if (this.rules.length === 0) {
      this.rules = defaultRules(this.mockConfig.getDefaultRedirectTarget());
      this.save();
    }
  }

  list(): RedirectRule[] {
    return [...this.rules];
  }

  replaceAll(rules: RedirectRule[]): RedirectRule[] {
    const target = this.mockConfig.getDefaultRedirectTarget();
    this.rules = rules.map((r) => ({
      id: r.id || `r-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sourcePattern: normalizeSourcePattern(r.sourcePattern),
      targetUrl: r.targetUrl || target,
      protocols: r.protocols?.length ? r.protocols : ['https'],
    }));
    this.save();
    return this.list();
  }

  upsert(rule: RedirectRule): RedirectRule {
    const target = this.mockConfig.getDefaultRedirectTarget();
    const idx = this.rules.findIndex((r) => r.id === rule.id);
    const item: RedirectRule = {
      id: rule.id || `r-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sourcePattern: normalizeSourcePattern(rule.sourcePattern),
      targetUrl: rule.targetUrl || target,
      protocols: rule.protocols?.length ? rule.protocols : ['https'],
    };
    if (idx >= 0) this.rules[idx] = item;
    else this.rules.push(item);
    this.save();
    return item;
  }

  delete(id: string): void {
    this.rules = this.rules.filter((r) => r.id !== id);
    this.save();
  }

  private load(): void {
    try {
      const raw = this.mockConfig.readJsonFile<RedirectRule[]>('redirect-rules');
      if (!raw || !Array.isArray(raw)) return;
      let changed = false;
      const target = this.mockConfig.getDefaultRedirectTarget();
      this.rules = raw.map((r) => {
        const sourcePattern = normalizeSourcePattern(r.sourcePattern);
        if (sourcePattern !== r.sourcePattern) changed = true;
        return {
          ...r,
          sourcePattern,
          targetUrl: r.targetUrl || target,
        };
      });
      if (changed) this.save();
    } catch {
      this.rules = [];
    }
  }

  private save(): void {
    this.mockConfig.writeJsonFile('redirect-rules', this.rules);
  }
}

function normalizeSourcePattern(pattern: string): string {
  const p = pattern.trim();
  if (p.startsWith('/') && !p.includes('*')) {
    return `*${p}*`;
  }
  return p;
}

function defaultRules(targetUrl: string): RedirectRule[] {
  return [
    {
      id: 'preset-openshift-console',
      sourcePattern: '*/api/kubernetes/*',
      targetUrl,
      protocols: ['https'],
    },
    {
      id: 'preset-local-dev-9000',
      sourcePattern: 'http://localhost:9000/api/kubernetes/*',
      targetUrl,
      protocols: ['https'],
    },
    {
      id: 'preset-apis',
      sourcePattern: '*/apis/*',
      targetUrl,
      protocols: ['https'],
    },
  ];
}
