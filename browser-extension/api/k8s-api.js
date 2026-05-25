/**
 * In-Browser K8s API Implementation
 * Handles all K8s REST API requests within the browser
 */

import db from '../storage/db.js';

class K8sAPI {
  constructor() {
    this.routes = this.setupRoutes();
  }

  setupRoutes() {
    return [
      // Pods
      { method: 'GET', path: '/api/v1/pods', handler: this.listPodsAllNamespaces },
      { method: 'GET', path: '/api/v1/namespaces/:namespace/pods', handler: this.listPods },
      { method: 'GET', path: '/api/v1/namespaces/:namespace/pods/:name', handler: this.getPod },
      { method: 'POST', path: '/api/v1/namespaces/:namespace/pods', handler: this.createPod },
      { method: 'PUT', path: '/api/v1/namespaces/:namespace/pods/:name', handler: this.updatePod },
      { method: 'DELETE', path: '/api/v1/namespaces/:namespace/pods/:name', handler: this.deletePod },

      // Nodes
      { method: 'GET', path: '/api/v1/nodes', handler: this.listNodes },
      { method: 'GET', path: '/api/v1/nodes/:name', handler: this.getNode },
      { method: 'POST', path: '/api/v1/nodes', handler: this.createNode },
      
      // Deployments
      { method: 'GET', path: '/apis/apps/v1/deployments', handler: () => this.listAllNamespaces('deployments') },
      { method: 'GET', path: '/apis/apps/v1/namespaces/:namespace/deployments', handler: (params) => this.listNamespaced('deployments', params.namespace) },
      { method: 'GET', path: '/apis/apps/v1/namespaces/:namespace/deployments/:name', handler: (params) => this.getResource('deployments', params.name, params.namespace) },
      { method: 'POST', path: '/apis/apps/v1/namespaces/:namespace/deployments', handler: this.createDeployment },
      
      // Services
      { method: 'GET', path: '/api/v1/services', handler: () => this.listAllNamespaces('services') },
      { method: 'GET', path: '/api/v1/namespaces/:namespace/services', handler: (params) => this.listNamespaced('services', params.namespace) },
      
      // Namespaces
      { method: 'GET', path: '/api/v1/namespaces', handler: this.listNamespaces },
      { method: 'GET', path: '/api/v1/namespaces/:name', handler: this.getNamespace },
      { method: 'POST', path: '/api/v1/namespaces', handler: this.createNamespace },
      
      // Metrics
      { method: 'GET', path: '/metrics', handler: this.getMetrics },
      { method: 'GET', path: '/federate', handler: this.getFederatedMetrics },
      
      // Prometheus Rules API
      { method: 'GET', path: '/api/prometheus/api/v1/rules', handler: this.getPrometheusRules },
      { method: 'GET', path: '/api/v1/rules', handler: this.getPrometheusRules }, // Alternative path
      
      // Alertmanager Silences API
      { method: 'GET', path: '/api/alertmanager/api/v2/silences', handler: this.getAlertmanagerSilences },
      { method: 'POST', path: '/api/alertmanager/api/v2/silences', handler: this.createAlertmanagerSilence },
      { method: 'DELETE', path: '/api/alertmanager/api/v2/silence/:id', handler: this.deleteAlertmanagerSilence },
      { method: 'GET', path: '/api/v2/silences', handler: this.getAlertmanagerSilences }, // Alternative path
      
      // OLM (Operator Lifecycle Manager) APIs
      { method: 'GET', path: '/api/olm/check-package-manifests/', handler: this.checkPackageManifests },
      { method: 'GET', path: '/api/olm/package-manifests', handler: this.getPackageManifests },
      { method: 'GET', path: '/apis/operators.coreos.com/v1alpha1/subscriptions', handler: this.getSubscriptions },
      { method: 'GET', path: '/apis/operators.coreos.com/v1alpha1/namespaces/:namespace/subscriptions', handler: this.getNamespacedSubscriptions },
      { method: 'GET', path: '/apis/operators.coreos.com/v1alpha1/clusterserviceversions', handler: this.getClusterServiceVersions },
      { method: 'GET', path: '/apis/operators.coreos.com/v1alpha1/namespaces/:namespace/clusterserviceversions', handler: this.getNamespacedCSVs },
      { method: 'GET', path: '/apis/operators.coreos.com/v1alpha1/catalogsources', handler: this.getCatalogSources },
      { method: 'GET', path: '/apis/operators.coreos.com/v1/operatorgroups', handler: this.getOperatorGroups },
      
      // Apply
      { method: 'POST', path: '/api/apply', handler: this.applyYAML },
    ];
  }

