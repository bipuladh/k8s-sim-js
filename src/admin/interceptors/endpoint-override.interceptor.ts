import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable, of } from 'rxjs';
import { Request, Response } from 'express';
import { EndpointOverrideService } from '../services/endpoint-override.service';
import { RedirectedResponseService } from '../services/redirected-response.service';

@Injectable()
export class EndpointOverrideInterceptor implements NestInterceptor {
  constructor(
    private readonly overrides: EndpointOverrideService,
    private readonly redirected: RedirectedResponseService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    if (shouldSkipAdminPath(req.path)) return next.handle();

    const redirected = this.redirected.match(req.method, req.path);
    const override = redirected ?? this.overrides.match(req.method, req.path);
    if (!override) return next.handle();

    res.status(override.status);
    if (redirected) {
      res.setHeader('X-Mock-Response-Source', 'saved');
    }
    if (override.headers) {
      for (const [key, value] of Object.entries(override.headers)) {
        res.setHeader(key, value);
      }
    }
    return of(override.body);
  }
}

function shouldSkipAdminPath(path: string): boolean {
  return path.startsWith('/api/admin') || path.startsWith('/admin');
}
