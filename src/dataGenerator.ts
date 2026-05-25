import {
  Pod,
  Deployment,
  Service,
  Node,
  Namespace,
  ConfigMap,
  Secret,
  StatefulSet,
  DaemonSet,
  KubeMetadata,
  CustomResource,
} from './types';

export interface GeneratorConfig {
  numPods: number;
  numDeployments: number;
  numServices: number;
  numNodes: number;
  numNamespaces: number;
  numConfigMaps: number;
  numSecrets: number;
  numStatefulSets: number;
  numDaemonSets: number;
}

function generateUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function generateMetadata(
  name: string,
  namespace?: string,
  labels?: Record<string, string>
): KubeMetadata {
  return {
    name,
    namespace,
    uid: generateUID(),
    resourceVersion: Math.floor(Math.random() * 100000).toString(),
    creationTimestamp: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString(),
    labels: labels || {},
    annotations: {},
  };
}

export function generateNamespaces(config: GeneratorConfig): Namespace[] {
  const namespaces: Namespace[] = [
    {
      kind: 'Namespace',
      apiVersion: 'v1',
      metadata: generateMetadata('default'),
      status: { phase: 'Active' },
    },
    {
      kind: 'Namespace',
      apiVersion: 'v1',
      metadata: generateMetadata('kube-system'),
      status: { phase: 'Active' },
    },
    {
      kind: 'Namespace',
      apiVersion: 'v1',
      metadata: generateMetadata('kube-public'),
      status: { phase: 'Active' },
    },
    {
      kind: 'Namespace',
      apiVersion: 'v1',
      metadata: generateMetadata('openshift-storage'),
      status: { phase: 'Active' },
    },
  ];

  for (let i = 0; i < config.numNamespaces; i++) {
    namespaces.push({
      kind: 'Namespace',
      apiVersion: 'v1',
      metadata: generateMetadata(`namespace-${i}`),
      status: { phase: 'Active' },
    });
  }

  return namespaces;
}

const POD_PHASES = ['Running', 'Pending', 'Running', 'Running', 'Running'] as const;

export function generatePods(namespaces: string[], config: GeneratorConfig): Pod[] {
  const pods: Pod[] = [];
  const images = [
    'nginx:1.21',
    'redis:6.2',
    'postgres:14',
    'mongo:5.0',
    'mysql:8.0',
    'node:18-alpine',
    'python:3.11-slim',
  ];

  for (let i = 0; i < config.numPods; i++) {
    const namespace = namespaces[Math.floor(Math.random() * namespaces.length)];
    const appName = `app-${Math.floor(i / 3)}`;
    const labels = {
      app: appName,
      version: 'v1',
      environment: Math.random() > 0.5 ? 'production' : 'development',
    };

    const phase = POD_PHASES[Math.floor(Math.random() * POD_PHASES.length)];
    
    pods.push({
      kind: 'Pod',
      apiVersion: 'v1',
      metadata: generateMetadata(`pod-${i}`, namespace, labels),
      spec: {
        containers: [
          {
            name: 'main',
            image: images[Math.floor(Math.random() * images.length)],
            ports: [
              {
                containerPort: 8080,
                protocol: 'TCP',
              },
            ],
            resources: {
              requests: {
                cpu: `${Math.floor(Math.random() * 500) + 100}m`,
                memory: `${Math.floor(Math.random() * 512) + 128}Mi`,
              },
              limits: {
                cpu: `${Math.floor(Math.random() * 1000) + 500}m`,
                memory: `${Math.floor(Math.random() * 1024) + 512}Mi`,
              },
            },
          },
        ],
        nodeName: `node-${Math.floor(Math.random() * config.numNodes)}`,
      },
      status: {
        phase,
        podIP: phase === 'Running' ? `10.244.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}` : undefined,
        startTime: phase === 'Running' ? new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000).toISOString() : undefined,
        conditions: [
          {
            type: 'Ready',
            status: phase === 'Running' ? 'True' : 'False',
            lastTransitionTime: new Date().toISOString(),
          },
        ],
      },
    });
  }

  return pods;
}

