import { Controller, Get, Query } from '@nestjs/common';
import { HarConsoleService } from '../services/har-console.service';

@Controller('locales')
export class LocalesController {
  constructor(private readonly harConsole: HarConsoleService) {}

  @Get('resource.json')
  getResource(
    @Query('lng') lng?: string,
    @Query('ns') ns?: string,
  ) {
    const query = [lng && `lng=${lng}`, ns && `ns=${ns}`].filter(Boolean).join('&');
    const recorded = this.harConsole.getRecordedByPathPrefix('GET', '/locales/resource.json');
    if (recorded?.body) return recorded.body;
    return {};
  }
}
