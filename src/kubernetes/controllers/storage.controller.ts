import { Controller, Get, Post, Delete, Body, Param, NotFoundException } from '@nestjs/common';
import { PersistentStorageService } from '../services/persistent-storage.service';
import { DataService } from '../services/data.service';

@Controller('api/storage')
export class StorageController {
  constructor(
    private readonly persistentStorage: PersistentStorageService,
    private readonly dataService: DataService,
  ) {}

  @Get('info')
  getStorageInfo() {
    if (!this.persistentStorage.isEnabled()) {
      return {
        enabled: false,
        message: 'Persistent storage is disabled',
      };
    }

    const files = this.persistentStorage.listResourceFiles();
    const totalSize = files.reduce((sum, file) => sum + file.size, 0);

    return {
      enabled: true,
      storageDir: this.persistentStorage.getStorageDir(),
      fileCount: files.length,
      totalSize,
    };
  }

  @Get('files')
  listFiles() {
    if (!this.persistentStorage.isEnabled()) {
      throw new Error('Persistent storage is disabled');
    }

    const files = this.persistentStorage.listResourceFiles();
    return { files };
  }

  @Post('import')
  importResources(@Body() body: { filename: string; resources: any[] }) {
    if (!this.persistentStorage.isEnabled()) {
      throw new Error('Persistent storage is disabled');
    }

    const { filename, resources } = body;

    if (!resources || !Array.isArray(resources)) {
      throw new Error('Resources must be an array');
    }

    // Save to file
    const savedFiles: string[] = [];
    if (resources.length === 1) {
      this.persistentStorage.saveResource(resources[0], filename);
      savedFiles.push(filename);
    } else {
      // Multiple resources - save as a multi-document YAML or separate files
      for (const resource of resources) {
        const name = resource.metadata?.name || 'resource';
        const kind = resource.kind?.toLowerCase() || 'resource';
        const fn = `${kind}-${name}.json`;
        this.persistentStorage.saveResource(resource, fn);
        savedFiles.push(fn);
      }
    }

    // Also load into running server
    for (const resource of resources) {
      if (resource.kind === 'CustomResourceDefinition') {
        this.dataService.registerCRD(resource);
      } else {
        this.dataService.upsertResource(resource);
      }
    }

    return {
      status: 'Success',
      count: resources.length,
      files: savedFiles,
      resources: resources.map((r) => ({
        kind: r.kind,
        metadata: { name: r.metadata?.name, namespace: r.metadata?.namespace },
      })),
    };
  }

  @Post('export-all')
  exportAll(@Body() body: { format?: string }) {
    if (!this.persistentStorage.isEnabled()) {
      throw new Error('Persistent storage is disabled');
    }

    const format = body.format || 'json';
    const resources: any[] = [];

    // Collect all resources
    resources.push(...this.dataService.getAllNamespaces());
    resources.push(...this.dataService.getAllNodes());
    resources.push(...this.dataService.getAllPods());
    resources.push(...this.dataService.getAllDeployments());
    resources.push(...this.dataService.getAllServices());
    resources.push(...this.dataService.getAllConfigMaps());
    resources.push(...this.dataService.getAllSecrets());
    resources.push(...this.dataService.getAllStatefulSets());
    resources.push(...this.dataService.getAllDaemonSets());
    resources.push(...this.dataService.getAllCRDs());

    // Get custom resources
    const crds = this.dataService.getAllCRDs();
    for (const crd of crds) {
      const apiVersion = `${crd.spec.group}/${crd.spec.versions[0].name}`;
      const customResources = this.dataService.getCustomResources(
        apiVersion,
        crd.spec.names.kind,
      );
      resources.push(...customResources);
    }

    // Clean up resources before export
    const cleaned = resources.map((r) => {
      const copy = JSON.parse(JSON.stringify(r));
      if (copy.metadata) {
        delete copy.metadata.managedFields;
        delete copy.metadata.selfLink;
      }
      return copy;
    });

    // Save each resource type to separate files
    const savedFiles = this.persistentStorage.saveResources(cleaned);

    return {
      status: 'Success',
      count: cleaned.length,
      files: savedFiles.map((f) => f.split('/').pop()),
      storageDir: this.persistentStorage.getStorageDir(),
    };
  }

  @Delete('files/:filename')
  deleteFile(@Param('filename') filename: string) {
    if (!this.persistentStorage.isEnabled()) {
      throw new Error('Persistent storage is disabled');
    }

    const deleted = this.persistentStorage.deleteResourceFile(filename);

    if (!deleted) {
      throw new NotFoundException(`File ${filename} not found`);
    }

    return { status: 'Success', filename };
  }
}
