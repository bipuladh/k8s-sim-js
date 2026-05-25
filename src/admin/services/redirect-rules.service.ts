import { Injectable, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { RedirectRule } from '../types';

const DEFAULT_TARGET = 'http://localhost:8443';

@Injectable()
export class RedirectRulesService implements OnModuleInit {
  private rules: RedirectRule[] = [];
  private readonly filePath: string;

  constructor() {
    this.filePath = path.join(process.cwd(), 'data', 'redirect-rules.json');
  }

  onModuleInit(): void {
    this.load();
    if (this.rules.length === 0) {
      this.rules = defaultRules();
      this.save();
    }
  }

  list(): RedirectRule[] {
    return [...this.rules];
  }

  replaceAll(rules: RedirectRule[]): RedirectRule[] {
    this.rules = rules.map((r) => ({
      id: r.id || `r-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sourcePattern: r.sourcePattern,
      targetUrl: r.targetUrl || DEFAULT_TARGET,
      protocols: r.protocols?.length ? r.protocols : ['https'],
    }));
    this.save();
    return this.list();
  }

  upsert(rule: RedirectRule): RedirectRule {
    const idx = this.rules.findIndex((r) => r.id === rule.id);
    const item: RedirectRule = {
      id: rule.id || `r-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sourcePattern: rule.sourcePattern,
      targetUrl: rule.targetUrl || DEFAULT_TARGET,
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
      if (!fs.existsSync(this.filePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      this.rules = Array.isArray(raw) ? raw : [];
    } catch {
      this.rules = [];
    }
  }

  private save(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.rules, null, 2));
  }
}

function defaultRules(): RedirectRule[] {
  return [
    {
      id: 'preset-k8s',
      sourcePattern: '*/api/kubernetes/*',
      targetUrl: DEFAULT_TARGET,
      protocols: ['https'],
    },
    {
      id: 'preset-apis',
      sourcePattern: '*/apis/*',
      targetUrl: DEFAULT_TARGET,
      protocols: ['https'],
    },
  ];
}
