import { Module, forwardRef } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AdminController } from './admin.controller';
import { TrafficLogService } from './services/traffic-log.service';
import { EndpointOverrideService } from './services/endpoint-override.service';
import { RedirectRulesService } from './services/redirect-rules.service';
import { RedirectedResponseService } from './services/redirected-response.service';
import { MockConfigService } from './services/mock-config.service';
import { TrafficRoutingService } from './services/traffic-routing.service';
import { ClusterClientService } from './services/cluster-client.service';
import { SchemaRegistryService } from './services/schema-registry.service';
import { MockGeneratorService } from './services/mock-generator.service';
import { EndpointOverrideInterceptor } from './interceptors/endpoint-override.interceptor';
import { TrafficLogInterceptor } from './interceptors/traffic-log.interceptor';
import { KubernetesModule } from '../kubernetes/kubernetes.module';

@Module({
  imports: [forwardRef(() => KubernetesModule)],
  controllers: [AdminController],
  providers: [
    MockConfigService,
    TrafficLogService,
    EndpointOverrideService,
    RedirectedResponseService,
    RedirectRulesService,
    TrafficRoutingService,
    ClusterClientService,
    SchemaRegistryService,
    MockGeneratorService,
    {
      provide: APP_INTERCEPTOR,
      useClass: EndpointOverrideInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TrafficLogInterceptor,
    },
  ],
  exports: [
    MockConfigService,
    TrafficLogService,
    EndpointOverrideService,
    RedirectedResponseService,
    RedirectRulesService,
    TrafficRoutingService,
    SchemaRegistryService,
  ],
})
export class AdminModule {}
