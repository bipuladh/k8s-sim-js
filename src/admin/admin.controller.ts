import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Headers,
} from '@nestjs/common';
import { TrafficLogService } from './services/traffic-log.service';
import { EndpointOverrideService } from './services/endpoint-override.service';
import { RedirectRulesService } from './services/redirect-rules.service';
import { OcBridgeService } from './services/oc-bridge.service';
import { EndpointOverride, RedirectRule, TrafficEntry } from './types';

@Controller('admin')
export class AdminController {
  private extensionLastSeen?: string;

  constructor(
    private readonly traffic: TrafficLogService,
    private readonly overrides: EndpointOverrideService,
    private readonly redirectRules: RedirectRulesService,
    private readonly ocBridge: OcBridgeService,
  ) {}

  @Get('status')
  status(@Headers('x-extension-bridge') extensionBridge?: string) {
    if (extensionBridge === '1') this.extensionLastSeen = new Date().toISOString();
    return {
      ok: true,
      extensionConnected: extensionBridge === '1',
      extensionLastSeen: this.extensionLastSeen,
      dashboardUrl: '/admin',
    };
  }

  @Post('extension/heartbeat')
  extensionHeartbeat() {
    this.extensionLastSeen = new Date().toISOString();
    return { ok: true, lastSeen: this.extensionLastSeen };
  }

  @Get('traffic')
  listTraffic(@Query('limit') limit?: string) {
    return { entries: this.traffic.list(parseInt(limit || '100', 10)) };
  }

  @Get('traffic/:id')
  getTraffic(@Param('id') id: string) {
    const entry = this.traffic.get(id);
    if (!entry) return { error: 'Not found' };
    return entry;
  }

  @Post('traffic/ingest')
  ingestTraffic(@Body() body: Partial<TrafficEntry>) {
    const entry = this.traffic.add({
      method: body.method || 'GET',
      path: body.path || '/',
      query: body.query,
      status: body.status ?? 0,
      durationMs: body.durationMs ?? 0,
      requestBody: body.requestBody,
      responseBody: body.responseBody,
      source: 'extension',
      originalUrl: body.originalUrl,
      rewrittenUrl: body.rewrittenUrl,
      tabTitle: body.tabTitle,
      tabUrl: body.tabUrl,
    });
    return entry;
  }

  @Delete('traffic')
  clearTraffic() {
    this.traffic.clear();
    return { ok: true };
  }

  @Get('overrides')
  listOverrides() {
    return { overrides: this.overrides.list() };
  }

  @Post('overrides')
  createOverride(
    @Body()
    body: {
      method: string;
      pathPattern: string;
      status: number;
      body: unknown;
      headers?: Record<string, string>;
      enabled?: boolean;
      description?: string;
    },
  ) {
    const item = this.overrides.create({
      method: body.method,
      pathPattern: body.pathPattern,
      status: body.status,
      body: body.body,
      headers: body.headers,
      enabled: body.enabled ?? true,
      description: body.description,
    });
    return item;
  }

  @Put('overrides/:id')
  updateOverride(@Param('id') id: string, @Body() body: Partial<EndpointOverride>) {
    return this.overrides.update(id, body);
  }

  @Delete('overrides/:id')
  deleteOverride(@Param('id') id: string) {
    this.overrides.delete(id);
    return { ok: true };
  }

  @Get('redirect-rules')
  listRedirectRules() {
    return { rules: this.redirectRules.list() };
  }

  @Put('redirect-rules')
  replaceRedirectRules(@Body() body: { rules: RedirectRule[] }) {
    return { rules: this.redirectRules.replaceAll(body.rules || []) };
  }

  @Post('redirect-rules')
  addRedirectRule(@Body() body: RedirectRule) {
    return this.redirectRules.upsert(body);
  }

  @Delete('redirect-rules/:id')
  deleteRedirectRule(@Param('id') id: string) {
    this.redirectRules.delete(id);
    return { ok: true };
  }

  @Post('oc/sync')
  async ocSync(@Body() body: { namespace?: string }) {
    return this.ocBridge.sync(body?.namespace || 'default');
  }
}
