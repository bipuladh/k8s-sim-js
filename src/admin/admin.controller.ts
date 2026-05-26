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
import { RedirectedResponseService } from './services/redirected-response.service';
import { RedirectRulesService } from './services/redirect-rules.service';
import { OcBridgeService } from './services/oc-bridge.service';
import { EndpointOverride, RedirectedResponse, RedirectRule, TrafficEntry } from './types';

@Controller('admin')
export class AdminController {
  private extensionLastSeen?: string;

  constructor(
    private readonly traffic: TrafficLogService,
    private readonly overrides: EndpointOverrideService,
    private readonly redirectedResponses: RedirectedResponseService,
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
      intercepted: body.intercepted,
    });
    const captured = this.redirectedResponses.tryAutoCaptureFromIngest(entry);
    return { entry, capturedHandler: captured ?? undefined };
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

  @Get('responses')
  listRedirectedResponses() {
    return { responses: this.redirectedResponses.list() };
  }

  @Post('responses')
  createRedirectedResponse(
    @Body()
    body: {
      method: string;
      pathPattern: string;
      status: number;
      body: unknown;
      headers?: Record<string, string>;
      enabled?: boolean;
      description?: string;
      originalUrl?: string;
    },
  ) {
    return this.redirectedResponses.create({
      method: body.method,
      pathPattern: body.pathPattern,
      status: body.status,
      body: body.body,
      headers: body.headers,
      enabled: body.enabled ?? true,
      source: 'manual',
      description: body.description,
      originalUrl: body.originalUrl,
    });
  }

  @Post('responses/capture')
  captureResponse(
    @Body()
    body: {
      trafficId?: string;
      method?: string;
      path?: string;
      pathPattern?: string;
      status?: number;
      responseBody?: string;
      body?: unknown;
      originalUrl?: string;
      description?: string;
    },
  ) {
    let method = body.method;
    let path = body.pathPattern || body.path;
    let status = body.status ?? 200;
    let responseBody = body.responseBody;
    let originalUrl = body.originalUrl;
    let parsedBody: unknown = body.body;

    if (body.trafficId) {
      const entry = this.traffic.get(body.trafficId);
      if (!entry) return { error: 'Traffic entry not found' };
      method = method ?? entry.method;
      path =
        path ??
        (entry.rewrittenUrl
          ? new URL(entry.rewrittenUrl, 'http://localhost').pathname
          : entry.path);
      status = body.status ?? entry.status ?? 200;
      responseBody = responseBody ?? entry.responseBody;
      originalUrl = originalUrl ?? entry.originalUrl;
    }

    if (!method || !path) {
      return { error: 'method and path (or trafficId) required' };
    }

    if (parsedBody === undefined) {
      if (!responseBody) {
        return { error: 'responseBody, body object, or trafficId with JSON response required' };
      }
      try {
        parsedBody = JSON.parse(responseBody);
      } catch {
        return { error: 'responseBody must be valid JSON' };
      }
    }

    const pathPattern = body.pathPattern || path.split('?')[0];
    const existing = this.redirectedResponses
      .list()
      .find(
        (h) =>
          h.enabled &&
          h.method.toUpperCase() === method!.toUpperCase() &&
          h.pathPattern === pathPattern,
      );

    if (existing) {
      return this.redirectedResponses.update(existing.id, {
        status,
        body: parsedBody,
        description: body.description ?? existing.description,
        originalUrl,
        source: 'traffic',
      });
    }

    return this.redirectedResponses.create({
      method,
      pathPattern,
      status,
      body: parsedBody,
      enabled: true,
      source: 'traffic',
      description: body.description ?? 'Created from traffic',
      originalUrl,
    });
  }

  @Put('responses/:id')
  updateRedirectedResponse(@Param('id') id: string, @Body() body: Partial<RedirectedResponse>) {
    return this.redirectedResponses.update(id, body);
  }

  @Delete('responses/:id')
  deleteRedirectedResponse(@Param('id') id: string) {
    this.redirectedResponses.delete(id);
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
