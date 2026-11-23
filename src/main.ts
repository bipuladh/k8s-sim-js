import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { WebSocketServer } from 'ws';
import { WatchService } from './kubernetes/services/watch.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('API_PORT', 8443);
  const host = configService.get<string>('API_HOST', '0.0.0.0');

  app.enableCors();
  app.useBodyParser('json', { type: ['application/json', 'application/*+json'] });

  const publicDir = join(__dirname, '..', 'public');
  const adminDir = join(publicDir, 'admin');
  app.useStaticAssets(adminDir, { prefix: '/admin' });
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.get('/admin', (_req: unknown, res: { sendFile: (p: string) => void }) => {
    res.sendFile(join(adminDir, 'index.html'));
  });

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

  const watchService = app.get(WatchService);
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
        `\n❌ Port ${port} is already in use.\n` +
          `   On macOS this is often Docker Desktop (gvproxy). Check: lsof -i :${port}\n` +
          `   Fix: set API_PORT=8444 in .env (and point extension redirect rules at http://localhost:8444)\n`,
      );
    }
    throw err;
  }
  const displayHost = host === '0.0.0.0' ? 'localhost' : host;
  console.log(`🚀 Mock K8s API Server is running on http://${displayHost}:${port}/api`);
  console.log(`📋 Admin dashboard: http://${displayHost}:${port}/admin`);
  console.log('📊 Ready: redirect handlers + in-memory CR store (see /admin)');
}

bootstrap();
