import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { DataService } from './data.service';
import { WatchService } from './watch.service';
import { CustomResource } from '../../types';
import { deepMerge } from '../../common/path-match';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';

interface ChildResourceTemplate {
  apiVersion: string;
  kind: string;
  metadata: { name: string; namespace?: string | null; labels?: Record<string, string> };
  spec?: Record<string, unknown>;
  status?: Record<string, unknown>;
  ownerRef?: boolean;
  [key: string]: unknown;
}

export interface StateMachineTransition {
  delay: number;
  patch?: Record<string, unknown>;
  creates?: ChildResourceTemplate[];
}

export interface StateMachineDefinition {
  id: string;
  apiVersion: string;
  kind: string;
  transitions: StateMachineTransition[];
}

interface ActiveTimer {
  resourceKey: string; // apiVersion/kind/ns/name
  timers: ReturnType<typeof setTimeout>[];
}

@Injectable()
export class StateMachineService implements OnModuleInit, OnModuleDestroy {
  private definitions: StateMachineDefinition[] = [];
  private activeTimers: ActiveTimer[] = [];

  constructor(
    private readonly dataService: DataService,
    private readonly watchService: WatchService,
  ) {}

  onModuleInit() {
    this.loadFromDisk();
    this.watchService.events.on('mutation', (evt: { type: string; apiVersion: string; kind: string; name?: string; namespace?: string }) => {
      if (evt.type === 'ADDED') {
        this.onResourceCreated(evt.apiVersion, evt.kind, evt.name, evt.namespace);
      }
    });
  }

  onModuleDestroy() {
    this.clearAllTimers();
  }

  getDefinitions(): StateMachineDefinition[] {
    return [...this.definitions];
  }

  addDefinition(def: Omit<StateMachineDefinition, 'id'>): StateMachineDefinition {
    const full: StateMachineDefinition = {
      ...def,
      id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    this.definitions.push(full);
    this.saveToDisk();
    return full;
  }

  removeDefinition(id: string): boolean {
    const before = this.definitions.length;
    this.definitions = this.definitions.filter((d) => d.id !== id);
    if (this.definitions.length < before) {
      this.saveToDisk();
      return true;
    }
    return false;
  }

  private onResourceCreated(apiVersion: string, kind: string, name?: string, namespace?: string) {
    const defs = this.definitions.filter((d) => d.apiVersion === apiVersion && d.kind === kind);
    if (!defs.length || !name) return;

    for (const def of defs) {
      const resourceKey = `${apiVersion}/${kind}/${namespace || ''}/${name}`;
      const timers: ReturnType<typeof setTimeout>[] = [];

      for (const transition of def.transitions) {
        const timer = setTimeout(() => {
          this.applyTransition(apiVersion, kind, name, namespace, transition);
        }, transition.delay);
        timers.push(timer);
      }

      this.activeTimers.push({ resourceKey, timers });
    }
  }

  private applyTransition(apiVersion: string, kind: string, name: string, namespace: string | undefined, transition: StateMachineTransition) {
    const existing = this.dataService.getCustomResource(apiVersion, kind, name, namespace);
    if (!existing) return;

    if (transition.patch) {
      const merged = deepMerge(existing as unknown as Record<string, unknown>, transition.patch) as unknown as CustomResource;
      merged.apiVersion = apiVersion;
      merged.kind = kind;
      this.dataService.upsertResource(merged);
    }

    if (transition.creates?.length) {
      const knownKeys = new Set(['apiVersion', 'kind', 'metadata', 'spec', 'status', 'ownerRef']);
      for (const template of transition.creates) {
        const resolvedNs = 'namespace' in template.metadata
          ? (template.metadata.namespace ? this.interpolate(template.metadata.namespace, existing) : undefined)
          : namespace;
        const child: CustomResource = {
          apiVersion: template.apiVersion,
          kind: template.kind,
          metadata: {
            name: this.interpolate(template.metadata.name, existing),
            ...(resolvedNs && { namespace: resolvedNs }),
            ...(template.metadata.labels && { labels: template.metadata.labels }),
          } as CustomResource['metadata'],
          spec: template.spec ? JSON.parse(JSON.stringify(template.spec)) : undefined,
          status: template.status ? JSON.parse(JSON.stringify(template.status)) : undefined,
        };
        for (const [k, v] of Object.entries(template)) {
          if (!knownKeys.has(k)) (child as any)[k] = JSON.parse(JSON.stringify(v));
        }
        if (template.ownerRef && existing.metadata) {
          child.metadata!.ownerReferences = [{
            apiVersion,
            kind,
            name: existing.metadata.name,
            uid: existing.metadata.uid,
          }];
        }
        this.dataService.upsertResource(child);
      }
    }
  }

  private interpolate(value: string, parent: CustomResource): string {
    return value
      .replace(/\$\{parent\.metadata\.namespace\}/g, parent.metadata?.namespace || '')
      .replace(/\$\{parent\.metadata\.name\}/g, parent.metadata?.name || '');
  }

  private clearAllTimers() {
    for (const active of this.activeTimers) {
      for (const t of active.timers) clearTimeout(t);
    }
    this.activeTimers = [];
  }

  private loadFromDisk() {
    const dir = path.join(process.cwd(), 'data', 'state-machines');
    if (!fs.existsSync(dir)) return;

    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.yaml') && !file.endsWith('.yml')) continue;
      try {
        const content = fs.readFileSync(path.join(dir, file), 'utf-8');
        const docs = yaml.loadAll(content) as StateMachineDefinition[];
        for (const doc of docs) {
          if (doc && doc.apiVersion && doc.kind && doc.transitions) {
            this.definitions.push({
              id: doc.id || `sm-file-${file}-${this.definitions.length}`,
              apiVersion: doc.apiVersion,
              kind: doc.kind,
              transitions: doc.transitions.map((t) => ({
                delay: t.delay,
                patch: t.patch,
                creates: t.creates,
              })),
            });
          }
        }
        console.log(`⚙️  State machine loaded from ${file}`);
      } catch (err) {
        console.error(`⚠️  Failed to load state machine ${file}:`, (err as Error).message);
      }
    }

    if (this.definitions.length > 0) {
      console.log(`⚙️  ${this.definitions.length} state machine definition(s) active`);
    }
  }

  private saveToDisk() {
    const dir = path.join(process.cwd(), 'data', 'state-machines');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, '_runtime.yaml');
    const runtime = this.definitions.filter((d) => d.id.startsWith('sm-'));
    if (runtime.length === 0) {
      if (fs.existsSync(file)) fs.unlinkSync(file);
      return;
    }
    const content = runtime.map((d) => yaml.dump(d)).join('---\n');
    fs.writeFileSync(file, content, 'utf-8');
  }
}
