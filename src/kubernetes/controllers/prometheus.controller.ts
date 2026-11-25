import { Controller, Get, Post, Query as QParam, Param } from '@nestjs/common';

const CLUSTER = {
  cpuCoresUsed: 1.5,
  cpuCoresTotal: 12,
  cpuCoresRequested: 2.0,
  memUsed: 20 * 1024 ** 3,
  memTotal: 64 * 1024 ** 3,
  memRequested: 24 * 1024 ** 3,
  fsUsed: 100 * 1024 ** 3,
  fsTotal: 500 * 1024 ** 3,
  netIn: 1024 * 1024,
  netOut: 512 * 1024,
  pods: 25,
  nodes: 3,
};

type QueryMatcher = [test: (q: string) => boolean, value: number];

const h = (s: string) => (q: string) => q.includes(s);

const MATCHERS: QueryMatcher[] = [
  // CPU
  [q => h('node_cpu_seconds_total')(q) && h('idle')(q), CLUSTER.cpuCoresUsed],
  [h('kube_node_status_capacity{resource="cpu"'), CLUSTER.cpuCoresTotal],
  [h('kube_pod_resource_request{resource="cpu"'), CLUSTER.cpuCoresRequested],
  // Memory
  [q => h('node_memory_MemTotal_bytes')(q) && h('MemAvailable_bytes')(q), CLUSTER.memUsed],
  [q => h('node_memory_MemTotal_bytes')(q) && !h('MemAvailable_bytes')(q), CLUSTER.memTotal],
  [h('kube_pod_resource_request{resource="memory"'), CLUSTER.memRequested],
  // Storage
  [q => h('node_filesystem_size_bytes')(q) && h('node_filesystem_free_bytes')(q), CLUSTER.fsUsed],
  [q => h('node_filesystem_size_bytes')(q) && !h('node_filesystem_free_bytes')(q), CLUSTER.fsTotal],
  // Network
  [h('node_network_receive_bytes'), CLUSTER.netIn],
  [h('node_network_transmit_bytes'), CLUSTER.netOut],
  // Pods
  [h('kube_running_pod_ready'), CLUSTER.pods],
  [h('kubelet_running_pods'), CLUSTER.pods],
  // Control plane health (100%)
  [q => h('up{job="apiserver"')(q), 100],
  [q => h('up{job="kube-controller-manager"')(q), 100],
  [q => h('up{job="scheduler"')(q), 100],
  [h('apiserver_request_total'), 100],
  // Inventory: nodes
  [q => h('kube_node_status_condition')(q) && h('kube_node_info')(q), CLUSTER.nodes],
  [h('kube_namespace_status_phase'), 7],
  [h('kube_storageclass_info'), 3],
  [h('kube_persistentvolumeclaim_info'), 0],
  [h('kube_pod_status_phase'), CLUSTER.pods],
  // --- ODF / Ceph metrics ---
  [h('odf_system_health_status'), 0],
  [h('odf_system_raw_capacity_total_bytes'), 10995116277760],
  [h('odf_system_raw_capacity_used_bytes'), 1099511627776],
  [h('odf_system_iops_total_bytes'), 150],
  [h('odf_system_latency_seconds'), 0.002],
  [h('odf_system_throughput_total_bytes'), 52428800],
  [h('ocs_health_score'), 0],
  [h('ceph_cluster_total_bytes'), 10995116277760],
  [h('ceph_cluster_total_used_raw_bytes'), 1099511627776],
  [h('ceph_pg_clean'), 256],
  [h('ceph_pg_active'), 256],
  [h('ceph_pg_total'), 256],
  [h('ceph_pool_max_avail'), 3298534883328],
  [h('ceph_pool_stored_raw'), 366503875925],
  [h('ceph_pool_bytes_used'), 366503875925],
  [q => h('ceph_pool_rd')(q) && !h('ceph_pool_rd_bytes')(q), 50],
  [q => h('ceph_pool_wr')(q) && !h('ceph_pool_wr_bytes')(q), 100],
  [h('ceph_pool_rd_bytes'), 26214400],
  [h('ceph_pool_wr_bytes'), 52428800],
  [h('ceph_pool_recovering_bytes_per_sec'), 0],
  [h('ceph_bluestore_bluestore_compressed_original'), 0],
  [h('ceph_bluestore_bluestore_compressed_allocated'), 0],
  [h('cluster:ceph_disk_latency_read'), 0.001],
  [h('cluster:ceph_disk_latency_write'), 0.002],
  // NooBaa metrics
  [h('NooBaa_health_status'), 0],
  [h('NooBaa_rebuild_progress'), 1],
  [h('NooBaa_rebuild_time'), 0],
  [h('NooBaa_providers_physical_size'), 1073741824],
  [h('NooBaa_providers_logical_size'), 2147483648],
  [h('NooBaa_reduction_ratio'), 2],
  [h('job:noobaa_bucket_count:sum'), 1],
  [h('NooBaa_accounts_usage_logical'), 1073741824],
  [h('NooBaa_accounts_usage_read_count'), 100],
  [h('NooBaa_accounts_usage_write_count'), 50],
  // OLM / operator CSV metrics
  [q => h('csv_succeeded')(q) && h('odf-operator')(q), 1],
  [q => h('csv_succeeded')(q) && h('odr-cluster-operator')(q), 1],
  [q => h('kube_running_pod_ready')(q) && h('volsync')(q), 1],
  // Pool mirroring
  [h('ocs_pool_mirroring_image_health'), 1],
  [h('ocs_pool_mirroring_status'), 0],
];

