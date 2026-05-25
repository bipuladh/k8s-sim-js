import { Module, forwardRef } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AdminController } from './admin.controller';
import { TrafficLogService } from './services/traffic-log.service';
import { EndpointOverrideService } from './services/endpoint-override.service';
import { RedirectRulesService } from './services/redirect-rules.service';
import { OcBridgeService } from './services/oc-bridge.service';
import { EndpointOverrideInterceptor } from './interceptors/endpoint-override.interceptor';
import { TrafficLogInterceptor } from './interceptors/traffic-log.interceptor';
import { KubernetesModule } from '../kubernetes/kubernetes.module';

@Module({
  imports: [forwardRef(() => KubernetesModule)],
  controllers: [AdminController],
  providers: [
    TrafficLogService,
    EndpointOverrideService,
    RedirectRulesService,
    OcBridgeService,
    {
      provide: APP_INTERCEPTOR,
      useClass: EndpointOverrideInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TrafficLogInterceptor,
    },
  ],
  exports: [TrafficLogService, EndpointOverrideService, RedirectRulesService],
})
export class AdminModule {}
