import { Injectable } from '@nestjs/common';
import { TrafficRoutingService } from '../../admin/services/traffic-routing.service';
import { RedirectedResponseService } from '../../admin/services/redirected-response.service';
import { CrApiService } from './cr-api.service';
import { MockRouteDestination } from '../../admin/types';

export interface ResolveResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
  source: 'saved' | 'default' | 'cr-store' | 'passthrough';
}

@Injectable()
export class MockRequestRouterService {
  constructor(
    private readonly trafficRouting: TrafficRoutingService,
    private readonly handlers: RedirectedResponseService,
    private readonly crApi: CrApiService,
  ) {}

  resolve(method: string, path: string, body?: unknown): ResolveResult | null {
    const destination = this.trafficRouting.getDestination(method, path);

    if (destination !== 'fallback') {
      const routed = this.resolveByDestination(destination, method, path, body);
      if (routed) return routed;
    }

    const handler = this.handlers.match(method, path);
    if (handler) {
      return {
        status: handler.status,
        body: handler.body,
        headers: handler.headers,
        source: 'saved',
      };
    }

    if (this.crApi.canHandle(path)) {
      const cr = this.crApi.handle(method, path, body);
      if (cr) return { status: cr.status, body: cr.body, source: 'cr-store' };
    }

    return null;
  }

  private resolveByDestination(
    destination: MockRouteDestination,
    method: string,
    path: string,
    body?: unknown,
  ): ResolveResult | null {
    switch (destination) {
      case 'handler': {
        const saved = this.handlers.match(method, path);
        if (saved) {
          return {
            status: saved.status,
            body: saved.body,
            headers: saved.headers,
            source: 'saved',
          };
        }
        return null;
      }
      case 'cr-store': {
        const cr = this.crApi.handle(method, path, body);
        if (!cr) return null;
        return { status: cr.status, body: cr.body, source: 'cr-store' };
      }
      case 'not-found':
        return {
          status: 404,
          body: { message: 'Not found (routing rule)' },
          source: 'default',
        };
      default:
        return null;
    }
  }
}
