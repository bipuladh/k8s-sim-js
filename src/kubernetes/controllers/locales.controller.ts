import { Controller, Get } from '@nestjs/common';

@Controller('locales')
export class LocalesController {
  @Get('resource.json')
  getResource() {
    return {};
  }
}