  async handleRequest(method, url, body = null) {
    const route = this.matchRoute(method, url);
    
    if (!route) {
      return this.errorResponse(404, `Route not found: ${method} ${url}`);
    }

    try {
      // Extract query parameters from URL
      const urlObj = new URL(url, 'http://dummy');
      const queryParams = {};
      urlObj.searchParams.forEach((value, key) => {
        queryParams[key] = value;
      });
      
      // Merge path params with query params
      const allParams = { ...route.params, ...queryParams };
      
      const result = await route.handler.call(this, allParams, body);
      
      // Check if this is a metrics response (returns plain text)
      if (route.path === '/metrics' || route.path === '/federate') {
        return {
          status: 200,
          headers: { 'Content-Type': 'text/plain; version=0.0.4' },
          body: result,
        };
      }
      
      return this.successResponse(result);
    } catch (error) {
      return this.errorResponse(500, error.message);
    }
  }

  matchRoute(method, url) {
    const urlObj = new URL(url, 'http://dummy');
    const path = urlObj.pathname;

    for (const route of this.routes) {
      if (route.method !== method) continue;

      const match = this.matchPath(route.path, path);
      if (match) {
        return { ...route, params: match };
      }
    }

    return null;
  }

  matchPath(pattern, path) {
    const patternParts = pattern.split('/').filter(Boolean);
    const pathParts = path.split('/').filter(Boolean);

    if (patternParts.length !== pathParts.length) return null;

    const params = {};

    for (let i = 0; i < patternParts.length; i++) {
      const patternPart = patternParts[i];
      const pathPart = pathParts[i];

      if (patternPart.startsWith(':')) {
        params[patternPart.slice(1)] = pathPart;
      } else if (patternPart !== pathPart) {
        return null;
      }
    }

    return params;
  }

  // Generic resource handlers
  async listAllNamespaces(storeName) {
    const items = await db.list(storeName);
    return {
      apiVersion: 'v1',
      kind: 'List',
      items,
    };
  }

  async listNamespaced(storeName, namespace) {
    const items = await db.list(storeName, namespace);
    return {
      apiVersion: 'v1',
      kind: 'List',
      items,
    };
  }

  async getResource(storeName, name, namespace) {
    const resource = await db.getByName(storeName, name, namespace);
    if (!resource) {
      throw new Error(`Resource not found: ${name}`);
    }
    return resource;
  }

  // Pod handlers
  async listPodsAllNamespaces() {
    return this.listAllNamespaces('pods');
  }

  async listPods(params) {
    return this.listNamespaced('pods', params.namespace);
  }

  async getPod(params) {
    return this.getResource('pods', params.name, params.namespace);
  }

  async createPod(params, body) {
    const pod = {
      ...body,
      metadata: {
        ...body.metadata,
        namespace: params.namespace,
      },
      status: {
        phase: 'Pending',
        conditions: [],
      },
    };

    return await db.create('pods', pod);
  }

  async updatePod(params, body) {
    return await db.update('pods', body);
  }

  async deletePod(params) {
    const pod = await this.getPod(params);
    await db.delete('pods', pod.metadata.uid);
    return pod;
  }

  // Node handlers
  async listNodes() {
    return this.listAllNamespaces('nodes');
  }

  async getNode(params) {
    return this.getResource('nodes', params.name, null);
  }

  async createNode(params, body) {
    return await db.create('nodes', body);
  }

  // Namespace handlers
  async listNamespaces() {
    return this.listAllNamespaces('namespaces');
  }

  async getNamespace(params) {
    return this.getResource('namespaces', params.name, null);
  }

  async createNamespace(params, body) {
    const namespace = {
      ...body,
      status: {
        phase: 'Active',
      },
    };
    return await db.create('namespaces', namespace);
  }

  // Deployment handlers
  async createDeployment(params, body) {
    const deployment = {
      ...body,
      metadata: {
        ...body.metadata,
        namespace: params.namespace,
      },
      status: {
        replicas: 0,
        readyReplicas: 0,
        availableReplicas: 0,
        updatedReplicas: 0,
      },
    };

    return await db.create('deployments', deployment);
  }