export function generateDeployments(namespaces: string[], config: GeneratorConfig): Deployment[] {
  const deployments: Deployment[] = [];
  const images = ['nginx:1.21', 'redis:6.2', 'node:18-alpine', 'python:3.11-slim'];

  for (let i = 0; i < config.numDeployments; i++) {
    const namespace = namespaces[Math.floor(Math.random() * namespaces.length)];
    const appName = `deployment-${i}`;
    const labels = { app: appName, tier: 'backend' };
    const replicas = Math.floor(Math.random() * 5) + 1;

    deployments.push({
      kind: 'Deployment',
      apiVersion: 'apps/v1',
      metadata: generateMetadata(appName, namespace, labels),
      spec: {
        replicas,
        selector: { matchLabels: labels },
        template: {
          metadata: { labels },
          spec: {
            containers: [
              {
                name: 'main',
                image: images[Math.floor(Math.random() * images.length)],
                ports: [{ containerPort: 8080 }],
              },
            ],
          },
        },
      },
      status: {
        replicas,
        availableReplicas: Math.floor(Math.random() * replicas) + 1,
        readyReplicas: replicas,
        updatedReplicas: replicas,
        unavailableReplicas: 0,
      },
    });
  }

  return deployments;
}

const SERVICE_TYPES = ['ClusterIP', 'NodePort', 'LoadBalancer', 'ClusterIP', 'ClusterIP'] as const;

export function generateServices(namespaces: string[], config: GeneratorConfig): Service[] {
  const services: Service[] = [];

  for (let i = 0; i < config.numServices; i++) {
    const namespace = namespaces[Math.floor(Math.random() * namespaces.length)];
    const appName = `service-${i}`;
    const labels = { app: appName };
    const type = SERVICE_TYPES[Math.floor(Math.random() * SERVICE_TYPES.length)];

    services.push({
      kind: 'Service',
      apiVersion: 'v1',
      metadata: generateMetadata(appName, namespace, labels),
      spec: {
        type,
        selector: labels,
        ports: [
          {
            protocol: 'TCP',
            port: 80,
            targetPort: 8080,
            nodePort: type === 'NodePort' ? 30000 + i : undefined,
          },
        ],
        clusterIP: `10.96.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`,
      },
      status: type === 'LoadBalancer' ? {
        loadBalancer: {
          ingress: [{ ip: `203.0.113.${Math.floor(Math.random() * 256)}` }],
        },
      } : undefined,
    });
  }

  return services;
}

export function generateNodes(config: GeneratorConfig): Node[] {
  const nodes: Node[] = [];

  for (let i = 0; i < config.numNodes; i++) {
    nodes.push({
      kind: 'Node',
      apiVersion: 'v1',
      metadata: generateMetadata(`node-${i}`, undefined, {
        'kubernetes.io/hostname': `node-${i}`,
        'node-role.kubernetes.io/worker': '',
      }),
      spec: {
        podCIDR: `10.244.${i}.0/24`,
      },
      status: {
        conditions: [
          {
            type: 'Ready',
            status: 'True',
            lastHeartbeatTime: new Date().toISOString(),
            lastTransitionTime: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
            reason: 'KubeletReady',
            message: 'kubelet is posting ready status',
          },
        ],
        addresses: [
          { type: 'InternalIP', address: `192.168.1.${10 + i}` },
          { type: 'Hostname', address: `node-${i}` },
        ],
        capacity: {
          cpu: `${Math.floor(Math.random() * 16) + 4}`,
          memory: `${Math.floor(Math.random() * 32) + 8}Gi`,
          pods: '110',
        },
        allocatable: {
          cpu: `${Math.floor(Math.random() * 14) + 3}`,
          memory: `${Math.floor(Math.random() * 30) + 6}Gi`,
          pods: '110',
        },
        nodeInfo: {
          architecture: 'amd64',
          bootID: `boot-${i}-${Math.random().toString(36).slice(2, 10)}`,
          containerRuntimeVersion: 'containerd://1.6.0',
          kernelVersion: '5.15.0-generic',
          kubeProxyVersion: 'v1.28.0',
          kubeletVersion: 'v1.28.0',
          machineID: `machine-${i}`,
          operatingSystem: 'linux',
          osImage: 'Ubuntu 22.04.3 LTS',
          systemUUID: `uuid-node-${i}`,
        },
      },
    });
  }

  return nodes;
}

