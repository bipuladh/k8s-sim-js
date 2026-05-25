import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import * as yaml from 'js-yaml';

@Controller()
export class ApplyController {
  constructor(private readonly dataService: DataService) {}

  @Post('apply')
  applyResource(@Body() body: { yaml?: string; json?: any }): any {
    let resource: any;

    try {
      if (body.yaml) {
        resource = yaml.load(body.yaml);
      } else if (body.json) {
        resource = body.json;
      } else {
        throw new BadRequestException('Either yaml or json field is required');
      }
    } catch (error) {
      throw new BadRequestException(`Failed to parse YAML/JSON: ${error.message}`);
    }

    if (!resource || !resource.kind || !resource.apiVersion) {
      throw new BadRequestException('Resource must have kind and apiVersion');
    }

    // Handle CRD registration
    if (resource.kind === 'CustomResourceDefinition') {
      this.dataService.registerCRD(resource);
    }

    // Upsert the resource
    const result = this.dataService.upsertResource(resource);
    
    return {
      status: 'Success',
      resource: result,
    };
  }

  @Post('apply-many')
  applyMany(@Body() body: { yaml?: string; json?: any[] }): any {
    const results: any[] = [];
    let resources: any[];

    try {
      if (body.yaml) {
        const docs = yaml.loadAll(body.yaml);
        resources = docs.filter(doc => doc !== null);
      } else if (body.json) {
        resources = body.json;
      } else {
        throw new BadRequestException('Either yaml or json field is required');
      }
    } catch (error) {
      throw new BadRequestException(`Failed to parse YAML/JSON: ${error.message}`);
    }

    for (const resource of resources) {
      if (!resource || !resource.kind || !resource.apiVersion) {
        results.push({
          status: 'Failed',
          error: 'Resource must have kind and apiVersion',
          resource,
        });
        continue;
      }

      try {
        // Handle CRD registration
        if (resource.kind === 'CustomResourceDefinition') {
          this.dataService.registerCRD(resource);
        }

        const result = this.dataService.upsertResource(resource);
        results.push({
          status: 'Success',
          resource: result,
        });
      } catch (error) {
        results.push({
          status: 'Failed',
          error: error.message,
          resource,
        });
      }
    }

    return {
      applied: results.filter(r => r.status === 'Success').length,
      failed: results.filter(r => r.status === 'Failed').length,
      results,
    };
  }
}
