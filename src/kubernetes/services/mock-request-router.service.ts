import { Injectable } from '@nestjs/common';
import { CrApiService } from './cr-api.service';

export interface ResolveResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
  source: 'cr-store';
}

@Injectable()
export class MockRequestRouterService {
  constructor(private readonly crApi: CrApiService) {}

  resolve(method: string, path: string, body?: unknown): ResolveResult | null {
    if (this.crApi.canHandle(path)) {
      const cr = this.crApi.handle(method, path, body);
      if (cr) return { status: cr.status, body: cr.body, source: 'cr-store' };
    }
    return null;
  }
}
