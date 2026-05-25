import { Injectable } from '@nestjs/common';
import { DataService } from './data.service';

/**
 * Prometheus Metrics Service
 * Generates realistic Prometheus metrics for mock Kubernetes resources
 */
@Injectable()
export class MetricsService {
  constructor(private dataService: DataService) {}

  /**
   * Generate Prometheus metrics in text format
   */
  generateMetrics(): string {
    const metrics: string[] = [];
    const timestamp = Date.now();

    // API Server Metrics
    metrics.push(this.generateApiServerMetrics());
    
    // Resource Count Metrics
    metrics.push(this.generateResourceMetrics());
    
    // Pod Metrics
    metrics.push(this.generatePodMetrics());
    
    // Node Metrics
    metrics.push(this.generateNodeMetrics());
    
    // Controller Metrics
    metrics.push(this.generateControllerMetrics());
    
    // Custom Metrics
    metrics.push(this.generateCustomMetrics());

    return metrics.filter(m => m.length > 0).join('\n\n');
  }

  private generateApiServerMetrics(): string {
    const uptime = Math.floor((Date.now() - this.getStartTime()) / 1000);
    
    return `# HELP apiserver_request_total Counter of apiserver requests
# TYPE apiserver_request_total counter
apiserver_request_total{verb="GET",resource="pods",code="200"} ${this.randomCounter(1000, 5000)}
apiserver_request_total{verb="GET",resource="nodes",code="200"} ${this.randomCounter(500, 1000)}
apiserver_request_total{verb="GET",resource="deployments",code="200"} ${this.randomCounter(800, 2000)}
apiserver_request_total{verb="POST",resource="pods",code="201"} ${this.randomCounter(100, 500)}
apiserver_request_total{verb="DELETE",resource="pods",code="200"} ${this.randomCounter(50, 200)}

# HELP apiserver_request_duration_seconds Request latency in seconds
# TYPE apiserver_request_duration_seconds histogram
apiserver_request_duration_seconds_bucket{verb="GET",le="0.005"} ${this.randomCounter(100, 500)}
apiserver_request_duration_seconds_bucket{verb="GET",le="0.01"} ${this.randomCounter(500, 1000)}
apiserver_request_duration_seconds_bucket{verb="GET",le="0.025"} ${this.randomCounter(1000, 2000)}
apiserver_request_duration_seconds_bucket{verb="GET",le="0.05"} ${this.randomCounter(2000, 3000)}
apiserver_request_duration_seconds_bucket{verb="GET",le="+Inf"} ${this.randomCounter(3000, 5000)}
apiserver_request_duration_seconds_sum{verb="GET"} ${this.randomGauge(10, 50)}
apiserver_request_duration_seconds_count{verb="GET"} ${this.randomCounter(1000, 5000)}

# HELP process_uptime_seconds Process uptime in seconds
# TYPE process_uptime_seconds gauge
process_uptime_seconds ${uptime}`;
  }

  private generateResourceMetrics(): string {
    const pods = this.dataService.getAllPods();
    const nodes = this.dataService.getAllNodes();
    const deployments = this.dataService.getAllDeployments();
    const services = this.dataService.getAllServices();
    const namespaces = this.dataService.getAllNamespaces();

    return `# HELP kube_pod_count Number of pods by phase
# TYPE kube_pod_count gauge
kube_pod_count{phase="Running"} ${pods.filter(p => p.status?.phase === 'Running').length}
kube_pod_count{phase="Pending"} ${pods.filter(p => p.status?.phase === 'Pending').length}
kube_pod_count{phase="Failed"} ${pods.filter(p => p.status?.phase === 'Failed').length}

# HELP kube_node_count Number of nodes by status
# TYPE kube_node_count gauge
kube_node_count{status="Ready"} ${nodes.filter(n => n.status?.conditions?.find(c => c.type === 'Ready' && c.status === 'True')).length}
kube_node_count{status="NotReady"} ${nodes.filter(n => !n.status?.conditions?.find(c => c.type === 'Ready' && c.status === 'True')).length}

# HELP kube_deployment_count Number of deployments
# TYPE kube_deployment_count gauge
kube_deployment_count ${deployments.length}

# HELP kube_service_count Number of services
# TYPE kube_service_count gauge
kube_service_count ${services.length}

# HELP kube_namespace_count Number of namespaces
# TYPE kube_namespace_count gauge
kube_namespace_count ${namespaces.length}`;
  }

