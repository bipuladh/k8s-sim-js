import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { KubeList, Secret } from '../../types';

@Controller()
export class SecretsController {
  constructor(private readonly dataService: DataService) {}

  @Get('v1/secrets')
  getAllSecrets(): KubeList<Secret> {
    const secrets = this.dataService.getAllSecrets();
    return {
      kind: 'SecretList',
      apiVersion: 'v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: secrets,
    };
  }

  @Get('v1/namespaces/:namespace/secrets')
  getSecretsInNamespace(@Param('namespace') namespace: string): KubeList<Secret> {
    const secrets = this.dataService.getAllSecrets(namespace);
    return {
      kind: 'SecretList',
      apiVersion: 'v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: secrets,
    };
  }

  @Get('v1/namespaces/:namespace/secrets/:name')
  getSecretByName(
    @Param('namespace') namespace: string,
    @Param('name') name: string,
  ): Secret {
    const secret = this.dataService.getSecretByName(namespace, name);
    if (!secret) {
      throw new NotFoundException(`Secret ${name} not found in namespace ${namespace}`);
    }
    return secret;
  }
}
