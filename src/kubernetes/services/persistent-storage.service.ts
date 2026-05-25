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
      this.ensureStorageDirectory();
      console.log(`📁 Persistent storage enabled: ${this.storageDir}`);
    } else {
      console.log('📁 Persistent storage disabled');
    }
  }

  private ensureStorageDirectory(): void {
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
      console.log(`✅ Created storage directory: ${this.storageDir}`);
      this.createExampleFiles();
    }
  }

  private createExampleFiles(): void {
    const examplesDir = path.join(this.storageDir, 'examples');
    if (!fs.existsSync(examplesDir)) {
      fs.mkdirSync(examplesDir, { recursive: true });
    }

    // Create example deployment
    const exampleDeployment = {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: {
        name: 'example-app',
        namespace: 'default',
        labels: {
          app: 'example',
        },
      },
      spec: {
        replicas: 3,
        selector: {
          matchLabels: {
            app: 'example',
          },
        },
        template: {
          metadata: {
            labels: {
              app: 'example',
            },
          },
          spec: {
            containers: [
              {
                name: 'app',
                image: 'nginx:latest',
                ports: [{ containerPort: 80 }],
              },
            ],
          },
        },
      },
    };

    fs.writeFileSync(
      path.join(examplesDir, 'example-deployment.json'),
      JSON.stringify(exampleDeployment, null, 2)
    );

    // Create README
    const readme = `# Persistent Storage for K8s Mock API Server

This directory contains persistent resource definitions that will be loaded when the server starts.

## Directory Structure

- \`data/*.json\` - Resource files in JSON format
- \`data/*.yaml\` - Resource files in YAML format
- \`data/examples/\` - Example resource files

## Usage

1. **Add a resource file:**
   Create a JSON or YAML file with your K8s resource definition.

   Example: \`data/my-deployment.json\`
   \`\`\`json
   {
     "apiVersion": "apps/v1",
     "kind": "Deployment",
     "metadata": {
       "name": "my-app",
       "namespace": "default"
     },
     "spec": {
       "replicas": 3,
       ...
     }
   }
   \`\`\`

2. **Restart the server:**
   The server will automatically load all resources from this directory on startup.

3. **Using the CLI:**
   \`\`\`bash
   # Import a resource file
   mock-kubectl import my-deployment.json

   # Export current resources to files
   mock-kubectl export-all

   # List resource files
   mock-kubectl storage:list
   \`\`\`

## Supported Formats

- **JSON** (\`.json\`)
- **YAML** (\`.yaml\`, \`.yml\`)

## Multi-document YAML

You can include multiple resources in a single YAML file separated by \`---\`:

\`\`\`yaml
---
apiVersion: v1
kind: Namespace
metadata:
  name: my-app
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  namespace: my-app
...
\`\`\`

## Notes

- Resources are loaded once on server startup
- Changes to files require server restart to take effect
- Duplicate resources (same name/namespace) will be merged
`;

    fs.writeFileSync(path.join(this.storageDir, 'README.md'), readme);
  }

  /**
   * Load all resources from the storage directory
   */
  loadAllResources(): ResourceFile[] {
    if (!this.enabled) {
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

  /**
   * Parse a resource file (JSON or YAML)
   */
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

  /**
   * Get all resource files from storage directory
   */
  private getResourceFiles(): string[] {
    if (!fs.existsSync(this.storageDir)) {
      return [];
    }

    const files = fs.readdirSync(this.storageDir);
    return files.filter((file) => {
      const ext = path.extname(file).toLowerCase();
      return (ext === '.json' || ext === '.yaml' || ext === '.yml') && !file.startsWith('.');
    });
  }

  /**
   * Save a resource to a file
   */
  saveResource(resource: ResourceFile, filename?: string): string {
    if (!this.enabled) {
      throw new Error('Persistent storage is disabled');
    }

    this.ensureStorageDirectory();

    // Generate filename if not provided
    if (!filename) {
      const name = resource.metadata?.name || 'resource';
      const kind = resource.kind?.toLowerCase() || 'resource';
      filename = `${kind}-${name}.json`;
    }

    // Ensure .json or .yaml extension
    if (!filename.match(/\.(json|yaml|yml)$/i)) {
      filename += '.json';
    }

    const filePath = path.join(this.storageDir, filename);
    const content = filename.endsWith('.json')
      ? JSON.stringify(resource, null, 2)
      : yaml.dump(resource);

    fs.writeFileSync(filePath, content);
    console.log(`✅ Saved resource to ${filename}`);

    return filePath;
  }

  /**
   * Save multiple resources to files
   */
  saveResources(resources: ResourceFile[]): string[] {
    const savedFiles: string[] = [];

    for (const resource of resources) {
      try {
        const filePath = this.saveResource(resource);
        savedFiles.push(filePath);
      } catch (error) {
        console.error(`⚠️  Error saving resource:`, (error as Error).message);
      }
    }

    return savedFiles;
  }

  /**
   * Delete a resource file
   */
  deleteResourceFile(filename: string): boolean {
    if (!this.enabled) {
      throw new Error('Persistent storage is disabled');
    }

    const filePath = path.join(this.storageDir, filename);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`✅ Deleted ${filename}`);
      return true;
    }

    return false;
  }

  /**
   * List all resource files
   */
  listResourceFiles(): Array<{ filename: string; size: number; modified: Date }> {
    const files = this.getResourceFiles();
    return files.map((file) => {
      const filePath = path.join(this.storageDir, file);
      const stats = fs.statSync(filePath);
      return {
        filename: file,
        size: stats.size,
        modified: stats.mtime,
      };
    });
  }

  /**
   * Get storage directory path
   */
  getStorageDir(): string {
    return this.storageDir;
  }

  /**
   * Check if storage is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }
}
