import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { MockAdminSettings } from '../types';

export type MockConfigFile =
  | 'settings'
  | 'redirect-rules'
  | 'response-handlers'
  | 'endpoint-overrides'
  | 'traffic-routing'
  | 'schema-registry';

const FILE_NAMES: Record<MockConfigFile, string> = {
  settings: 'settings.json',
  'redirect-rules': 'redirect-rules.json',
  'response-handlers': 'response-handlers.json',
  'endpoint-overrides': 'endpoint-overrides.json',
  'traffic-routing': 'traffic-routing.json',
  'schema-registry': 'schema-registry.json',
};

const DEFAULT_SETTINGS: MockAdminSettings = {
  autoCaptureRedirectedResponses: true,
  defaultRedirectTarget: 'http://localhost:8444',
};

/** Legacy filenames under ./data/ migrated into config/ on first run. */
const LEGACY_MIGRATIONS: { legacy: string; target: MockConfigFile }[] = [
  { legacy: 'redirect-rules.json', target: 'redirect-rules' },
  { legacy: 'redirected-responses.json', target: 'response-handlers' },
  { legacy: 'endpoint-overrides.json', target: 'endpoint-overrides' },
];

@Injectable()
export class MockConfigService implements OnModuleInit {
  readonly configDir: string;
  private settings: MockAdminSettings = { ...DEFAULT_SETTINGS };

  constructor(private readonly configService: ConfigService) {
    const configured = this.configService.get<string>('MOCK_CONFIG_DIR', 'config');
    this.configDir = path.isAbsolute(configured)
      ? configured
      : path.join(process.cwd(), configured);
  }

  onModuleInit(): void {
    this.ensureConfigDir();
    this.migrateLegacyFiles();
    this.loadSettings();
    this.applyEnvDefaults();
  }

  file(name: MockConfigFile): string {
    return path.join(this.configDir, FILE_NAMES[name]);
  }

  getSettings(): MockAdminSettings {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<MockAdminSettings>): MockAdminSettings {
    this.settings = {
      ...this.settings,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.saveSettings();
    return this.getSettings();
  }

  isAutoCaptureEnabled(): boolean {
    return this.settings.autoCaptureRedirectedResponses !== false;
  }

  getDefaultRedirectTarget(): string {
    return this.settings.defaultRedirectTarget || DEFAULT_SETTINGS.defaultRedirectTarget!;
  }

  readJsonFile<T>(name: MockConfigFile): T | null {
    const filePath = this.file(name);
    try {
      if (!fs.existsSync(filePath)) return null;
      return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
    } catch {
      return null;
    }
  }

  writeJsonFile(name: MockConfigFile, data: unknown): void {
    this.ensureConfigDir();
    fs.writeFileSync(this.file(name), JSON.stringify(data, null, 2));
  }

  /** Full persisted mock admin state (for dashboard load / backup). */
  getPersistedState(): {
    settings: MockAdminSettings;
    redirectRules: unknown;
    responseHandlers: unknown;
    endpointOverrides: unknown;
    trafficRouting: unknown;
    schemaRegistry: unknown;
    configDir: string;
  } {
    return {
      settings: this.getSettings(),
      redirectRules: this.readJsonFile('redirect-rules') ?? [],
      responseHandlers: this.readJsonFile('response-handlers') ?? [],
      endpointOverrides: this.readJsonFile('endpoint-overrides') ?? [],
      trafficRouting: this.readJsonFile('traffic-routing') ?? [],
      schemaRegistry: this.readJsonFile('schema-registry') ?? [],
      configDir: this.configDir,
    };
  }

  private ensureConfigDir(): void {
    if (!fs.existsSync(this.configDir)) {
      fs.mkdirSync(this.configDir, { recursive: true });
    }
  }

  private migrateLegacyFiles(): void {
    const legacyDir = path.join(process.cwd(), 'data');
    for (const { legacy, target } of LEGACY_MIGRATIONS) {
      const dest = this.file(target);
      const src = path.join(legacyDir, legacy);
      if (!fs.existsSync(dest) && fs.existsSync(src)) {
        fs.copyFileSync(src, dest);
        console.log(`[MockConfig] Migrated ${src} → ${dest}`);
      }
    }
  }

  private loadSettings(): void {
    const raw = this.readJsonFile<MockAdminSettings>('settings');
    if (raw && typeof raw === 'object') {
      this.settings = { ...DEFAULT_SETTINGS, ...raw };
    } else {
      this.saveSettings();
    }
  }

  private saveSettings(): void {
    this.writeJsonFile('settings', this.settings);
  }

  private applyEnvDefaults(): void {
    const envPort = this.configService.get<string>('API_PORT', '8443');
    const target = `http://localhost:${envPort}`;
    if (this.settings.defaultRedirectTarget !== target) {
      this.settings.defaultRedirectTarget = target;
      this.saveSettings();
    }
  }
}
