import { Controller, Get, Query } from '@nestjs/common';

/**
 * Serves /api/prometheus/api/v1/* (rules, query, query_range) for OpenShift Console.
 */
@Controller('prometheus/api/v1')
export class PrometheusConsoleController {

  @Get('rules')
  getRules() {
    return {
      status: 'success',
      data: {
        groups: [
          {
            name: 'mock-rules',
            file: '/etc/prometheus/rules/mock.yml',
            rules: [
              {
                name: 'NodeCPUHigh',
                query: 'node_cpu_seconds_total',
                duration: 60,
                labels: { severity: 'warning' },
                state: 'firing',
                type: 'alerting',
                alerts: [],
                health: 'ok',
                evaluationTime: 0.001,
                lastEvaluation: new Date().toISOString(),
              },
            ],
            interval: 60,
            evaluationTime: 0.001,
            lastEvaluation: new Date().toISOString(),
          },
        ],
      },
    };
  }

  @Get('query')
  query(@Query('query') query: string) {
    const resultType = query?.includes('rate') || query?.includes('sum') ? 'vector' : 'scalar';
    return {
      status: 'success',
      data: {
        resultType,
        result: resultType === 'vector' ? [] : [],
      },
    };
  }

  @Get('query_range')
  queryRange(
    @Query('start') start: string,
    @Query('end') end: string,
    @Query('step') step: string,
    @Query('query') query: string,
  ) {
    return {
      status: 'success',
      data: {
        resultType: 'matrix',
        result: [],
      },
    };
  }
}
