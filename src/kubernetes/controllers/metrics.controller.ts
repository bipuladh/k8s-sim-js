import { Controller, Get, Param, Query } from '@nestjs/common';
import { MetricsService } from '../services/metrics.service';

@Controller()
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get('metrics')
  getMetrics() {
    const metrics = this.metricsService.generateMetrics();
    return metrics;
  }

  @Get('api/v1/namespaces/:namespace/metrics')
  getNamespaceMetrics(@Param('namespace') namespace: string) {
    const metrics = this.metricsService.generateNamespaceMetrics(namespace);
    return metrics;
  }

  // Prometheus federate endpoint
  @Get('federate')
  getFederate(@Query('match[]') match: string | string[]) {
    // Return filtered metrics based on match selectors
    const allMetrics = this.metricsService.generateMetrics();
    return allMetrics; // TODO: implement filtering
  }
}
