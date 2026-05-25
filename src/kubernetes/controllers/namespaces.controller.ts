import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { KubeList, Namespace } from '../../types';

@Controller()
export class NamespacesController {
  constructor(private readonly dataService: DataService) {}

  @Get('v1/namespaces')
  getAllNamespaces(): KubeList<Namespace> {
    const namespaces = this.dataService.getAllNamespaces();
    return {
      kind: 'NamespaceList',
      apiVersion: 'v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: namespaces,
    };
  }

  @Get('v1/namespaces/:name')
  getNamespaceByName(@Param('name') name: string): Namespace {
    const namespace = this.dataService.getNamespaceByName(name);
    if (!namespace) {
      throw new NotFoundException(`Namespace ${name} not found`);
    }
    return namespace;
  }
}