  // Metrics handler
  async getMetrics() {
    const pods = await db.list('pods');
    const nodes = await db.list('nodes');
    const deployments = await db.list('deployments');
    const services = await db.list('services');
    const namespaces = await db.list('namespaces');

    const metrics = [];
    const timestamp = Date.now();
    const uptime = Math.floor((timestamp - this.getStartTime()) / 1000);

    // API Server Metrics
    metrics.push(`# HELP apiserver_request_total Counter of apiserver requests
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
process_uptime_seconds ${uptime}`);

    // Resource Count Metrics
    const runningPods = pods.filter((p) => p.status.phase === 'Running').length;
    const pendingPods = pods.filter((p) => p.status.phase === 'Pending').length;
    const failedPods = pods.filter((p) => p.status.phase === 'Failed').length;
    const readyNodes = nodes.filter(n => n.status.conditions?.find(c => c.type === 'Ready' && c.status === 'True')).length;
    const notReadyNodes = nodes.length - readyNodes;

    metrics.push(`
# HELP kube_pod_count Number of pods by phase
# TYPE kube_pod_count gauge
kube_pod_count{phase="Running"} ${runningPods}
kube_pod_count{phase="Pending"} ${pendingPods}
kube_pod_count{phase="Failed"} ${failedPods}

# HELP kube_node_count Number of nodes by status
# TYPE kube_node_count gauge
kube_node_count{status="Ready"} ${readyNodes}
kube_node_count{status="NotReady"} ${notReadyNodes}

# HELP kube_deployment_count Number of deployments
# TYPE kube_deployment_count gauge
kube_deployment_count ${deployments.length}

# HELP kube_service_count Number of services
# TYPE kube_service_count gauge
kube_service_count ${services.length}

# HELP kube_namespace_count Number of namespaces
# TYPE kube_namespace_count gauge
kube_namespace_count ${namespaces.length}`);

    // Pod Container Resource Metrics
    metrics.push(`
# HELP kube_pod_container_resource_requests Pod container resource requests
# TYPE kube_pod_container_resource_requests gauge`);

    pods.slice(0, 50).forEach(pod => {
      const namespace = pod.metadata.namespace || 'default';
      const podName = pod.metadata.name;
      
      pod.spec.containers?.forEach(container => {
        const cpuRequests = this.parseCpu(container.resources?.requests?.cpu || '100m');
        const memRequests = this.parseMemory(container.resources?.requests?.memory || '128Mi');
        
        metrics.push(
          `kube_pod_container_resource_requests{namespace="${namespace}",pod="${podName}",container="${container.name}",resource="cpu",unit="core"} ${cpuRequests}`
        );
        metrics.push(
          `kube_pod_container_resource_requests{namespace="${namespace}",pod="${podName}",container="${container.name}",resource="memory",unit="byte"} ${memRequests}`
        );
      });
    });

    metrics.push(`
# HELP kube_pod_container_resource_limits Pod container resource limits
# TYPE kube_pod_container_resource_limits gauge`);

    pods.slice(0, 50).forEach(pod => {
      const namespace = pod.metadata.namespace || 'default';
      const podName = pod.metadata.name;
      
      pod.spec.containers?.forEach(container => {
        const cpuLimits = this.parseCpu(container.resources?.limits?.cpu || '200m');
        const memLimits = this.parseMemory(container.resources?.limits?.memory || '256Mi');
        
        metrics.push(
          `kube_pod_container_resource_limits{namespace="${namespace}",pod="${podName}",container="${container.name}",resource="cpu",unit="core"} ${cpuLimits}`
        );
        metrics.push(
          `kube_pod_container_resource_limits{namespace="${namespace}",pod="${podName}",container="${container.name}",resource="memory",unit="byte"} ${memLimits}`
        );
      });
    });

    // Node Metrics
    metrics.push(`
# HELP kube_node_status_capacity Node capacity
# TYPE kube_node_status_capacity gauge`);

    nodes.forEach(node => {
      const nodeName = node.metadata.name;
      const cpuCapacity = this.parseCpu(node.status.capacity?.cpu || '4');
      const memCapacity = this.parseMemory(node.status.capacity?.memory || '16Gi');
      const podCapacity = parseInt(node.status.capacity?.pods || '110');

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

    metrics.push(`
# HELP kube_node_status_allocatable Node allocatable resources
# TYPE kube_node_status_allocatable gauge`);

    nodes.forEach(node => {
      const nodeName = node.metadata.name;
      const cpuAllocatable = this.parseCpu(node.status.allocatable?.cpu || '3.9');
      const memAllocatable = this.parseMemory(node.status.allocatable?.memory || '15Gi');
      const podAllocatable = parseInt(node.status.allocatable?.pods || '110');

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

    // Deployment Metrics
    metrics.push(`
# HELP kube_deployment_status_replicas Number of replicas per deployment
# TYPE kube_deployment_status_replicas gauge`);

    deployments.forEach(deployment => {
      const namespace = deployment.metadata.namespace || 'default';
      const name = deployment.metadata.name;
      
      metrics.push(
        `kube_deployment_status_replicas{namespace="${namespace}",deployment="${name}"} ${deployment.spec.replicas || 1}`
      );
      metrics.push(
        `kube_deployment_status_replicas_ready{namespace="${namespace}",deployment="${name}"} ${deployment.status?.readyReplicas || deployment.spec.replicas || 1}`
      );
      metrics.push(
        `kube_deployment_status_replicas_available{namespace="${namespace}",deployment="${name}"} ${deployment.status?.availableReplicas || deployment.spec.replicas || 1}`
      );
      metrics.push(
        `kube_deployment_status_replicas_unavailable{namespace="${namespace}",deployment="${name}"} ${deployment.status?.unavailableReplicas || 0}`
      );
    });

    // Custom Application Metrics
    metrics.push(`
# HELP http_requests_total Total HTTP requests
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
mock_server_info{version="2.0.0",type="k8s-fake-api",mode="in-browser"} 1`);

    return metrics.join('\n');
  }

  async getFederatedMetrics() {
    // Federated metrics return the same data but with additional metadata
    const baseMetrics = await this.getMetrics();
    
    // Add federation-specific labels
    const federatedMetrics = baseMetrics
      .split('\n')
      .map(line => {
        if (line.startsWith('#') || !line.trim()) {
          return line;
        }
        // Add instance label to metric lines
        if (line.includes('{')) {
          return line.replace('{', '{instance="in-browser-mock",');
        } else if (line.includes(' ')) {
          const [metric, value] = line.split(' ');
          return `${metric}{instance="in-browser-mock"} ${value}`;
        }
        return line;
      })
      .join('\n');

    return federatedMetrics;
  }

  // Helper methods for metrics
  parseCpu(cpu) {
    if (!cpu) return 0;
    if (typeof cpu === 'string' && cpu.endsWith('m')) {
      return parseInt(cpu) / 1000; // millicores to cores
    }
    return parseFloat(cpu) || 0;
  }

  parseMemory(memory) {
    if (!memory) return 0;
    const units = {
      'Ki': 1024,
      'Mi': 1024 * 1024,
      'Gi': 1024 * 1024 * 1024,
      'Ti': 1024 * 1024 * 1024 * 1024,
    };
    
    for (const [unit, multiplier] of Object.entries(units)) {
      if (memory.endsWith(unit)) {
        return parseInt(memory) * multiplier;
      }
    }
    
    return parseInt(memory) || 0;
  }

  randomCounter(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  randomGauge(min, max) {
    return (Math.random() * (max - min) + min).toFixed(2);
  }

  getStartTime() {
    if (!globalThis.metricsStartTime) {
      globalThis.metricsStartTime = Date.now();
    }
    return globalThis.metricsStartTime;
  }

  // Prometheus Rules API
  async getPrometheusRules() {
    const pods = await db.list('pods');
    const nodes = await db.list('nodes');
    const deployments = await db.list('deployments');
    
    // Generate realistic Prometheus rules
    const groups = [
      {
        name: 'kubernetes-system-apiserver',
        file: '/etc/prometheus/rules/k8s-system.yml',
        rules: [
          {
            alert: 'KubeAPIDown',
            expr: 'absent(up{job="kubernetes-apiserver"} == 1)',
            for: '15m',
            labels: {
              severity: 'critical',
            },
            annotations: {
              description: 'KubeAPI has disappeared from Prometheus target discovery.',
              summary: 'Target disappeared from Prometheus target discovery.',
            },
            state: 'inactive',
            health: 'ok',
            type: 'alerting',
          },
          {
            alert: 'KubeAPIErrorsHigh',
            expr: 'rate(apiserver_request_total{code=~"5.."}[5m]) > 0.1',
            for: '10m',
            labels: {
              severity: 'warning',
            },
            annotations: {
              description: 'API server is returning errors for {{ $value | humanizePercentage }} of requests.',
              summary: 'API server request errors are high.',
            },
            state: 'inactive',
            health: 'ok',
            type: 'alerting',
          },
        ],
        interval: 30,
        evaluationTime: 0.002,
        lastEvaluation: new Date().toISOString(),
      },
      {
        name: 'kubernetes-apps',
        file: '/etc/prometheus/rules/k8s-apps.yml',
        rules: [
          {
            alert: 'KubePodCrashLooping',
            expr: 'rate(kube_pod_container_status_restarts_total[15m]) * 60 * 5 > 0',
            for: '15m',
            labels: {
              severity: 'warning',
            },
            annotations: {
              description: 'Pod {{ $labels.namespace }}/{{ $labels.pod }} ({{ $labels.container }}) is restarting {{ printf "%.2f" $value }} times / 5 minutes.',
              summary: 'Pod is crash looping.',
            },
            state: 'inactive',
            health: 'ok',
            type: 'alerting',
          },
          {
            alert: 'KubePodNotReady',
            expr: 'sum by (namespace, pod) (kube_pod_status_phase{phase=~"Pending|Unknown"}) > 0',
            for: '15m',
            labels: {
              severity: 'warning',
            },
            annotations: {
              description: 'Pod {{ $labels.namespace }}/{{ $labels.pod }} has been in a non-ready state for longer than 15 minutes.',
              summary: 'Pod has been in a non-ready state for more than 15 minutes.',
            },
            state: pods.some(p => p.status.phase === 'Pending') ? 'pending' : 'inactive',
            health: 'ok',
            type: 'alerting',
          },
          {
            alert: 'KubeDeploymentReplicasMismatch',
            expr: 'kube_deployment_spec_replicas != kube_deployment_status_replicas_available',
            for: '15m',
            labels: {
              severity: 'warning',
            },
            annotations: {
              description: 'Deployment {{ $labels.namespace }}/{{ $labels.deployment }} has not matched the expected number of replicas for longer than 15 minutes.',
              summary: 'Deployment has not matched the expected number of replicas.',
            },
            state: 'inactive',
            health: 'ok',
            type: 'alerting',
          },
        ],
        interval: 30,
        evaluationTime: 0.003,
        lastEvaluation: new Date().toISOString(),
      },
      {
        name: 'kubernetes-resources',
        file: '/etc/prometheus/rules/k8s-resources.yml',
        rules: [
          {
            alert: 'KubeNodeNotReady',
            expr: 'kube_node_status_condition{condition="Ready",status="true"} == 0',
            for: '15m',
            labels: {
              severity: 'warning',
            },
            annotations: {
              description: 'Node {{ $labels.node }} has been unready for more than 15 minutes.',
              summary: 'Node is not ready.',
            },
            state: nodes.some(n => !n.status.conditions?.find(c => c.type === 'Ready' && c.status === 'True')) ? 'pending' : 'inactive',
            health: 'ok',
            type: 'alerting',
          },
          {
            alert: 'KubeNodeUnreachable',
            expr: 'kube_node_spec_taint{effect="NoSchedule",key="node.kubernetes.io/unreachable"} == 1',
            for: '15m',
            labels: {
              severity: 'warning',
            },
            annotations: {
              description: 'Node {{ $labels.node }} is unreachable and some workloads may be rescheduled.',
              summary: 'Node is unreachable.',
            },
            state: 'inactive',
            health: 'ok',
            type: 'alerting',
          },
          {
            record: 'node:node_cpu_utilization:ratio',
            expr: 'avg by (node) (rate(node_cpu_seconds_total{mode!="idle"}[5m]))',
            labels: {},
            health: 'ok',
            type: 'recording',
          },
          {
            record: 'node:node_memory_utilization:ratio',
            expr: '1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)',
            labels: {},
            health: 'ok',
            type: 'recording',
          },
        ],
        interval: 30,
        evaluationTime: 0.004,
        lastEvaluation: new Date().toISOString(),
      },
      {
        name: 'custom-application-rules',
        file: '/etc/prometheus/rules/custom-apps.yml',
        rules: [
          {
            alert: 'HighErrorRate',
            expr: 'rate(http_requests_total{status=~"5.."}[5m]) > 0.05',
            for: '5m',
            labels: {
              severity: 'warning',
              team: 'backend',
            },
            annotations: {
              description: 'Error rate is {{ $value | humanizePercentage }} for {{ $labels.endpoint }}.',
              summary: 'High HTTP error rate detected.',
            },
            state: 'inactive',
            health: 'ok',
            type: 'alerting',
          },
          {
            alert: 'HighLatency',
            expr: 'histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m])) > 0.5',
            for: '10m',
            labels: {
              severity: 'warning',
              team: 'backend',
            },
            annotations: {
              description: 'P95 latency is {{ $value }}s for {{ $labels.endpoint }}.',
              summary: 'High latency detected.',
            },
            state: 'inactive',
            health: 'ok',
            type: 'alerting',
          },
        ],
        interval: 30,
        evaluationTime: 0.001,
        lastEvaluation: new Date().toISOString(),
      },
    ];

    return {
      status: 'success',
      data: {
        groups,
      },
    };
  }

  // Alertmanager Silences API
  async getAlertmanagerSilences() {
    // Get or initialize silences from storage
    if (!globalThis.alertmanagerSilences) {
      globalThis.alertmanagerSilences = [
        {
          id: 'silence-1',
          status: {
            state: 'active',
          },
          matchers: [
            {
              name: 'alertname',
              value: 'KubePodNotReady',
              isRegex: false,
              isEqual: true,
            },
            {
              name: 'namespace',
              value: 'default',
              isRegex: false,
              isEqual: true,
            },
          ],
          startsAt: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago
          endsAt: new Date(Date.now() + 3600000).toISOString(), // 1 hour from now
          updatedAt: new Date().toISOString(),
          createdBy: 'admin@example.com',
          comment: 'Maintenance window for pod upgrades',
        },
        {
          id: 'silence-2',
          status: {
            state: 'expired',
          },
          matchers: [
            {
              name: 'severity',
              value: 'warning',
              isRegex: false,
              isEqual: true,
            },
          ],
          startsAt: new Date(Date.now() - 7200000).toISOString(), // 2 hours ago
          endsAt: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago (expired)
          updatedAt: new Date(Date.now() - 3600000).toISOString(),
          createdBy: 'sre-team@example.com',
          comment: 'Temporary silence during deployment',
        },
      ];
    }

    return globalThis.alertmanagerSilences;
  }

  async createAlertmanagerSilence(params, body) {
    const silence = {
      id: `silence-${Date.now()}`,
      status: {
        state: 'active',
      },
      matchers: body.matchers || [],
      startsAt: body.startsAt || new Date().toISOString(),
      endsAt: body.endsAt || new Date(Date.now() + 3600000).toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: body.createdBy || 'user@example.com',
      comment: body.comment || 'Created via API',
    };

    if (!globalThis.alertmanagerSilences) {
      globalThis.alertmanagerSilences = [];
    }

    globalThis.alertmanagerSilences.push(silence);

    return {
      silenceID: silence.id,
    };
  }

  async deleteAlertmanagerSilence(params) {
    const { id } = params;
    
    if (!globalThis.alertmanagerSilences) {
      globalThis.alertmanagerSilences = [];
    }

    const index = globalThis.alertmanagerSilences.findIndex(s => s.id === id);
    
    if (index === -1) {
      throw new Error(`Silence ${id} not found`);
    }

    globalThis.alertmanagerSilences.splice(index, 1);

    return {
      status: 'success',
    };
  }

  // OLM (Operator Lifecycle Manager) APIs
  async checkPackageManifests(params, body) {
    // Parse query params from URL (this would come from the request)
    // For now, we'll check if package exists
    const name = params.name || 'lightspeed-operator'; // From query string
    const namespace = params.namespace || 'openshift-marketplace';
    
    // Get or initialize package manifests
    const packages = this.getOLMPackages();
    const pkg = packages.find(p => p.status.packageName === name);
    
    if (!pkg) {
      return {
        exists: false,
        message: `Package ${name} not found in namespace ${namespace}`,
      };
    }
    
    return {
      exists: true,
      package: pkg,
    };
  }

  async getPackageManifests() {
    const packages = this.getOLMPackages();
    
    return {
      apiVersion: 'packages.operators.coreos.com/v1',
      kind: 'PackageManifestList',
      items: packages,
    };
  }

  async getSubscriptions() {
    const subscriptions = this.getOLMSubscriptions();
    
    return {
      apiVersion: 'operators.coreos.com/v1alpha1',
      kind: 'SubscriptionList',
      items: subscriptions,
    };
  }

  async getNamespacedSubscriptions(params) {
    const { namespace } = params;
    const subscriptions = this.getOLMSubscriptions().filter(
      s => s.metadata.namespace === namespace
    );
    
    return {
      apiVersion: 'operators.coreos.com/v1alpha1',
      kind: 'SubscriptionList',
      items: subscriptions,
    };
  }

  async getClusterServiceVersions() {
    const csvs = this.getOLMCSVs();
    
    return {
      apiVersion: 'operators.coreos.com/v1alpha1',
      kind: 'ClusterServiceVersionList',
      items: csvs,
    };
  }

  async getNamespacedCSVs(params) {
    const { namespace } = params;
    const csvs = this.getOLMCSVs().filter(
      c => c.metadata.namespace === namespace
    );
    
    return {
      apiVersion: 'operators.coreos.com/v1alpha1',
      kind: 'ClusterServiceVersionList',
      items: csvs,
    };
  }

  async getCatalogSources() {
    const catalogSources = [
      {
        apiVersion: 'operators.coreos.com/v1alpha1',
        kind: 'CatalogSource',
        metadata: {
          name: 'redhat-operators',
          namespace: 'openshift-marketplace',
          uid: 'catalog-1',
          creationTimestamp: new Date(Date.now() - 86400000).toISOString(),
        },
        spec: {
          sourceType: 'grpc',
          image: 'registry.redhat.io/redhat/redhat-operator-index:v4.12',
          displayName: 'Red Hat Operators',
          publisher: 'Red Hat',
          updateStrategy: {
            registryPoll: {
              interval: '10m',
            },
          },
        },
        status: {
          connectionState: {
            lastObservedState: 'READY',
          },
        },
      },
      {
        apiVersion: 'operators.coreos.com/v1alpha1',
        kind: 'CatalogSource',
        metadata: {
          name: 'community-operators',
          namespace: 'openshift-marketplace',
          uid: 'catalog-2',
          creationTimestamp: new Date(Date.now() - 86400000).toISOString(),
        },
        spec: {
          sourceType: 'grpc',
          image: 'registry.redhat.io/redhat/community-operator-index:v4.12',
          displayName: 'Community Operators',
          publisher: 'Community',
          updateStrategy: {
            registryPoll: {
              interval: '10m',
            },
          },
        },
        status: {
          connectionState: {
            lastObservedState: 'READY',
          },
        },
      },
    ];
    
    return {
      apiVersion: 'operators.coreos.com/v1alpha1',
      kind: 'CatalogSourceList',
      items: catalogSources,
    };
  }

  async getOperatorGroups() {
    const operatorGroups = [
      {
        apiVersion: 'operators.coreos.com/v1',
        kind: 'OperatorGroup',
        metadata: {
          name: 'global-operators',
          namespace: 'openshift-operators',
          uid: 'og-1',
          creationTimestamp: new Date(Date.now() - 86400000).toISOString(),
        },
        spec: {},
        status: {
          namespaces: [''],
        },
      },
    ];
    
    return {
      apiVersion: 'operators.coreos.com/v1',
      kind: 'OperatorGroupList',
      items: operatorGroups,
    };
  }

  // Helper to generate OLM package manifests
  getOLMPackages() {
    return [
      {
        apiVersion: 'packages.operators.coreos.com/v1',
        kind: 'PackageManifest',
        metadata: {
          name: 'lightspeed-operator',
          namespace: 'openshift-marketplace',
          uid: 'pkg-1',
          creationTimestamp: new Date(Date.now() - 86400000).toISOString(),
          labels: {
            catalog: 'redhat-operators',
            'catalog-namespace': 'openshift-marketplace',
          },
        },
        spec: {},
        status: {
          catalogSource: 'redhat-operators',
          catalogSourceDisplayName: 'Red Hat Operators',
          catalogSourceNamespace: 'openshift-marketplace',
          catalogSourcePublisher: 'Red Hat',
          provider: {
            name: 'Red Hat',
          },
          packageName: 'lightspeed-operator',
          channels: [
            {
              name: 'stable',
              currentCSV: 'lightspeed-operator.v1.0.0',
              currentCSVDesc: {
                displayName: 'Lightspeed Operator',
                version: '1.0.0',
                description: 'Operator for managing Lightspeed instances',
                annotations: {
                  'operatorframework.io/suggested-namespace': 'openshift-lightspeed',
                },
                installModes: [
                  { type: 'OwnNamespace', supported: true },
                  { type: 'SingleNamespace', supported: true },
                  { type: 'MultiNamespace', supported: false },
                  { type: 'AllNamespaces', supported: false },
                ],
              },
            },
          ],
          defaultChannel: 'stable',
        },
      },
      {
        apiVersion: 'packages.operators.coreos.com/v1',
        kind: 'PackageManifest',
        metadata: {
          name: 'prometheus-operator',
          namespace: 'openshift-marketplace',
          uid: 'pkg-2',
          creationTimestamp: new Date(Date.now() - 86400000).toISOString(),
          labels: {
            catalog: 'community-operators',
            'catalog-namespace': 'openshift-marketplace',
          },
        },
        spec: {},
        status: {
          catalogSource: 'community-operators',
          catalogSourceDisplayName: 'Community Operators',
          catalogSourceNamespace: 'openshift-marketplace',
          catalogSourcePublisher: 'Community',
          provider: {
            name: 'Prometheus Community',
          },
          packageName: 'prometheus-operator',
          channels: [
            {
              name: 'beta',
              currentCSV: 'prometheus-operator.v0.56.0',
              currentCSVDesc: {
                displayName: 'Prometheus Operator',
                version: '0.56.0',
                description: 'Operator for running Prometheus on Kubernetes',
                installModes: [
                  { type: 'OwnNamespace', supported: true },
                  { type: 'SingleNamespace', supported: true },
                  { type: 'MultiNamespace', supported: true },
                  { type: 'AllNamespaces', supported: true },
                ],
              },
            },
          ],
          defaultChannel: 'beta',
        },
      },
      {
        apiVersion: 'packages.operators.coreos.com/v1',
        kind: 'PackageManifest',
        metadata: {
          name: 'jaeger-operator',
          namespace: 'openshift-marketplace',
          uid: 'pkg-3',
          creationTimestamp: new Date(Date.now() - 86400000).toISOString(),
          labels: {
            catalog: 'community-operators',
            'catalog-namespace': 'openshift-marketplace',
          },
        },
        spec: {},
        status: {
          catalogSource: 'community-operators',
          catalogSourceDisplayName: 'Community Operators',
          catalogSourceNamespace: 'openshift-marketplace',
          catalogSourcePublisher: 'Community',
          provider: {
            name: 'Jaeger Community',
          },
          packageName: 'jaeger-operator',
          channels: [
            {
              name: 'stable',
              currentCSV: 'jaeger-operator.v1.42.0',
              currentCSVDesc: {
                displayName: 'Jaeger Operator',
                version: '1.42.0',
                description: 'Operator for deploying Jaeger tracing',
                installModes: [
                  { type: 'OwnNamespace', supported: true },
                  { type: 'SingleNamespace', supported: true },
                  { type: 'MultiNamespace', supported: false },
                  { type: 'AllNamespaces', supported: true },
                ],
              },
            },
          ],
          defaultChannel: 'stable',
        },
      },
    ];
  }

  // Helper to generate OLM subscriptions
  getOLMSubscriptions() {
    return [
      {
        apiVersion: 'operators.coreos.com/v1alpha1',
        kind: 'Subscription',
        metadata: {
          name: 'lightspeed-operator',
          namespace: 'openshift-lightspeed',
          uid: 'sub-1',
          creationTimestamp: new Date(Date.now() - 3600000).toISOString(),
        },
        spec: {
          channel: 'stable',
          installPlanApproval: 'Automatic',
          name: 'lightspeed-operator',
          source: 'redhat-operators',
          sourceNamespace: 'openshift-marketplace',
        },
        status: {
          conditions: [
            {
              type: 'CatalogSourcesUnhealthy',
              status: 'False',
              reason: 'AllCatalogSourcesHealthy',
              lastTransitionTime: new Date().toISOString(),
            },
          ],
          currentCSV: 'lightspeed-operator.v1.0.0',
          installedCSV: 'lightspeed-operator.v1.0.0',
          installPlanRef: {
            name: 'install-lightspeed',
            namespace: 'openshift-lightspeed',
          },
          state: 'AtLatestKnown',
        },
      },
    ];
  }

  // Helper to generate ClusterServiceVersions
  getOLMCSVs() {
    return [
      {
        apiVersion: 'operators.coreos.com/v1alpha1',
        kind: 'ClusterServiceVersion',
        metadata: {
          name: 'lightspeed-operator.v1.0.0',
          namespace: 'openshift-lightspeed',
          uid: 'csv-1',
          creationTimestamp: new Date(Date.now() - 3600000).toISOString(),
          annotations: {
            'alm-examples': '[]',
            capabilities: 'Basic Install',
            categories: 'AI/Machine Learning',
            description: 'Operator for managing Lightspeed instances',
          },
        },
        spec: {
          displayName: 'Lightspeed Operator',
          version: '1.0.0',
          description: 'Operator for managing Lightspeed AI instances in OpenShift',
          provider: {
            name: 'Red Hat',
          },
          installModes: [
            { type: 'OwnNamespace', supported: true },
            { type: 'SingleNamespace', supported: true },
            { type: 'MultiNamespace', supported: false },
            { type: 'AllNamespaces', supported: false },
          ],
          install: {
            strategy: 'deployment',
            spec: {
              permissions: [],
              clusterPermissions: [],
              deployments: [
                {
                  name: 'lightspeed-operator-controller',
                  spec: {
                    replicas: 1,
                    selector: {
                      matchLabels: {
                        app: 'lightspeed-operator',
                      },
                    },
                  },
                },
              ],
            },
          },
        },
        status: {
          phase: 'Succeeded',
          reason: 'InstallSucceeded',
          message: 'install strategy completed with no errors',
          conditions: [
            {
              type: 'Succeeded',
              status: 'True',
              reason: 'InstallSucceeded',
              lastTransitionTime: new Date().toISOString(),
            },
          ],
        },
      },
    ];
  }

  // Apply YAML
  async applyYAML(params, body) {
    const resources = body.resources || [body.resource];
    const results = [];

    for (const resource of resources) {
      try {
        const storeName = this.getStoreName(resource.kind);
        const existing = await db.getByName(
          storeName,
          resource.metadata.name,
          resource.metadata.namespace
        );

        if (existing) {
          await db.update(storeName, { ...existing, ...resource });
          results.push({ status: 'Updated', resource });
        } else {
          await db.create(storeName, resource);
          results.push({ status: 'Created', resource });
        }
      } catch (error) {
        results.push({ status: 'Failed', resource, error: error.message });
      }
    }

    return { results };
  }

  getStoreName(kind) {
    const mapping = {
      Pod: 'pods',
      Node: 'nodes',
      Deployment: 'deployments',
      Service: 'services',
      Namespace: 'namespaces',
      ConfigMap: 'configmaps',
      Secret: 'secrets',
      StatefulSet: 'statefulsets',
      DaemonSet: 'daemonsets',
    };

    return mapping[kind] || kind.toLowerCase() + 's';
  }

  // Response helpers
  successResponse(data) {
    return {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    };
  }

  errorResponse(status, message) {
    return {
      status,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'Status',
        apiVersion: 'v1',
        status: 'Failure',
        message,
        code: status,
      }),
    };
  }
}

// Export singleton
const api = new K8sAPI();
export default api;
