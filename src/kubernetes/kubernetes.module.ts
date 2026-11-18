import { Module, forwardRef } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { CRDController } from './controllers/crd.controller';
import { KubernetesConsoleController } from './controllers/kubernetes-console.controller';
import { KubernetesRedirectedController } from './controllers/kubernetes-redirected.controller';
import { KubernetesFallbackController } from './controllers/kubernetes-fallback.controller';
import { VersionController } from './controllers/version.controller';
import { StaticController } from './controllers/static.controller';
import { PluginsController } from './controllers/plugins.controller';
import { LocalesController } from './controllers/locales.controller';
import { ConsoleMiscController } from './controllers/console-misc.controller';
import { OlmController } from './controllers/olm.controller';
import { DataService } from './services/data.service';
import { PersistentStorageService } from './services/persistent-storage.service';
import { CrApiService } from './services/cr-api.service';
import { MockRequestRouterService } from './services/mock-request-router.service';
import { HarConsoleService } from './services/har-console.service';

@Module({
  imports: [forwardRef(() => AdminModule)],
  controllers: [
    KubernetesConsoleController,
    KubernetesRedirectedController,
    CRDController,
    VersionController,
    StaticController,
    PluginsController,
    LocalesController,
    ConsoleMiscController,
    OlmController,
    KubernetesFallbackController,
  ],
  providers: [
    PersistentStorageService,
    DataService,
    CrApiService,
    MockRequestRouterService,
    HarConsoleService,
  ],
  exports: [PersistentStorageService, DataService, CrApiService, MockRequestRouterService],
})
export class KubernetesModule {}
