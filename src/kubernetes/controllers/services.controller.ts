import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { KubeList, Service } from '../../types';

@Controller()
export class ServicesController {
  constructor(private readonly dataService: DataService) {}

  @Get('v1/services')
  getAllServices(): KubeList<Service> {
    const services = this.dataService.getAllServices();
    return {
      kind: 'ServiceList',
      apiVersion: 'v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: services,
    };
  }

  @Get('v1/namespaces/:namespace/services')
  getServicesInNamespace(@Param('namespace') namespace: string): KubeList<Service> {
    const services = this.dataService.getAllServices(namespace);
    return {
      kind: 'ServiceList',
      apiVersion: 'v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: services,
    };
  }

  @Get('v1/namespaces/:namespace/services/:name')
  getServiceByName(
    @Param('namespace') namespace: string,
    @Param('name') name: string,
  ): Service {
    const service = this.dataService.getServiceByName(namespace, name);
    if (!service) {
      throw new NotFoundException(`Service ${name} not found in namespace ${namespace}`);
    }
    return service;
  }
}
