import { Injectable, OnModuleInit } from '@nestjs/common';
import { DataService } from './data.service';

/**
 * Alertmanager Service
 * Simulates Prometheus Alertmanager API for alerts and silences
 */

export interface Alert {
  labels: { [key: string]: string };
  annotations: { [key: string]: string };
  startsAt: string;
  endsAt?: string;
  generatorURL: string;
  status: {
    state: 'active' | 'suppressed' | 'unprocessed';
    silencedBy: string[];
    inhibitedBy: string[];
  };
  receivers: string[];
  fingerprint: string;
}

export interface Silence {
  id: string;
  status: {
    state: 'active' | 'pending' | 'expired';
  };
  matchers: Array<{
    name: string;
    value: string;
    isRegex: boolean;
    isEqual: boolean;
  }>;
  startsAt: string;
  endsAt: string;
  createdBy: string;
  comment: string;
  updatedAt: string;
}

@Injectable()
export class AlertmanagerService implements OnModuleInit {
  private alerts: Alert[] = [];
  private silences: Silence[] = [];

  constructor(private dataService: DataService) {
    this.initializeMockSilences();
  }

  onModuleInit(): void {
    this.initializeMockAlerts();
  }

  /**
   * Initialize mock alerts based on cluster state
   */
  private initializeMockAlerts() {
    const nodes = this.dataService.getAllNodes() ?? [];
    const pods = this.dataService.getAllPods() ?? [];
    const deployments = this.dataService.getAllDeployments() ?? [];

    // Generate realistic alerts
    this.alerts = [];

    // High CPU alerts for some nodes
    nodes.slice(0, 2).forEach((node, idx) => {
      const nodeName = node.metadata?.name ?? 'unknown';
      this.alerts.push({
        labels: {
          alertname: 'NodeCPUHigh',
          node: nodeName,
          severity: 'warning',
          cluster: 'mock-cluster',
        },
        annotations: {
          summary: `High CPU usage on ${nodeName}`,
          description: `Node ${nodeName} has high CPU usage (>80%)`,
        },
        startsAt: new Date(Date.now() - 1000 * 60 * (30 + idx * 10)).toISOString(),
        generatorURL: 'http://localhost:9090/graph?...',
        status: {
          state: 'active',
          silencedBy: [],
          inhibitedBy: [],
        },
        receivers: ['default-receiver'],
        fingerprint: this.generateFingerprint(`NodeCPUHigh-${nodeName}`),
      });
    });

    // Pod crash loop alerts
    const crashingPods = pods.filter(p => p.status?.phase === 'Failed').slice(0, 3);
    crashingPods.forEach((pod, idx) => {
      const podName = pod.metadata?.name ?? 'unknown';
      const podNs = pod.metadata?.namespace ?? 'default';
      this.alerts.push({
        labels: {
          alertname: 'PodCrashLooping',
          namespace: podNs,
          pod: podName,
          severity: 'critical',
          cluster: 'mock-cluster',
        },
        annotations: {
          summary: `Pod ${podName} is crash looping`,
          description: `Pod ${podName} in ${podNs} has restarted multiple times`,
        },
        startsAt: new Date(Date.now() - 1000 * 60 * (15 + idx * 5)).toISOString(),
        generatorURL: 'http://localhost:9090/graph?...',
        status: {
          state: 'active',
          silencedBy: [],
          inhibitedBy: [],
        },
        receivers: ['critical-receiver'],
        fingerprint: this.generateFingerprint(`PodCrashLooping-${podName}`),
      });
    });

    // Deployment replica alerts
    deployments.slice(0, 2).forEach((deployment, idx) => {
      const desired = deployment.spec?.replicas ?? 1;
      const available = deployment.status?.availableReplicas ?? 0;
      const depName = deployment.metadata?.name ?? 'unknown';
      const depNs = deployment.metadata?.namespace ?? 'default';
      if (available < desired) {
        this.alerts.push({
          labels: {
            alertname: 'DeploymentReplicasMismatch',
            namespace: depNs,
            deployment: depName,
            severity: 'warning',
            cluster: 'mock-cluster',
          },
          annotations: {
            summary: `Deployment ${depName} has insufficient replicas`,
            description: `Deployment ${depName} desired: ${desired}, available: ${available}`,
          },
          startsAt: new Date(Date.now() - 1000 * 60 * (45 + idx * 15)).toISOString(),
          generatorURL: 'http://localhost:9090/graph?...',
          status: {
            state: 'active',
            silencedBy: [],
            inhibitedBy: [],
          },
          receivers: ['default-receiver'],
          fingerprint: this.generateFingerprint(`DeploymentReplicasMismatch-${depName}`),
        });
      }
    });

    // Memory pressure alerts
    nodes.slice(2, 4).forEach((node, idx) => {
      const nodeName = node.metadata?.name ?? 'unknown';
      this.alerts.push({
        labels: {
          alertname: 'NodeMemoryPressure',
          node: nodeName,
          severity: 'warning',
          cluster: 'mock-cluster',
        },
        annotations: {
          summary: `Memory pressure on ${nodeName}`,
          description: `Node ${nodeName} is experiencing memory pressure`,
        },
        startsAt: new Date(Date.now() - 1000 * 60 * (20 + idx * 10)).toISOString(),
        generatorURL: 'http://localhost:9090/graph?...',
        status: {
          state: 'active',
          silencedBy: [],
          inhibitedBy: [],
        },
        receivers: ['default-receiver'],
        fingerprint: this.generateFingerprint(`NodeMemoryPressure-${nodeName}`),
      });
    });

    // Pending pods alert
    const pendingPods = pods.filter(p => p.status?.phase === 'Pending');
    if (pendingPods.length > 5) {
      this.alerts.push({
        labels: {
          alertname: 'HighPendingPods',
          severity: 'info',
          cluster: 'mock-cluster',
        },
        annotations: {
          summary: `High number of pending pods: ${pendingPods.length}`,
          description: `There are ${pendingPods.length} pods in pending state`,
        },
        startsAt: new Date(Date.now() - 1000 * 60 * 10).toISOString(),
        generatorURL: 'http://localhost:9090/graph?...',
        status: {
          state: 'active',
          silencedBy: [],
          inhibitedBy: [],
        },
        receivers: ['default-receiver'],
        fingerprint: this.generateFingerprint('HighPendingPods'),
      });
    }
  }

