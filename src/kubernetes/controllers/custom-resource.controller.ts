import { 
  Controller, 
  Get, 
  Post, 
  Put, 
  Delete, 
  Body, 
  Param, 
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DataService } from '../services/data.service';
import { CustomResource, KubeList } from '../../types';

@Controller()
export class CustomResourceController {
  constructor(private readonly dataService: DataService) {}

  // List custom resources (all namespaces)
  @Get('apis/:group/:version/:plural')
  listCustomResources(
    @Param('group') group: string,
    @Param('version') version: string,
    @Param('plural') plural: string,
  ): KubeList<CustomResource> {
    const apiVersion = `${group}/${version}`;
    const kind = this.getKindFromPlural(group, plural);
    
    const resources = this.dataService.getCustomResources(apiVersion, kind);
    
    return {
      kind: `${kind}List`,
      apiVersion,
      metadata: {
        resourceVersion: '1000',
      },
      items: resources,
    };
  }

  // List custom resources (namespaced)
  @Get('apis/:group/:version/namespaces/:namespace/:plural')
  listNamespacedCustomResources(
    @Param('group') group: string,
    @Param('version') version: string,
    @Param('namespace') namespace: string,
    @Param('plural') plural: string,
  ): KubeList<CustomResource> {
    const apiVersion = `${group}/${version}`;
    const kind = this.getKindFromPlural(group, plural);
    
    const resources = this.dataService.getCustomResources(apiVersion, kind, namespace);
    
    return {
      kind: `${kind}List`,
      apiVersion,
      metadata: {
        resourceVersion: '1000',
      },
      items: resources,
    };
  }

  // Get custom resource
  @Get('apis/:group/:version/namespaces/:namespace/:plural/:name')
  getCustomResource(
    @Param('group') group: string,
    @Param('version') version: string,
    @Param('namespace') namespace: string,
    @Param('plural') plural: string,
    @Param('name') name: string,
  ): CustomResource {
    const apiVersion = `${group}/${version}`;
    const kind = this.getKindFromPlural(group, plural);
    
    const resource = this.dataService.getCustomResource(apiVersion, kind, name, namespace);
    
    if (!resource) {
      throw new NotFoundException(`${kind} ${name} not found in namespace ${namespace}`);
    }
    
    return resource;
  }

  // Create custom resource
  @Post('apis/:group/:version/namespaces/:namespace/:plural')
  createCustomResource(
    @Param('group') group: string,
    @Param('version') version: string,
    @Param('namespace') namespace: string,
    @Param('plural') plural: string,
    @Body() resource: CustomResource,
  ): CustomResource {
    const apiVersion = `${group}/${version}`;
    resource.apiVersion = apiVersion;
    if (resource.metadata) resource.metadata.namespace = namespace;

    return this.dataService.upsertResource(resource) as CustomResource;
  }

  // Update custom resource
  @Put('apis/:group/:version/namespaces/:namespace/:plural/:name')
  updateCustomResource(
    @Param('group') group: string,
    @Param('version') version: string,
    @Param('namespace') namespace: string,
    @Param('plural') plural: string,
    @Param('name') name: string,
    @Body() resource: CustomResource,
  ): CustomResource {
    if (resource.metadata) {
      resource.metadata.name = name;
      resource.metadata.namespace = namespace;
    }
    return this.createCustomResource(group, version, namespace, plural, resource);
  }

  // Delete custom resource
  @Delete('apis/:group/:version/namespaces/:namespace/:plural/:name')
  deleteCustomResource(
    @Param('group') group: string,
    @Param('version') version: string,
    @Param('namespace') namespace: string,
    @Param('plural') plural: string,
    @Param('name') name: string,
  ): { status: string } {
    const apiVersion = `${group}/${version}`;
    const kind = this.getKindFromPlural(group, plural);
    
    const deleted = this.dataService.deleteResource(kind, name, namespace, apiVersion);
    
    if (!deleted) {
      throw new NotFoundException(`${kind} ${name} not found in namespace ${namespace}`);
    }
    
    return { status: 'Success' };
  }

  private getKindFromPlural(group: string, plural: string): string {
    // Try to find the CRD
    const crds = this.dataService.getAllCRDs();
    const crd = crds.find(c => c.spec.group === group && c.spec.names.plural === plural);
    
    if (crd) {
      return crd.spec.names.kind;
    }
    
    // Fallback: capitalize first letter and remove 's'
    return plural.charAt(0).toUpperCase() + plural.slice(1, -1);
  }
}