function matchQuery(query: string): number | null {
  for (const [test, value] of MATCHERS) {
    if (test(query)) return value;
  }
  return null;
}

function instantResult(value: number | null) {
  if (value === null) return { status: 'success', data: { resultType: 'vector', result: [] } };
  return {
    status: 'success',
    data: {
      resultType: 'vector',
      result: [{ metric: {}, value: [Date.now() / 1000, String(value)] }],
    },
  };
}

function rangeResult(value: number | null, start: number, end: number, step: number) {
  if (value === null) return { status: 'success', data: { resultType: 'matrix', result: [] } };
  const values: [number, string][] = [];
  for (let t = start; t <= end; t += step) {
    const jitter = value * (0.95 + Math.random() * 0.1);
    values.push([t, String(Number.isInteger(value) ? Math.round(jitter) : +jitter.toFixed(4))]);
  }
  return {
    status: 'success',
    data: { resultType: 'matrix', result: [{ metric: {}, values }] },
  };
}

@Controller('prometheus/api/v1')
export class PrometheusController {
  @Get('query')
  @Post('query')
  query(@QParam('query') query: string) {
    return instantResult(matchQuery(query || ''));
  }

  @Get('query_range')
  @Post('query_range')
  queryRange(
    @QParam('query') query: string,
    @QParam('start') start: string,
    @QParam('end') end: string,
    @QParam('step') step: string,
  ) {
    const s = Number(start) || Date.now() / 1000 - 3600;
    const e = Number(end) || Date.now() / 1000;
    const st = Number(step) || 60;
    return rangeResult(matchQuery(query || ''), s, e, st);
  }

  @Get('rules')
  rules() {
    return { status: 'success', data: { groups: [] } };
  }

  @Get('labels')
  labels() {
    return { status: 'success', data: ['__name__', 'job', 'instance', 'namespace', 'pod', 'node'] };
  }

  @Get('label/:name/values')
  labelValues(@Param('name') name: string) {
    const vals: Record<string, string[]> = {
      job: ['apiserver', 'kube-controller-manager', 'kube-scheduler', 'kubelet', 'node-exporter'],
      namespace: ['default', 'openshift-console', 'openshift-monitoring'],
      node: ['mock-master-0', 'mock-master-1', 'mock-master-2'],
    };
    return { status: 'success', data: vals[name] || [] };
  }

  @Get('targets')
  targets() {
    return { status: 'success', data: { activeTargets: [], droppedTargets: [] } };
  }

  @Get('metadata')
  metadata() {
    return { status: 'success', data: {} };
  }

  @Get('series')
  @Post('series')
  series() {
    return { status: 'success', data: [] };
  }
}
