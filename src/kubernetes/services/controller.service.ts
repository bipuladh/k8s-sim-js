import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataService } from './data.service';
import { LogService } from './log.service';
import * as fs from 'fs';
import * as path from 'path';

export interface ControllerDefinition {
  name: string;
  apiVersion: string;
  kind: string;
  interval?: number; // milliseconds
  handler: (resources: any[], dataService: DataService) => void | Promise<void>;
}

@Injectable()
export class ControllerService implements OnModuleInit {
  private controllers: Map<string, ControllerDefinition> = new Map();
  private intervals: Map<string, NodeJS.Timeout> = new Map();

  constructor(
    private dataService: DataService,
    private configService: ConfigService,
    private logService: LogService,
  ) {}

  onModuleInit() {
    this.loadControllersFromDirectory();
  }

  private loadControllersFromDirectory() {
    const controllersDir = this.configService.get('CONTROLLERS_DIR', './controllers');
    
    if (!fs.existsSync(controllersDir)) {
      this.logService.info('controller-service', `Controllers directory not found: ${controllersDir}`);
      this.logService.info('controller-service', 'Create it to add custom controllers');
      return;
    }

    const files = fs.readdirSync(controllersDir).filter(f => f.endsWith('.js') || f.endsWith('.ts'));
    
    for (const file of files) {
      try {
        const filePath = path.join(controllersDir, file);
        const controller = require(filePath);
        
        if (controller.default) {
          this.registerController(controller.default);
        } else if (typeof controller === 'object' && controller.name) {
          this.registerController(controller);
        }
      } catch (error) {
        this.logService.error('controller-service', `Failed to load controller ${file}: ${error.message}`);
      }
    }
  }

  registerController(definition: ControllerDefinition) {
    if (!definition.name || !definition.handler) {
      throw new Error('Controller must have name and handler');
    }

    const key = `${definition.apiVersion}/${definition.kind}`;
    this.controllers.set(key, definition);

    this.logService.info('controller-service', `Registered controller: ${definition.name} (${key})`);

    // Start interval if specified
    if (definition.interval && definition.interval > 0) {
      this.startController(key);
    }
  }

  startController(key: string) {
    const definition = this.controllers.get(key);
    if (!definition) {
      return;
    }

    // Clear existing interval
    this.stopController(key);

    const interval = setInterval(async () => {
      try {
        const resources = this.dataService.getCustomResources(
          definition.apiVersion,
          definition.kind,
        );

        await definition.handler(resources, this.dataService);
      } catch (error) {
        this.logService.error(definition.name, `Execution error: ${error.message}`);
      }
    }, definition.interval || 5000);

    this.intervals.set(key, interval);
    this.logService.info(definition.name, `Started (interval: ${definition.interval}ms)`);
  }

  stopController(key: string) {
    const interval = this.intervals.get(key);
    if (interval) {
      clearInterval(interval);
      this.intervals.delete(key);
      const definition = this.controllers.get(key);
      if (definition) {
        this.logService.info(definition.name, 'Stopped');
      }
    }
  }

  stopAllControllers() {
    for (const key of this.intervals.keys()) {
      this.stopController(key);
    }
  }

  getControllers(): ControllerDefinition[] {
    return Array.from(this.controllers.values());
  }

  unregisterController(name: string) {
    for (const [key, definition] of this.controllers.entries()) {
      if (definition.name === name) {
        this.stopController(key);
        this.controllers.delete(key);
        this.logService.info('controller-service', `Unregistered controller: ${name}`);
        return true;
      }
    }
    return false;
  }

  // Manually trigger a controller
  async triggerController(name: string) {
    for (const [key, definition] of this.controllers.entries()) {
      if (definition.name === name) {
        this.logService.info(definition.name, 'Manual trigger started');
        const resources = this.dataService.getCustomResources(
          definition.apiVersion,
          definition.kind,
        );
        await definition.handler(resources, this.dataService);
        this.logService.info(definition.name, 'Manual trigger completed');
        return true;
      }
    }
    return false;
  }
}
