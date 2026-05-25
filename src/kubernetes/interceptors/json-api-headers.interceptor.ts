import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Response } from 'express';
import { Request } from 'express';

/**
 * Sets standard HTTP headers for JSON API responses, matching typical
 * Kubernetes / API server behavior so clients get proper Content-Type
 * and cache semantics. Applied only to API routes (path starts with /api/)
 * so non-JSON endpoints (e.g. /metrics) keep their own Content-Type.
 */
@Injectable()
export class JsonApiHeadersInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const ctx = context.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    if (req.path.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-cache, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }

    return next.handle().pipe(tap());
  }
}
