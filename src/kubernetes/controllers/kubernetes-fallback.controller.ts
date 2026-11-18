import { Controller, All, Req, Res, NotFoundException } from '@nestjs/common';
import { Request, Response } from 'express';
import { MockRequestRouterService } from '../services/mock-request-router.service';

@Controller('kubernetes')
export class KubernetesFallbackController {
  constructor(private readonly router: MockRequestRouterService) {}

  @All('*')
  handle(@Req() req: Request, @Res({ passthrough: true }) res: Response): unknown {
    const resolved = this.router.resolve(req.method, req.path, req.body);
    if (!resolved) throw new NotFoundException(`No mock for ${req.method} ${req.path}`);
    res.status(resolved.status);
    if (resolved.headers) {
      for (const [k, v] of Object.entries(resolved.headers)) {
        res.setHeader(k, v);
      }
    }
    res.setHeader('X-Mock-Response-Source', resolved.source);
    return resolved.body;
  }
}
