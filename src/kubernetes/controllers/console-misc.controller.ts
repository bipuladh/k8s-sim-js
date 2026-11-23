import { Controller, Get } from '@nestjs/common';

@Controller()
export class ConsoleMiscController {
  @Get('check-updates')
  checkUpdates() {
    return { available: false, version: null };
  }

  @Get('copy-login-commands')
  copyLoginCommands() {
    return {
      ocLoginCommand: 'oc login --server= https://api.example.com:6443',
      ocLoginCommandAdd: 'oc login --server= https://api.example.com:6443',
      displayName: 'mock-cluster',
    };
  }
}
