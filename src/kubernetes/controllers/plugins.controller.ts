import { Controller, Get, Param } from '@nestjs/common';
import { HarConsoleService } from '../services/har-console.service';

@Controller('plugins')
export class PluginsController {
  constructor(private readonly harConsole: HarConsoleService) {}

  @Get(':name/plugin-manifest.json')
  getPluginManifest(@Param('name') name: string) {
    const recorded = this.harConsole.getRecordedResponse(
      'GET',
      `/api/plugins/${name}/plugin-manifest.json`,
    );
    if (recorded?.body) return recorded.body;
    return {
      name: name,
      version: '1.0.0',
      extensions: [
        {
          type: 'console.navigation/href',
          properties: {
            href: `/api/plugins/${name}`,
            name: name,
          },
        },
      ],
    };
  }
}
