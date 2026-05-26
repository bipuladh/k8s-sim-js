import { Module, forwardRef } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { PodsController } from './controllers/pods.controller';
import { DeploymentsController } from './controllers/deployments.controller';
import { ServicesController } from './controllers/services.controller';
import { NodesController } from './controllers/nodes.controller';
import { NamespacesController } from './controllers/namespaces.controller';
import { ConfigMapsController } from './controllers/configmaps.controller';
import { SecretsController } from './controllers/secrets.controller';
import { StatefulSetsController } from './controllers/statefulsets.controller';
import { DaemonSetsController } from './controllers/daemonsets.controller';
import { CRDController } from './controllers/crd.controller';
import { CustomResourceController } from './controllers/custom-resource.controller';
import { ApplyController } from './controllers/apply.controller';
import { ControllersController } from './controllers/controllers.controller';
import { HooksController } from './controllers/hooks.controller';
import { LogsController } from './controllers/logs.controller';
import { MetricsController } from './controllers/metrics.controller';
import { AlertmanagerController } from './controllers/alertmanager.controller';
import { PluginsController } from './controllers/plugins.controller';
import { LocalesController } from './controllers/locales.controller';
import { ConsoleMiscController } from './controllers/console-misc.controller';
import { VersionController } from './controllers/version.controller';
import { KubernetesConsoleController } from './controllers/kubernetes-console.controller';
import { KubernetesRedirectedController } from './controllers/kubernetes-redirected.controller';
import { PrometheusConsoleController } from './controllers/prometheus-console.controller';
import { AlertmanagerConsoleProxyController } from './controllers/alertmanager-console-proxy.controller';
import { OlmController } from './controllers/olm.controller';
import { StaticController } from './controllers/static.controller';
import { AccountsMgmtController } from './controllers/accounts-mgmt.controller';
import { StorageController } from './controllers/storage.controller';
import { DataService } from './services/data.service';
import { ControllerService } from './services/controller.service';
import { BuiltInControllersService } from './services/builtin-controllers.service';
import { HookService } from './services/hook.service';
import { DelayService } from './services/delay.service';
import { LogService } from './services/log.service';
import { MetricsService } from './services/metrics.service';
import { AlertmanagerService } from './services/alertmanager.service';
import { HarConsoleService } from './services/har-console.service';
import { PersistentStorageService } from './services/persistent-storage.service';

@Module({
  imports: [forwardRef(() => AdminModule)],
  controllers: [
    PodsController,
    DeploymentsController,
    ServicesController,
    NodesController,
    NamespacesController,
    ConfigMapsController,
    SecretsController,
    StatefulSetsController,
    DaemonSetsController,
    CRDController,
    CustomResourceController,
    ApplyController,
    ControllersController,
    HooksController,
    LogsController,
    MetricsController,
    AlertmanagerController,
    PluginsController,
    LocalesController,
    ConsoleMiscController,
    VersionController,
    KubernetesConsoleController,
    KubernetesRedirectedController,
    PrometheusConsoleController,
    AlertmanagerConsoleProxyController,
    OlmController,
    StaticController,
    AccountsMgmtController,
    StorageController,
  ],
  providers: [
    PersistentStorageService,
    DataService,
    ControllerService,
    BuiltInControllersService,
    HookService,
    DelayService,
    LogService,
    MetricsService,
    AlertmanagerService,
    HarConsoleService,
  ],
  exports: [PersistentStorageService, DataService, ControllerService, HookService, DelayService, LogService, MetricsService, AlertmanagerService, HarConsoleService],
})
export class KubernetesModule {}
