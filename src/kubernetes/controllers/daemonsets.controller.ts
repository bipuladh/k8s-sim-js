import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { KubeList, DaemonSet } from '../../types';

@Controller()
export class DaemonSetsController {
  constructor(private readonly dataService: DataService) {}

  @Get('apis/apps/v1/daemonsets')
  getAllDaemonSets(): KubeList<DaemonSet> {
    const daemonSets = this.dataService.getAllDaemonSets();
    return {
      kind: 'DaemonSetList',
      apiVersion: 'apps/v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: daemonSets,
    };
  }

  @Get('apis/apps/v1/namespaces/:namespace/daemonsets')
  getDaemonSetsInNamespace(@Param('namespace') namespace: string): KubeList<DaemonSet> {
    const daemonSets = this.dataService.getAllDaemonSets(namespace);
    return {
      kind: 'DaemonSetList',
      apiVersion: 'apps/v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: daemonSets,
    };
  }

  @Get('apis/apps/v1/namespaces/:namespace/daemonsets/:name')
  getDaemonSetByName(
    @Param('namespace') namespace: string,
    @Param('name') name: string,
  ): DaemonSet {
    const daemonSet = this.dataService.getDaemonSetByName(namespace, name);
    if (!daemonSet) {
      throw new NotFoundException(`DaemonSet ${name} not found in namespace ${namespace}`);
    }
    return daemonSet;
  }
}
