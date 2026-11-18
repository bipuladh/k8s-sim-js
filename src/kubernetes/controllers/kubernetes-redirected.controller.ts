import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Req,
  Res,
  NotFoundException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { MockRequestRouterService } from '../services/mock-request-router.service';

@Controller('kubernetes')
export class KubernetesRedirectedController {
  constructor(private readonly router: MockRequestRouterService) {}

  private respond(req: Request, res: Response): unknown {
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

  @Get('apis/:group/:version/:plural')
  @Get('apis/:group/:version/namespaces/:namespace/:plural')
  @Get('apis/:group/:version/namespaces/:namespace/:plural/:name')
  @Post('apis/:group/:version/namespaces/:namespace/:plural')
  @Put('apis/:group/:version/namespaces/:namespace/:plural/:name')
  @Patch('apis/:group/:version/namespaces/:namespace/:plural/:name')
  @Delete('apis/:group/:version/namespaces/:namespace/:plural/:name')
  handleApis(@Req() req: Request, @Res({ passthrough: true }) res: Response): unknown {
    return this.respond(req, res);
  }
}
