import { Module } from '@nestjs/common';
import { KubernetesConsoleController } from './controllers/kubernetes-console.controller';
import { KubernetesRedirectedController } from './controllers/kubernetes-redirected.controller';
import { KubernetesFallbackController } from './controllers/kubernetes-fallback.controller';
import { VersionController } from './controllers/version.controller';
import { StaticController } from './controllers/static.controller';
import { PluginsController } from './controllers/plugins.controller';
import { LocalesController } from './controllers/locales.controller';
import { ConsoleMiscController } from './controllers/console-misc.controller';
import { OlmController } from './controllers/olm.controller';
import { PrometheusController } from './controllers/prometheus.controller';
import { SearchController } from './controllers/search.controller';
import { DataService } from './services/data.service';
import { PersistentStorageService } from './services/persistent-storage.service';
import { CrApiService } from './services/cr-api.service';
import { MockRequestRouterService } from './services/mock-request-router.service';
import { ApiDiscoveryService } from './services/api-discovery.service';
import { WatchService } from './services/watch.service';
import { StateMachineService } from './services/state-machine.service';

@Module({
  controllers: [
    KubernetesConsoleController,
    KubernetesRedirectedController,
    VersionController,
    StaticController,
    PluginsController,
    LocalesController,
    ConsoleMiscController,
    OlmController,
    PrometheusController,
    SearchController,
    KubernetesFallbackController,
  ],
  providers: [
    WatchService,
    PersistentStorageService,
    DataService,
    CrApiService,
    MockRequestRouterService,
    ApiDiscoveryService,
    StateMachineService,
  ],
  exports: [PersistentStorageService, DataService, CrApiService, MockRequestRouterService, WatchService, StateMachineService],
})
export class KubernetesModule {}
