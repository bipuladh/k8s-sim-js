import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { KubeList, StatefulSet } from '../../types';

@Controller()
export class StatefulSetsController {
  constructor(private readonly dataService: DataService) {}

  @Get('apis/apps/v1/statefulsets')
  getAllStatefulSets(): KubeList<StatefulSet> {
    const statefulSets = this.dataService.getAllStatefulSets();
    return {
      kind: 'StatefulSetList',
      apiVersion: 'apps/v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: statefulSets,
    };
  }

  @Get('apis/apps/v1/namespaces/:namespace/statefulsets')
  getStatefulSetsInNamespace(@Param('namespace') namespace: string): KubeList<StatefulSet> {
    const statefulSets = this.dataService.getAllStatefulSets(namespace);
    return {
      kind: 'StatefulSetList',
      apiVersion: 'apps/v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: statefulSets,
    };
  }

  @Get('apis/apps/v1/namespaces/:namespace/statefulsets/:name')
  getStatefulSetByName(
    @Param('namespace') namespace: string,
    @Param('name') name: string,
  ): StatefulSet {
    const statefulSet = this.dataService.getStatefulSetByName(namespace, name);
    if (!statefulSet) {
      throw new NotFoundException(`StatefulSet ${name} not found in namespace ${namespace}`);
    }
    return statefulSet;
  }
}