export function generateConfigMaps(namespaces: string[], config: GeneratorConfig): ConfigMap[] {
  const configMaps: ConfigMap[] = [];

  for (let i = 0; i < config.numConfigMaps; i++) {
    const namespace = namespaces[Math.floor(Math.random() * namespaces.length)];
    configMaps.push({
      kind: 'ConfigMap',
      apiVersion: 'v1',
      metadata: generateMetadata(`configmap-${i}`, namespace),
      data: {
        'config.json': JSON.stringify({ key: 'value', number: i }),
        'app.properties': `database.host=localhost\ndatabase.port=5432`,
      },
    });
  }

  return configMaps;
}

export function generateSecrets(namespaces: string[], config: GeneratorConfig): Secret[] {
  const secrets: Secret[] = [];

  for (let i = 0; i < config.numSecrets; i++) {
    const namespace = namespaces[Math.floor(Math.random() * namespaces.length)];
    secrets.push({
      kind: 'Secret',
      apiVersion: 'v1',
      metadata: generateMetadata(`secret-${i}`, namespace),
      type: 'Opaque',
      data: {
        username: Buffer.from(`user-${i}`).toString('base64'),
        password: Buffer.from(`password-${i}`).toString('base64'),
      },
    });
  }

  return secrets;
}

export function generateStatefulSets(namespaces: string[], config: GeneratorConfig): StatefulSet[] {
  const statefulSets: StatefulSet[] = [];

  for (let i = 0; i < config.numStatefulSets; i++) {
    const namespace = namespaces[Math.floor(Math.random() * namespaces.length)];
    const appName = `statefulset-${i}`;
    const labels = { app: appName };
    const replicas = Math.floor(Math.random() * 3) + 1;

    statefulSets.push({
      kind: 'StatefulSet',
      apiVersion: 'apps/v1',
      metadata: generateMetadata(appName, namespace, labels),
      spec: {
        serviceName: appName,
        replicas,
        selector: { matchLabels: labels },
        template: {
          metadata: { labels },
          spec: {
            containers: [{ name: 'main', image: 'postgres:14' }],
          },
        },
      },
      status: {
        replicas,
        readyReplicas: replicas,
        currentReplicas: replicas,
      },
    });
  }

  return statefulSets;
}

export function generateDaemonSets(namespaces: string[], config: GeneratorConfig): DaemonSet[] {
  const daemonSets: DaemonSet[] = [];

  for (let i = 0; i < config.numDaemonSets; i++) {
    const namespace = namespaces[Math.floor(Math.random() * namespaces.length)];
    const appName = `daemonset-${i}`;
    const labels = { app: appName };

    daemonSets.push({
      kind: 'DaemonSet',
      apiVersion: 'apps/v1',
      metadata: generateMetadata(appName, namespace, labels),
      spec: {
        selector: { matchLabels: labels },
        template: {
          metadata: { labels },
          spec: {
            containers: [{ name: 'main', image: 'fluentd:v1.14' }],
          },
        },
      },
      status: {
        currentNumberScheduled: config.numNodes,
        numberMisscheduled: 0,
        numberReady: config.numNodes,
        desiredNumberScheduled: config.numNodes,
      },
    });
  }

  return daemonSets;
}

/** One default StorageCluster matching StorageClusterKind (ocs.openshift.io/v1). */
export function generateDefaultStorageCluster(): CustomResource {
  return {
    kind: 'StorageCluster',
    apiVersion: 'ocs.openshift.io/v1',
    metadata: generateMetadata('ocs-cluster', 'openshift-storage', {
      'cluster.ocs.openshift.io/openshift-storage': '',
    }),
    spec: {
      managedResources: {
        cephCluster: { monCount: 3 },
        cephBlockPools: {
          defaultStorageClass: true,
          defaultVirtualizationStorageClass: true,
        },
        cephObjectStores: { hostNetwork: false },
      },
      nfs: { enable: false },
      encryption: {
        enable: false,
        clusterWide: false,
        storageClass: false,
      },
    },
    status: {
      phase: 'Ready',
      failureDomainValues: [],
      currentMonCount: 3,
    },
  };
}
