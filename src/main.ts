import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('API_PORT', 8443);
  const host = configService.get<string>('API_HOST', '0.0.0.0');

  app.enableCors();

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
  console.log(`📊 Resources loaded:`);
  console.log(`   - Namespaces: ${configService.get('NUM_NAMESPACES', 5)}`);
  console.log(`   - Nodes: ${configService.get('NUM_NODES', 10)}`);
  console.log(`   - Pods: ${configService.get('NUM_PODS', 100)}`);
  console.log(`   - Deployments: ${configService.get('NUM_DEPLOYMENTS', 50)}`);
  console.log(`   - Services: ${configService.get('NUM_SERVICES', 50)}`);
}

bootstrap();
