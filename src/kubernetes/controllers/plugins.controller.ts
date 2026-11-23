import { Controller, Get, Param } from '@nestjs/common';

@Controller('plugins')
export class PluginsController {
  @Get(':name/plugin-manifest.json')
  getPluginManifest(@Param('name') name: string) {
    return {
      name,
      version: '1.0.0',
      extensions: [
        {
          type: 'console.navigation/href',
          properties: { href: `/api/plugins/${name}`, name },
        },
      ],
    };
  }
}