  /**
   * Initialize mock silences
   */
  private initializeMockSilences() {
    this.silences = [
      {
        id: this.generateSilenceId(),
        status: {
          state: 'active',
        },
        matchers: [
          {
            name: 'alertname',
            value: 'NodeCPUHigh',
            isRegex: false,
            isEqual: true,
          },
          {
            name: 'node',
            value: 'node-.*-test',
            isRegex: true,
            isEqual: true,
          },
        ],
        startsAt: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
        endsAt: new Date(Date.now() + 1000 * 60 * 60 * 2).toISOString(),
        createdBy: 'admin@example.com',
        comment: 'Maintenance window for test nodes',
        updatedAt: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
      },
      {
        id: this.generateSilenceId(),
        status: {
          state: 'active',
        },
        matchers: [
          {
            name: 'severity',
            value: 'info',
            isRegex: false,
            isEqual: true,
          },
        ],
        startsAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
        endsAt: new Date(Date.now() + 1000 * 60 * 90).toISOString(),
        createdBy: 'operator@example.com',
        comment: 'Silencing info-level alerts during deployment',
        updatedAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
      },
    ];
  }

  /**
   * Get all alerts
   */
  getAlerts(filters?: { filter?: string; silenced?: boolean; active?: boolean }): Alert[] {
    let result = [...this.alerts];

    // Apply silences to alerts
    result = result.map(alert => {
      const matchedSilences = this.findMatchingSilences(alert);
      if (matchedSilences.length > 0) {
        return {
          ...alert,
          status: {
            ...alert.status,
            state: 'suppressed' as const,
            silencedBy: matchedSilences.map(s => s.id),
          },
        };
      }
      return alert;
    });

    // Apply filters
    if (filters?.silenced !== undefined) {
      result = result.filter(alert => 
        filters.silenced 
          ? alert.status.silencedBy.length > 0
          : alert.status.silencedBy.length === 0
      );
    }

    if (filters?.active !== undefined) {
      result = result.filter(alert => 
        filters.active 
          ? alert.status.state === 'active'
          : alert.status.state !== 'active'
      );
    }

    if (filters?.filter) {
      // Simple label filter: alertname="value"
      const matches = filters.filter.match(/(\w+)="([^"]+)"/);
      if (matches) {
        const [, key, value] = matches;
        result = result.filter(alert => alert.labels[key] === value);
      }
    }

