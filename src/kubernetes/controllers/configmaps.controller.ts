import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { KubeList, ConfigMap } from '../../types';

@Controller()
export class ConfigMapsController {
  constructor(private readonly dataService: DataService) {}

  @Get('v1/configmaps')
  getAllConfigMaps(): KubeList<ConfigMap> {
    const configMaps = this.dataService.getAllConfigMaps();
    return {
      kind: 'ConfigMapList',
      apiVersion: 'v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: configMaps,
    };
  }

  @Get('v1/namespaces/:namespace/configmaps')
  getConfigMapsInNamespace(@Param('namespace') namespace: string): KubeList<ConfigMap> {
    const configMaps = this.dataService.getAllConfigMaps(namespace);
    return {
      kind: 'ConfigMapList',
      apiVersion: 'v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: configMaps,
    };
  }

  @Get('v1/namespaces/:namespace/configmaps/:name')
  getConfigMapByName(
    @Param('namespace') namespace: string,
    @Param('name') name: string,
  ): ConfigMap {
    const configMap = this.dataService.getConfigMapByName(namespace, name);
    if (!configMap) {
      throw new NotFoundException(`ConfigMap ${name} not found in namespace ${namespace}`);
    }
    return configMap;
  }
}
