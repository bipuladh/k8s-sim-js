import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request, Response } from 'express';
import { TrafficLogService } from '../services/traffic-log.service';

@Injectable()
export class TrafficLogInterceptor implements NestInterceptor {
  constructor(private readonly traffic: TrafficLogService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();

    if (shouldSkip(req.path)) return next.handle();

    const start = Date.now();
    const requestBody =
      typeof req.body === 'object' && req.body != null
        ? JSON.stringify(req.body)
        : typeof req.body === 'string'
          ? req.body
          : undefined;

    return next.handle().pipe(
      tap((body) => {
        const responseBody =
          body !== undefined && body !== null
            ? typeof body === 'string'
              ? body
              : JSON.stringify(body)
            : undefined;

        this.traffic.add({
          method: req.method,
          path: req.path,
          query: req.url.includes('?') ? req.url.split('?')[1] : undefined,
          status: res.statusCode,
          durationMs: Date.now() - start,
          requestBody,
          responseBody,
          source: 'server',
        });
      }),
    );
  }
}

function shouldSkip(path: string): boolean {
  return (
    path.startsWith('/api/admin') ||
    path.startsWith('/admin') ||
    path === '/metrics' ||
    path === '/federate'
  );
}
