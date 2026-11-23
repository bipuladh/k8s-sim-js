import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';

interface ResourceFile {
  kind: string;
  apiVersion: string;
  metadata: {
    name: string;
    namespace?: string;
    [key: string]: any;
  };
  spec?: any;
  data?: any;
  [key: string]: any;
}

@Injectable()
export class PersistentStorageService implements OnModuleInit {
  private storageDir: string;
  private enabled: boolean;

  constructor(private configService: ConfigService) {
    this.storageDir = this.configService.get('STORAGE_DIR', path.join(process.cwd(), 'data'));
    this.enabled = this.configService.get('PERSISTENT_STORAGE_ENABLED', 'true') === 'true';
  }

  onModuleInit() {
    if (this.enabled) {
      console.log(`📁 Persistent storage enabled: ${this.storageDir}`);
    } else {
      console.log('📁 Persistent storage disabled');
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  loadAllResources(): ResourceFile[] {
    if (!this.enabled || !fs.existsSync(this.storageDir)) {
      return [];
    }

    const resources: ResourceFile[] = [];
    const files = this.getResourceFiles();

    for (const file of files) {
      try {
        const filePath = path.join(this.storageDir, file);
        const content = fs.readFileSync(filePath, 'utf8');
        const parsed = this.parseResourceFile(content, file);
        resources.push(...parsed);
      } catch (error) {
        console.error(`⚠️  Error loading ${file}:`, (error as Error).message);
      }
    }

    console.log(`📦 Loaded ${resources.length} resource(s) from ${files.length} file(s)`);
    return resources;
  }

  private parseResourceFile(content: string, filename: string): ResourceFile[] {
    const ext = path.extname(filename).toLowerCase();

    if (ext === '.json') {
      const parsed = JSON.parse(content);
      return Array.isArray(parsed) ? parsed : [parsed];
    } else if (ext === '.yaml' || ext === '.yml') {
      const docs = yaml.loadAll(content) as any[];
      return docs.filter((doc) => doc && typeof doc === 'object');
    } else {
      throw new Error(`Unsupported file format: ${ext}`);
    }
  }

  private getResourceFiles(): string[] {
    const files = fs.readdirSync(this.storageDir);
    return files.filter((file) => {
      const ext = path.extname(file).toLowerCase();
      return (ext === '.json' || ext === '.yaml' || ext === '.yml') && !file.startsWith('.');
    });
  }
}
