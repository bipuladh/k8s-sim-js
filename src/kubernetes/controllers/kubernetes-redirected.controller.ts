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
import { RedirectedResponseService } from '../../admin/services/redirected-response.service';

/**
 * Handles /api/kubernetes/apis/... for console traffic redirected to the mock server.
 */
@Controller('kubernetes')
export class KubernetesRedirectedController {
  constructor(private readonly redirectedResponses: RedirectedResponseService) {}

  @Get('apis/:group/:version/:plural')
  @Get('apis/:group/:version/namespaces/:namespace/:plural')
  @Get('apis/:group/:version/namespaces/:namespace/:plural/:name')
  @Post('apis/:group/:version/namespaces/:namespace/:plural')
  @Put('apis/:group/:version/namespaces/:namespace/:plural/:name')
  @Patch('apis/:group/:version/namespaces/:namespace/:plural/:name')
  @Delete('apis/:group/:version/namespaces/:namespace/:plural/:name')
  handle(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): unknown {
    const resolved = this.redirectedResponses.resolve(
      req.method,
      req.path,
      req.query as Record<string, string>,
    );

    if (!resolved) {
      throw new NotFoundException(`No handler for ${req.method} ${req.path}`);
    }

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
