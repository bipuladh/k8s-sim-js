import { Controller, Get, Query } from '@nestjs/common';

@Controller('olm')
export class OlmController {
  @Get('check-package-manifests')
  checkPackageManifests(
    @Query('name') name: string,
    @Query('namespace') namespace: string,
  ) {
    return {
      name: name || 'mock-operator',
      namespace: namespace || 'openshift-marketplace',
      found: true,
      valid: true,
    };
  }
}
