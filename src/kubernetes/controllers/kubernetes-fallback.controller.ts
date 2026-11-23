import { Controller, All, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { MockRequestRouterService } from '../services/mock-request-router.service';

const LIST_PATH_RE = /^\/api\/kubernetes\/apis\/([^/]+)\/([^/]+)\/([^/]+)\/?$/;
const LIST_PATH_NS_RE = /^\/api\/kubernetes\/apis\/([^/]+)\/([^/]+)\/namespaces\/[^/]+\/([^/]+)\/?$/;
const CORE_LIST_RE = /^\/api\/kubernetes\/api\/v1\/([^/]+)\/?$/;
const CORE_LIST_NS_RE = /^\/api\/kubernetes\/api\/v1\/namespaces\/[^/]+\/([^/]+)\/?$/;

@Controller('kubernetes')
export class KubernetesFallbackController {
  constructor(private readonly router: MockRequestRouterService) {}

  @All('*')
  handle(@Req() req: Request, @Res({ passthrough: true }) res: Response): unknown {
    const resolved = this.router.resolve(req.method, req.path, req.body);
    if (resolved) {
      res.status(resolved.status);
      if (resolved.headers) {
        for (const [k, v] of Object.entries(resolved.headers)) {
          res.setHeader(k, v);
        }
      }
      res.setHeader('X-Mock-Response-Source', resolved.source);
      return resolved.body;
    }

    if (req.method === 'GET') {
      const emptyList = this.tryEmptyList(req.path);
      if (emptyList) {
        res.setHeader('X-Mock-Response-Source', 'empty-list-fallback');
        return emptyList;
      }
    }

    res.status(404);
    return {
      kind: 'Status',
      apiVersion: 'v1',
      metadata: {},
      status: 'Failure',
      message: `the server could not find the requested resource`,
      reason: 'NotFound',
      code: 404,
    };
  }

  private tryEmptyList(path: string): object | null {
    let match = path.match(LIST_PATH_RE) || path.match(LIST_PATH_NS_RE);
    if (match) {
      return {
        apiVersion: `${match[1]}/${match[2]}`,
        kind: 'List',
        metadata: { resourceVersion: '1' },
        items: [],
      };
    }

    match = path.match(CORE_LIST_RE) || path.match(CORE_LIST_NS_RE);
    if (match) {
      return {
        apiVersion: 'v1',
        kind: 'List',
        metadata: { resourceVersion: '1' },
        items: [],
      };
    }

    return null;
  }
}