    return result;
  }

  /**
   * Get all silences
   */
  getSilences(filters?: { filter?: string }): Silence[] {
    let result = [...this.silences];

    // Update silence states based on time
    result = result.map(silence => {
      const now = Date.now();
      const start = new Date(silence.startsAt).getTime();
      const end = new Date(silence.endsAt).getTime();

      let state: 'active' | 'pending' | 'expired';
      if (now < start) {
        state = 'pending';
      } else if (now > end) {
        state = 'expired';
      } else {
        state = 'active';
      }

      return {
        ...silence,
        status: { state },
      };
    });

    if (filters?.filter) {
      // Simple filter implementation
      const matches = filters.filter.match(/(\w+)="([^"]+)"/);
      if (matches) {
        const [, key, value] = matches;
        result = result.filter(silence => 
          silence.matchers.some(m => m.name === key && m.value === value)
        );
      }
    }

    return result;
  }

  /**
   * Create a new silence
   */
  createSilence(silenceData: Partial<Silence>): Silence {
    const silence: Silence = {
      id: this.generateSilenceId(),
      status: {
        state: 'active',
      },
      matchers: silenceData.matchers || [],
      startsAt: silenceData.startsAt || new Date().toISOString(),
      endsAt: silenceData.endsAt || new Date(Date.now() + 1000 * 60 * 60).toISOString(),
      createdBy: silenceData.createdBy || 'user@example.com',
      comment: silenceData.comment || '',
      updatedAt: new Date().toISOString(),
    };

    this.silences.push(silence);
    return silence;
  }

  /**
   * Delete a silence
   */
  deleteSilence(id: string): boolean {
    const index = this.silences.findIndex(s => s.id === id);
    if (index >= 0) {
      this.silences.splice(index, 1);
      return true;
    }
    return false;
  }

  /**
   * Get a specific silence by ID
   */
  getSilence(id: string): Silence | undefined {
    return this.silences.find(s => s.id === id);
  }

  /**
   * Find silences that match an alert
   */
  private findMatchingSilences(alert: Alert): Silence[] {
    const now = Date.now();
    
    return this.silences.filter(silence => {
      // Check if silence is active
      const start = new Date(silence.startsAt).getTime();
      const end = new Date(silence.endsAt).getTime();
      if (now < start || now > end) {
        return false;
      }

      // Check if all matchers match
      return silence.matchers.every(matcher => {
        const labelValue = alert.labels[matcher.name];
        if (!labelValue) return false;

        if (matcher.isRegex) {
          const regex = new RegExp(matcher.value);
          return matcher.isEqual 
            ? regex.test(labelValue)
            : !regex.test(labelValue);
        } else {
          return matcher.isEqual 
            ? labelValue === matcher.value
            : labelValue !== matcher.value;
        }
      });
    });
  }

  /**
   * Generate a fingerprint for an alert
   */
  private generateFingerprint(seed: string): string {
    // Simple hash function for fingerprint
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      const char = seed.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16).padStart(16, '0');
  }

  /**
   * Generate a unique silence ID
   */
  private generateSilenceId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Refresh alerts (simulate new alerts coming in)
   */
  refreshAlerts(): void {
    this.initializeMockAlerts();
  }
}
