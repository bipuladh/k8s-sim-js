import { Controller, Get, Query } from '@nestjs/common';
import { HarConsoleService } from '../services/har-console.service';

@Controller('olm')
export class OlmController {
  constructor(private readonly harConsole: HarConsoleService) {}

  @Get('check-package-manifests')
  checkPackageManifests(
    @Query('name') name: string,
    @Query('namespace') namespace: string,
  ) {
    const recorded = this.harConsole.getRecordedResponse(
      'GET',
      '/api/olm/check-package-manifests/',
      `name=${name || ''}&namespace=${namespace || ''}`,
    );
    if (recorded?.body) return recorded.body;
    return {
      name: name || 'mock-operator',
      namespace: namespace || 'openshift-marketplace',
      found: true,
      valid: true,
    };
  }
}
