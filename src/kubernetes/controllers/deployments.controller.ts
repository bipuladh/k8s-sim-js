import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { KubeList, Deployment } from '../../types';

@Controller()
export class DeploymentsController {
  constructor(private readonly dataService: DataService) {}

  @Get('apis/apps/v1/deployments')
  getAllDeployments(): KubeList<Deployment> {
    const deployments = this.dataService.getAllDeployments();
    return {
      kind: 'DeploymentList',
      apiVersion: 'apps/v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: deployments,
    };
  }

  @Get('apis/apps/v1/namespaces/:namespace/deployments')
  getDeploymentsInNamespace(@Param('namespace') namespace: string): KubeList<Deployment> {
    const deployments = this.dataService.getAllDeployments(namespace);
    return {
      kind: 'DeploymentList',
      apiVersion: 'apps/v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: deployments,
    };
  }

  @Get('apis/apps/v1/namespaces/:namespace/deployments/:name')
  getDeploymentByName(
    @Param('namespace') namespace: string,
    @Param('name') name: string,
  ): Deployment {
    const deployment = this.dataService.getDeploymentByName(namespace, name);
    if (!deployment) {
      throw new NotFoundException(`Deployment ${name} not found in namespace ${namespace}`);
    }
    return deployment;
  }
}