  private generatePodMetrics(): string {
    const pods = this.dataService.getAllPods();
    const metrics: string[] = [
      '# HELP kube_pod_container_resource_requests Pod container resource requests',
      '# TYPE kube_pod_container_resource_requests gauge',
    ];

    pods.slice(0, 50).forEach(pod => {
      const namespace = pod.metadata?.namespace || 'default';
      const podName = pod.metadata?.name ?? 'unknown';
      pod.spec?.containers?.forEach(container => {
        const cpuRequests = this.parseCpu(container.resources?.requests?.cpu as string | number | undefined);
        const memRequests = this.parseMemory(container.resources?.requests?.memory as string | number | undefined);
        
        metrics.push(
          `kube_pod_container_resource_requests{namespace="${namespace}",pod="${podName}",container="${container.name}",resource="cpu",unit="core"} ${cpuRequests}`
        );
        metrics.push(
          `kube_pod_container_resource_requests{namespace="${namespace}",pod="${podName}",container="${container.name}",resource="memory",unit="byte"} ${memRequests}`
        );
      });
    });

    metrics.push('');
    metrics.push('# HELP kube_pod_container_resource_limits Pod container resource limits');
    metrics.push('# TYPE kube_pod_container_resource_limits gauge');

    pods.slice(0, 50).forEach(pod => {
      const namespace = pod.metadata?.namespace || 'default';
      const podName = pod.metadata?.name ?? 'unknown';
      pod.spec?.containers?.forEach(container => {
        const cpuLimits = this.parseCpu(container.resources?.limits?.cpu as string | number | undefined);
        const memLimits = this.parseMemory(container.resources?.limits?.memory as string | number | undefined);
        
        metrics.push(
          `kube_pod_container_resource_limits{namespace="${namespace}",pod="${podName}",container="${container.name}",resource="cpu",unit="core"} ${cpuLimits}`
        );
        metrics.push(
          `kube_pod_container_resource_limits{namespace="${namespace}",pod="${podName}",container="${container.name}",resource="memory",unit="byte"} ${memLimits}`
        );
      });
    });

    return metrics.join('\n');
  }

  private generateNodeMetrics(): string {
    const nodes = this.dataService.getAllNodes();
    const metrics: string[] = [
      '# HELP kube_node_status_capacity Node capacity',
      '# TYPE kube_node_status_capacity gauge',
    ];

    nodes.forEach(node => {
      const nodeName = node.metadata?.name ?? 'unknown';
      const capacity = node.status?.capacity;
      const cpuCapacity = this.parseCpu(capacity?.cpu as string | number | undefined);
      const memCapacity = this.parseMemory(capacity?.memory as string | number | undefined);
      const podCapacity = parseInt(String(capacity?.pods ?? '110'), 10);

      metrics.push(
        `kube_node_status_capacity{node="${nodeName}",resource="cpu",unit="core"} ${cpuCapacity}`
      );
      metrics.push(
        `kube_node_status_capacity{node="${nodeName}",resource="memory",unit="byte"} ${memCapacity}`
      );
      metrics.push(
        `kube_node_status_capacity{node="${nodeName}",resource="pods",unit="integer"} ${podCapacity}`
      );
    });

    metrics.push('');
    metrics.push('# HELP kube_node_status_allocatable Node allocatable resources');
    metrics.push('# TYPE kube_node_status_allocatable gauge');

    nodes.forEach(node => {
      const nodeName = node.metadata?.name ?? 'unknown';
      const allocatable = node.status?.allocatable;
      const cpuAllocatable = this.parseCpu(allocatable?.cpu as string | number | undefined);
      const memAllocatable = this.parseMemory(allocatable?.memory as string | number | undefined);
      const podAllocatable = parseInt(String(allocatable?.pods ?? '110'), 10);

      metrics.push(
        `kube_node_status_allocatable{node="${nodeName}",resource="cpu",unit="core"} ${cpuAllocatable}`
      );
      metrics.push(
        `kube_node_status_allocatable{node="${nodeName}",resource="memory",unit="byte"} ${memAllocatable}`
      );
      metrics.push(
        `kube_node_status_allocatable{node="${nodeName}",resource="pods",unit="integer"} ${podAllocatable}`
      );
    });

    return metrics.join('\n');
  }

