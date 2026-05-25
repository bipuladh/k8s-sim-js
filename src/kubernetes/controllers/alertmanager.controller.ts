import { Controller, Get, Post, Delete, Body, Param, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { AlertmanagerService, Alert, Silence } from '../services/alertmanager.service';

/**
 * Alertmanager Controller
 * Implements Prometheus Alertmanager API v2 endpoints
 */
@Controller('api/v2')
export class AlertmanagerController {
  constructor(private readonly alertmanagerService: AlertmanagerService) {}

  /**
   * GET /api/v2/alerts
   * Get list of alerts
   */
  @Get('alerts')
  getAlerts(
    @Query('filter') filter?: string,
    @Query('silenced') silenced?: string,
    @Query('active') active?: string,
  ): Alert[] {
    const filters: any = {};
    
    if (filter) filters.filter = filter;
    if (silenced !== undefined) filters.silenced = silenced === 'true';
    if (active !== undefined) filters.active = active === 'true';

    return this.alertmanagerService.getAlerts(filters);
  }

  /**
   * POST /api/v2/alerts
   * Create new alerts (typically used by Prometheus to send alerts)
   */
  @Post('alerts')
  @HttpCode(HttpStatus.OK)
  createAlerts(@Body() alerts: any[]) {
    // In a real implementation, this would accept alerts from Prometheus
    // For now, we just acknowledge receipt
    return {
      status: 'success',
      data: {
        alerts: alerts.length,
      },
    };
  }

  /**
   * GET /api/v2/silences
   * Get list of silences
   */
  @Get('silences')
  getSilences(@Query('filter') filter?: string): Silence[] {
    const filters: any = {};
    if (filter) filters.filter = filter;
    
    return this.alertmanagerService.getSilences(filters);
  }

  /**
   * POST /api/v2/silences
   * Create a new silence
   */
  @Post('silences')
  createSilence(@Body() silenceData: any) {
    const silence = this.alertmanagerService.createSilence(silenceData);
    return {
      silenceID: silence.id,
    };
  }

  /**
   * GET /api/v2/silences/:id
   * Get a specific silence by ID
   */
  @Get('silences/:id')
  getSilence(@Param('id') id: string): Silence | { status: string; error: string } {
    const silence = this.alertmanagerService.getSilence(id);
    if (!silence) {
      return {
        status: 'error',
        error: 'silence not found',
      };
    }
    return silence;
  }

  /**
   * DELETE /api/v2/silences/:id
   * Delete a silence
   */
  @Delete('silences/:id')
  @HttpCode(HttpStatus.OK)
  deleteSilence(@Param('id') id: string) {
    const deleted = this.alertmanagerService.deleteSilence(id);
    if (!deleted) {
      return {
        status: 'error',
        error: 'silence not found',
      };
    }
    return {
      status: 'success',
    };
  }

  /**
   * GET /api/v2/status
   * Get Alertmanager status
   */
  @Get('status')
  getStatus() {
    return {
      cluster: {
        status: 'ready',
        peers: [],
      },
      versionInfo: {
        version: '0.25.0',
        revision: 'mock',
        branch: 'main',
        buildUser: 'k8s-fake-api',
        buildDate: '2024-01-01',
        goVersion: 'go1.20.0',
      },
      config: {
        original: '# Mock Alertmanager configuration',
      },
      uptime: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    };
  }

  /**
   * GET /api/v2/receivers
   * Get list of receivers
   */
  @Get('receivers')
  getReceivers() {
    return [
      {
        name: 'default-receiver',
      },
      {
        name: 'critical-receiver',
      },
      {
        name: 'warning-receiver',
      },
    ];
  }

  /**
   * POST /api/v2/alerts/groups
   * Get alert groups (used by Alertmanager UI)
   */
  @Get('alerts/groups')
  getAlertGroups() {
    const alerts = this.alertmanagerService.getAlerts();
    
    // Group alerts by alertname
    const groups = new Map<string, any[]>();
    
    alerts.forEach(alert => {
      const key = alert.labels.alertname || 'unknown';
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(alert);
    });

    return Array.from(groups.entries()).map(([name, alerts]) => ({
      labels: {
        alertname: name,
      },
      receiver: {
        name: 'default-receiver',
      },
      alerts: alerts,
    }));
  }
}
