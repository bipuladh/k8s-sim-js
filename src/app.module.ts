import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { KubernetesModule } from './kubernetes/kubernetes.module';
import { AdminModule } from './admin/admin.module';
import { JsonApiHeadersInterceptor } from './kubernetes/interceptors/json-api-headers.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    KubernetesModule,
    AdminModule,
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: JsonApiHeadersInterceptor,
    },
  ],
})
export class AppModule {}