  private generateControllerMetrics(): string {
    const deployments = this.dataService.getAllDeployments();
    const metrics: string[] = [
      '# HELP kube_deployment_status_replicas Number of replicas per deployment',
      '# TYPE kube_deployment_status_replicas gauge',
    ];

    deployments.forEach(deployment => {
      const namespace = deployment.metadata?.namespace || 'default';
      const name = deployment.metadata?.name ?? 'unknown';
      
      metrics.push(
        `kube_deployment_status_replicas{namespace="${namespace}",deployment="${name}"} ${deployment.spec?.replicas ?? 1}`
      );
      metrics.push(
        `kube_deployment_status_replicas_ready{namespace="${namespace}",deployment="${name}"} ${deployment.status?.readyReplicas || 0}`
      );
      metrics.push(
        `kube_deployment_status_replicas_available{namespace="${namespace}",deployment="${name}"} ${deployment.status?.availableReplicas || 0}`
      );
      metrics.push(
        `kube_deployment_status_replicas_unavailable{namespace="${namespace}",deployment="${name}"} ${deployment.status?.unavailableReplicas || 0}`
      );
    });

    return metrics.join('\n');
  }

  private generateCustomMetrics(): string {
    // Simulate application-specific metrics
    return `# HELP http_requests_total Total HTTP requests
# TYPE http_requests_total counter
http_requests_total{method="GET",endpoint="/api/pods",status="200"} ${this.randomCounter(1000, 5000)}
http_requests_total{method="GET",endpoint="/api/nodes",status="200"} ${this.randomCounter(500, 2000)}
http_requests_total{method="POST",endpoint="/api/pods",status="201"} ${this.randomCounter(100, 500)}

# HELP http_request_duration_seconds HTTP request latency
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_bucket{le="0.01"} ${this.randomCounter(100, 500)}
http_request_duration_seconds_bucket{le="0.05"} ${this.randomCounter(500, 1000)}
http_request_duration_seconds_bucket{le="0.1"} ${this.randomCounter(1000, 2000)}
http_request_duration_seconds_bucket{le="0.5"} ${this.randomCounter(2000, 4000)}
http_request_duration_seconds_bucket{le="+Inf"} ${this.randomCounter(4000, 5000)}

# HELP mock_server_info Mock server information
# TYPE mock_server_info gauge
mock_server_info{version="2.0.0",type="k8s-fake-api"} 1`;
  }

  // Helper methods (accept IQuantity: string | number from kubernetes-models)
  private parseCpu(cpu?: string | number): number {
    if (cpu === undefined || cpu === null) return 0;
    const s = typeof cpu === 'number' ? String(cpu) : cpu;
    if (s.endsWith('m')) {
      return parseInt(s, 10) / 1000;
    }
    return parseFloat(s);
  }

  private parseMemory(memory?: string | number): number {
    if (memory === undefined || memory === null) return 0;
    const s = typeof memory === 'number' ? String(memory) : memory;
    const units: { [key: string]: number } = {
      'Ki': 1024,
      'Mi': 1024 * 1024,
      'Gi': 1024 * 1024 * 1024,
      'Ti': 1024 * 1024 * 1024 * 1024,
    };
    
    for (const [unit, multiplier] of Object.entries(units)) {
      if (s.endsWith(unit)) {
        return parseInt(s, 10) * multiplier;
      }
    }
    return parseInt(s, 10);
  }

  private randomCounter(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  private randomGauge(min: number, max: number): number {
    return (Math.random() * (max - min) + min).toFixed(2) as any;
  }

  private getStartTime(): number {
    // Store start time in memory (could be persisted)
    if (!(globalThis as any).metricsStartTime) {
      (globalThis as any).metricsStartTime = Date.now();
    }
    return (globalThis as any).metricsStartTime;
  }

  /**
   * Generate metrics for a specific namespace
   */
  generateNamespaceMetrics(namespace: string): string {
    const pods = this.dataService.getAllPods().filter(p => p.metadata?.namespace === namespace);
    const deployments = this.dataService.getAllDeployments().filter(d => d.metadata?.namespace === namespace);
    
    const metrics: string[] = [
      `# HELP namespace_pod_count Pods in namespace ${namespace}`,
      `# TYPE namespace_pod_count gauge`,
      `namespace_pod_count{namespace="${namespace}",phase="Running"} ${pods.filter(p => p.status?.phase === 'Running').length}`,
      `namespace_pod_count{namespace="${namespace}",phase="Pending"} ${pods.filter(p => p.status?.phase === 'Pending').length}`,
      '',
      `# HELP namespace_deployment_count Deployments in namespace ${namespace}`,
      `# TYPE namespace_deployment_count gauge`,
      `namespace_deployment_count{namespace="${namespace}"} ${deployments.length}`,
    ];

    return metrics.join('\n');
  }
}
