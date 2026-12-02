import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { WebSocketServer } from 'ws';
import { WatchService } from './kubernetes/services/watch.service';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

function loadTlsOptions(): { key: Buffer; cert: Buffer } | null {
  const certDir = join(process.cwd(), 'certs');
  const keyPath = join(certDir, 'tls.key');
  const certPath = join(certDir, 'tls.crt');
  if (existsSync(keyPath) && existsSync(certPath)) {
    return { key: readFileSync(keyPath), cert: readFileSync(certPath) };
  }
  return null;
}

async function bootstrap() {
  const httpsOptions = loadTlsOptions();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    ...(httpsOptions ? { httpsOptions } : {}),
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('API_PORT', 8443);
  const host = configService.get<string>('API_HOST', '::');

  app.enableCors();
  app.useBodyParser('json', { type: ['application/json', 'application/*+json'] });

  app.setGlobalPrefix('api', {
    exclude: [
      'metrics',
      'federate',
      'api/v2/alerts',
      'api/v2/silences',
      'locales',
      'version',
      'static',
    ],
  });

  const dataService = app.get((await import('./kubernetes/services/data.service')).DataService);
  const watchService = app.get(WatchService);
  const { pluralToKind } = await import('./common/path-match');
  const APIS_RE = /^\/api\/kubernetes\/apis\/([^/]+)\/([^/]+)\/(namespaces\/([^/]+)\/)?([^/?]+)\/?$/;
  const CORE_RE = /^\/api\/kubernetes\/api\/v1\/(namespaces\/([^/]+)\/)?([^/?]+)\/?$/;

  const API_ALIASES: Record<string, string> = {
    'clusterview.open-cluster-management.io/v1': 'cluster.open-cluster-management.io/v1',
  };

  // Direct oc/kubectl support: rewrite bare K8s paths to the /api/kubernetes/ prefix
  app.use((req: any, res: any, next: any) => {
    if (req.path === '/version') {
      return res.json({ major: '1', minor: '31', gitVersion: 'v1.31.0-mock', platform: 'linux/amd64' });
    }
    if (!req.path.startsWith('/api/kubernetes/') && !req.path.startsWith('/api/prometheus/')) {
      if (req.path === '/apis' || req.path.startsWith('/apis/')) {
        req.url = '/api/kubernetes' + req.url;
      } else if (req.path === '/api' || req.path.startsWith('/api/')) {
        req.url = '/api/kubernetes' + req.url;
      }
    }
    next();
  });

  app.use((req: any, res: any, next: any) => {
    if (req.method !== 'GET' || req.query?.watch === undefined || !req.path?.startsWith('/api/kubernetes/')) {
      return next();
    }
    let apiVersion: string, plural: string, namespace: string | undefined;
    const am = req.path.match(APIS_RE);
    if (am) { apiVersion = `${am[1]}/${am[2]}`; namespace = am[4]; plural = am[5]; }
    else {
      const cm = req.path.match(CORE_RE);
      if (cm) { apiVersion = 'v1'; namespace = cm[2]; plural = cm[3]; }
      else { apiVersion = ''; plural = ''; }
    }
    const aliasedVersion = API_ALIASES[apiVersion];
    res.writeHead(200, { 'Content-Type': 'application/json', 'Transfer-Encoding': 'chunked' });
    if (plural) {
      const kind = pluralToKind(plural);
      const rv = req.query.resourceVersion;
      if (!rv || rv === '0') {
        for (const item of dataService.getCustomResources(apiVersion, kind, namespace)) {
          res.write(JSON.stringify({ type: 'ADDED', object: item }) + '\n');
        }
      }
      const listener = (m: any) => {
        if (m.kind !== kind) return;
        if (m.apiVersion !== apiVersion && m.apiVersion !== aliasedVersion) return;
        if (namespace && m.namespace !== namespace) return;
        try { res.write(JSON.stringify({ type: m.type, object: m.object }) + '\n'); } catch {}
      };
      watchService.events.on('mutation', listener);
      req.on('close', () => watchService.events.off('mutation', listener));
    }
    const ka = setInterval(() => { try { res.write('\n'); } catch { clearInterval(ka); } }, 30_000);
    req.on('close', () => clearInterval(ka));
  });
  const wss = new WebSocketServer({ noServer: true });
  const httpServer = app.getHttpServer();
  httpServer.on('upgrade', (req: { url?: string }, socket: unknown, head: unknown) => {
    wss.handleUpgrade(req as never, socket as never, head as never, (ws) => {
      ws.on('error', () => {});
      watchService.register(ws, req.url || '');
      const keepAlive = setInterval(() => { try { ws.ping(); } catch {} }, 30000);
      ws.on('close', () => clearInterval(keepAlive));
    });
  });

  try {
    await app.listen(port, host);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EADDRINUSE') {
      console.error(
        `\nPort ${port} is already in use.\n` +
          `   Check: lsof -i :${port}\n` +
          `   Fix: set API_PORT=8444 in .env\n`,
      );
    }
    throw err;
  }
  const proto = httpsOptions ? 'https' : 'http';
  const displayHost = host === '::' || host === '0.0.0.0' ? 'localhost' : host;
  console.log(`Mock K8s API Server running on ${proto}://${displayHost}:${port}/api`);
}

bootstrap();
