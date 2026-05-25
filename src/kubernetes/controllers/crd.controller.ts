import { Controller, Get, Post, Put, Delete, Body, Param, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { CustomResourceDefinition, KubeList } from '../../types';

@Controller()
export class CRDController {
  constructor(private readonly dataService: DataService) {}

  @Get('apis/apiextensions.k8s.io/v1/customresourcedefinitions')
  getAllCRDs(): KubeList<CustomResourceDefinition> {
    const crds = this.dataService.getAllCRDs();
    return {
      kind: 'CustomResourceDefinitionList',
      apiVersion: 'apiextensions.k8s.io/v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: crds,
    };
  }

  @Get('apis/apiextensions.k8s.io/v1/customresourcedefinitions/:name')
  getCRD(@Param('name') name: string): CustomResourceDefinition {
    // CRD names are typically in format: plural.group
    const parts = name.split('.');
    const plural = parts[0];
    const group = parts.slice(1).join('.');
    
    const crds = this.dataService.getAllCRDs();
    const crd = crds.find(c => c.spec.names.plural === plural && c.spec.group === group);
    
    if (!crd) {
      throw new NotFoundException(`CRD ${name} not found`);
    }
    return crd;
  }

  @Post('apis/apiextensions.k8s.io/v1/customresourcedefinitions')
  createCRD(@Body() crd: CustomResourceDefinition): CustomResourceDefinition {
    crd.kind = 'CustomResourceDefinition';
    crd.apiVersion = 'apiextensions.k8s.io/v1';
    
    // Initialize status
    if (!crd.status) {
      crd.status = {
        conditions: [{
          type: 'Established',
          status: 'True',
          lastTransitionTime: new Date().toISOString(),
        }],
        acceptedNames: {
          kind: crd.spec.names.kind,
          plural: crd.spec.names.plural,
        },
      };
    }
    
    this.dataService.registerCRD(crd);
    return crd;
  }

  @Put('apis/apiextensions.k8s.io/v1/customresourcedefinitions/:name')
  updateCRD(
    @Param('name') name: string,
    @Body() crd: CustomResourceDefinition,
  ): CustomResourceDefinition {
    return this.createCRD(crd);
  }

  @Delete('apis/apiextensions.k8s.io/v1/customresourcedefinitions/:name')
  deleteCRD(@Param('name') name: string): { status: string } {
    const parts = name.split('.');
    const plural = parts[0];
    const group = parts.slice(1).join('.');
    
    const crds = this.dataService.getAllCRDs();
    const crd = crds.find(c => c.spec.names.plural === plural && c.spec.group === group);
    
    if (!crd) {
      throw new NotFoundException(`CRD ${name} not found`);
    }
    
    const deleted = this.dataService.deleteResource('CustomResourceDefinition', crd.metadata?.name ?? name);
    this.dataService.deleteCRD(group, crd.spec.names.kind);
    
    if (!deleted) {
      throw new NotFoundException(`CRD ${name} not found`);
    }
    
    return { status: 'Success' };
  }
}
