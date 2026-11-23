import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Req,
  Res,
  Param,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { MockRequestRouterService } from '../services/mock-request-router.service';
import { DataService } from '../services/data.service';

@Controller('kubernetes')
export class KubernetesRedirectedController {
  constructor(
    private readonly router: MockRequestRouterService,
    private readonly dataService: DataService,
  ) {}

  private respond(req: Request, res: Response, emptyListApiVersion?: string): unknown {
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

    if (req.method === 'GET' && emptyListApiVersion) {
      const builtIn = this.getBuiltInList(emptyListApiVersion, req.path);
      if (builtIn) {
        res.setHeader('X-Mock-Response-Source', 'built-in');
        return builtIn;
      }
      res.setHeader('X-Mock-Response-Source', 'empty-list-fallback');
      return {
        apiVersion: emptyListApiVersion,
        kind: 'List',
        metadata: { resourceVersion: '1' },
        items: [],
      };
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

  private getBuiltInList(apiVersion: string, path: string): object | null {
    if (path.endsWith('/projects') && apiVersion === 'project.openshift.io/v1') {
      const namespaces = this.dataService.getAllNamespaces();
      return {
        apiVersion: 'project.openshift.io/v1',
        kind: 'ProjectList',
        metadata: { resourceVersion: '1' },
        items: namespaces.map((ns: { metadata?: { name?: string } }) => ({
          apiVersion: 'project.openshift.io/v1',
          kind: 'Project',
          metadata: {
            name: ns.metadata?.name || 'default',
            uid: `proj-${ns.metadata?.name || 'default'}`,
            resourceVersion: '1',
          },
          status: { phase: 'Active' },
        })),
      };
    }
    if (path.endsWith('/projectrequests') && apiVersion === 'project.openshift.io/v1') {
      return {
        apiVersion: 'project.openshift.io/v1',
        kind: 'ProjectRequestList',
        metadata: {},
        status: { metadata: {}, status: 'Success' },
      };
    }
    return null;
  }

  // ── Extension APIs: /apis/{group}/{version}/... ──

  // Cluster-scoped
  @Get('apis/:group/:version/:plural')
  listClusterScoped(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Param('group') g: string, @Param('version') v: string) {
    return this.respond(req, res, `${g}/${v}`);
  }
  @Post('apis/:group/:version/:plural')
  createClusterScoped(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Get('apis/:group/:version/:plural/:name')
  getClusterScoped(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Put('apis/:group/:version/:plural/:name')
  updateClusterScoped(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Patch('apis/:group/:version/:plural/:name')
  patchClusterScoped(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Delete('apis/:group/:version/:plural/:name')
  deleteClusterScoped(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  // Cluster-scoped subresource (e.g. /status)
  @Put('apis/:group/:version/:plural/:name/:subresource')
  updateClusterScopedSub(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Patch('apis/:group/:version/:plural/:name/:subresource')
  patchClusterScopedSub(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }

  // Namespaced
  @Get('apis/:group/:version/namespaces/:namespace/:plural')
  listNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Param('group') g: string, @Param('version') v: string) {
    return this.respond(req, res, `${g}/${v}`);
  }
  @Post('apis/:group/:version/namespaces/:namespace/:plural')
  createNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Get('apis/:group/:version/namespaces/:namespace/:plural/:name')
  getNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Put('apis/:group/:version/namespaces/:namespace/:plural/:name')
  updateNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Patch('apis/:group/:version/namespaces/:namespace/:plural/:name')
  patchNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Delete('apis/:group/:version/namespaces/:namespace/:plural/:name')
  deleteNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  // Namespaced subresource
  @Put('apis/:group/:version/namespaces/:namespace/:plural/:name/:subresource')
  updateNamespacedSub(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Patch('apis/:group/:version/namespaces/:namespace/:plural/:name/:subresource')
  patchNamespacedSub(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }

  // ── Core API: /api/v1/... ──

  // Cluster-scoped core
  @Get('api/v1/:plural')
  listCoreCluster(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res, 'v1');
  }
  @Post('api/v1/:plural')
  createCoreCluster(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Get('api/v1/:plural/:name')
  getCoreCluster(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Put('api/v1/:plural/:name')
  updateCoreCluster(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Patch('api/v1/:plural/:name')
  patchCoreCluster(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Delete('api/v1/:plural/:name')
  deleteCoreCluster(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }

  // Namespaced core
  @Get('api/v1/namespaces/:namespace/:plural')
  listCoreNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res, 'v1');
  }
  @Post('api/v1/namespaces/:namespace/:plural')
  createCoreNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Get('api/v1/namespaces/:namespace/:plural/:name')
  getCoreNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Put('api/v1/namespaces/:namespace/:plural/:name')
  updateCoreNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Patch('api/v1/namespaces/:namespace/:plural/:name')
  patchCoreNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Delete('api/v1/namespaces/:namespace/:plural/:name')
  deleteCoreNamespaced(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  // Namespaced core subresource
  @Put('api/v1/namespaces/:namespace/:plural/:name/:subresource')
  updateCoreNamespacedSub(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
  @Patch('api/v1/namespaces/:namespace/:plural/:name/:subresource')
  patchCoreNamespacedSub(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res);
  }
}
