import { Controller, Get } from '@nestjs/common';
import { HarConsoleService } from '../services/har-console.service';

@Controller()
export class ConsoleMiscController {
  constructor(private readonly harConsole: HarConsoleService) {}

  @Get('check-updates')
  checkUpdates() {
    const recorded = this.harConsole.getRecordedResponse('GET', '/api/check-updates');
    if (recorded?.body) return recorded.body;
    return { available: false, version: null };
  }

  @Get('copy-login-commands')
  copyLoginCommands() {
    const recorded = this.harConsole.getRecordedResponse('GET', '/api/copy-login-commands');
    if (recorded?.body) return recorded.body;
    return {
      ocLoginCommand: 'oc login --server= https://api.example.com:6443',
      ocLoginCommandAdd: 'oc login --server= https://api.example.com:6443',
      displayName: 'mock-cluster',
    };
  }
}

