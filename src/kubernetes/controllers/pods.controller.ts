import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { KubeList, Pod } from '../../types';

@Controller()
export class PodsController {
  constructor(private readonly dataService: DataService) {}

  @Get('v1/pods')
  getAllPods(): KubeList<Pod> {
    const pods = this.dataService.getAllPods();
    return {
      kind: 'PodList',
      apiVersion: 'v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: pods,
    };
  }

  @Get('v1/namespaces/:namespace/pods')
  getPodsInNamespace(@Param('namespace') namespace: string): KubeList<Pod> {
    const pods = this.dataService.getAllPods(namespace);
    return {
      kind: 'PodList',
      apiVersion: 'v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: pods,
    };
  }

  @Get('v1/namespaces/:namespace/pods/:name')
  getPodByName(
    @Param('namespace') namespace: string,
    @Param('name') name: string,
  ): Pod {
    const pod = this.dataService.getPodByName(namespace, name);
    if (!pod) {
      throw new NotFoundException(`Pod ${name} not found in namespace ${namespace}`);
    }
    return pod;
  }
}
