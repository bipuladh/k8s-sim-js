import { Controller, Get } from '@nestjs/common';

@Controller()
export class VersionController {
  @Get('version')
  getVersion() {
    return {
      major: '1',
      minor: '31',
      gitVersion: 'v1.31.0-mock',
      gitCommit: 'mock',
      gitTreeState: 'clean',
      buildDate: new Date().toISOString(),
      goVersion: 'go1.21.0',
      compiler: 'gc',
      platform: 'linux/amd64',
    };
  }
}
