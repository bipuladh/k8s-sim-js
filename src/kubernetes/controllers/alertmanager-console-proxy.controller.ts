import { Controller, Get, Post, Delete, Body, Param, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { AlertmanagerService } from '../services/alertmanager.service';

/**
 * Serves /api/alertmanager/api/v2/* so OpenShift Console can reach Alertmanager at the path it expects.
 */
@Controller('alertmanager/api/v2')
export class AlertmanagerConsoleProxyController {
  constructor(private readonly alertmanagerService: AlertmanagerService) {}

  @Get('alerts')
  getAlerts(
    @Query('filter') filter?: string,
    @Query('silenced') silenced?: string,
    @Query('active') active?: string,
  ) {
    const filters: any = {};
    if (filter) filters.filter = filter;
    if (silenced !== undefined) filters.silenced = silenced === 'true';
    if (active !== undefined) filters.active = active === 'true';
    return this.alertmanagerService.getAlerts(filters);
  }

  @Post('alerts')
  @HttpCode(HttpStatus.OK)
  createAlerts(@Body() alerts: any[]) {
    return {
      status: 'success',
      data: { alerts: alerts.length },
    };
  }

  @Get('silences')
  getSilences(@Query('filter') filter?: string) {
    const filters = filter ? { filter } : undefined;
    return this.alertmanagerService.getSilences(filters);
  }

  @Post('silences')
  createSilence(@Body() silenceData: any) {
    const silence = this.alertmanagerService.createSilence(silenceData);
    return { silenceID: silence.id };
  }

  @Get('silences/:id')
  getSilence(@Param('id') id: string) {
    const silence = this.alertmanagerService.getSilence(id);
    if (!silence) {
      return { status: 'error', error: 'silence not found' };
    }
    return silence;
  }

  @Delete('silences/:id')
  @HttpCode(HttpStatus.OK)
  deleteSilence(@Param('id') id: string) {
    const deleted = this.alertmanagerService.deleteSilence(id);
    if (!deleted) {
      return { status: 'error', error: 'silence not found' };
    }
    return { status: 'success' };
  }

  @Get('status')
  getStatus() {
    return {
      cluster: { status: 'ready', peers: [] },
      versionInfo: {
        version: '0.25.0',
        revision: 'mock',
        branch: 'main',
        buildUser: 'k8s-fake-api',
        buildDate: '2024-01-01',
        goVersion: 'go1.20.0',
      },
      config: { original: '# Mock Alertmanager configuration' },
      uptime: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    };
  }

  @Get('receivers')
  getReceivers() {
    return [
      { name: 'default-receiver' },
      { name: 'critical-receiver' },
      { name: 'warning-receiver' },
    ];
  }

  @Get('alerts/groups')
  getAlertGroups() {
    const alerts = this.alertmanagerService.getAlerts();
    const groups = new Map<string, any[]>();
    alerts.forEach(alert => {
      const key = alert.labels.alertname || 'unknown';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(alert);
    });
    return Array.from(groups.entries()).map(([name, alerts]) => ({
      labels: { alertname: name },
      receiver: { name: 'default-receiver' },
      alerts,
    }));
  }
}
