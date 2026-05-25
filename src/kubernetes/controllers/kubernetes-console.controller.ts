import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  NotFoundException,
} from '@nestjs/common';
import { DataService } from '../services/data.service';

/**
 * Serves /api/kubernetes/* so that OpenShift Console can call the same K8s API
 * under the path it expects (api/kubernetes/...).
 */
@Controller('kubernetes')
export class KubernetesConsoleController {
  constructor(private readonly dataService: DataService) {}

  // --- Core API v1 ---
  @Get('api/v1/namespaces')
  listNamespaces() {
    const items = this.dataService.getAllNamespaces();
    return {
      kind: 'NamespaceList',
      apiVersion: 'v1',
      metadata: { resourceVersion: '1000' },
      items,
    };
  }

  @Get('api/v1/namespaces/:namespace/configmaps')
  listConfigMaps(@Param('namespace') namespace: string) {
    const items = this.dataService.getAllConfigMaps(namespace);
    return {
      kind: 'ConfigMapList',
      apiVersion: 'v1',
      metadata: { resourceVersion: '1000' },
      items,
    };
  }

  @Get('api/v1/namespaces/:namespace/configmaps/:name')
  getConfigMap(
    @Param('namespace') namespace: string,
    @Param('name') name: string,
  ) {
    if (namespace === 'openshift-console-user-settings' && name === 'user-settings-kubeadmin') {
      return {
        apiVersion: 'v1',
        kind: 'ConfigMap',
        metadata: {
          name: 'user-settings-kubeadmin',
          namespace: 'openshift-console-user-settings',
          uid: 'mock-user-settings',
          resourceVersion: '1',
          creationTimestamp: new Date().toISOString(),
        },
        data: {},
      };
    }
    const cm = this.dataService.getConfigMapByName(namespace, name);
    if (!cm) throw new NotFoundException(`ConfigMap ${name} not found`);
    return cm;
  }

  @Get('api/v1/namespaces/:namespace/secrets/:name')
  getSecret(
    @Param('namespace') namespace: string,
    @Param('name') name: string,
  ) {
    if (namespace === 'openshift-config' && name === 'pull-secret') {
      return {
        apiVersion: 'v1',
        kind: 'Secret',
        metadata: {
          name: 'pull-secret',
          namespace: 'openshift-config',
          uid: 'mock-pull-secret',
          resourceVersion: '1',
          creationTimestamp: new Date().toISOString(),
        },
        type: 'kubernetes.io/dockerconfigjson',
        data: { '.dockerconfigjson': Buffer.from(JSON.stringify({ auths: {} })).toString('base64') },
      };
    }
    const secret = this.dataService.getSecretByName(namespace, name);
    if (!secret) throw new NotFoundException(`Secret ${name} not found`);
    return secret;
  }

  @Get('api/v1/namespaces/:namespace/pods')
  listPods(@Param('namespace') namespace: string) {
    const items = this.dataService.getAllPods(namespace);
    return {
      kind: 'PodList',
      apiVersion: 'v1',
      metadata: { resourceVersion: '1000' },
      items,
    };
  }

  @Get('api/v1/namespaces/:namespace/pods/:name')
  getPod(
    @Param('namespace') namespace: string,
    @Param('name') name: string,
  ) {
    const pod = this.dataService.getPodByName(namespace, name);
    if (!pod) throw new NotFoundException(`Pod ${name} not found`);
    return pod;
  }

  @Get('api/v1/nodes')
  listNodes() {
    const items = this.dataService.getAllNodes();
    return {
      kind: 'NodeList',
      apiVersion: 'v1',
      metadata: { resourceVersion: '1000' },
      items,
    };
  }

  @Get('api/v1/nodes/:name')
  getNode(@Param('name') name: string) {
    const node = this.dataService.getNodeByName(name);
    if (!node) throw new NotFoundException(`Node ${name} not found`);
    return node;
  }

  @Get('api/v1/pods')
  listAllPods(@Query('limit') limit?: string) {
    const items = this.dataService.getAllPods();
    return {
      kind: 'PodList',
      apiVersion: 'v1',
      metadata: { resourceVersion: '1000' },
      items,
    };
  }

  @Get('api/v1/events')
  listEvents(@Query('limit') limit?: string, @Query('continue') continueToken?: string) {
    return {
      kind: 'EventList',
      apiVersion: 'v1',
      metadata: { resourceVersion: '1000' },
      items: [],
    };
  }

  @Get('api/v1/persistentvolumeclaims')
  listPVCs(@Query('limit') limit?: string) {
    return {
      kind: 'PersistentVolumeClaimList',
      apiVersion: 'v1',
      metadata: { resourceVersion: '1000' },
      items: [],
    };
  }

  // --- CRD ---
  @Get('apis/apiextensions.k8s.io/v1/customresourcedefinitions')
  listCRDs(@Query('limit') limit?: string) {
    const items = this.dataService.getAllCRDs();
    return {
      kind: 'CustomResourceDefinitionList',
      apiVersion: 'apiextensions.k8s.io/v1',
      metadata: { resourceVersion: '1000' },
      items,
    };
  }

  // --- OpenAPI ---
  @Get('openapi/v2')
  getOpenApiV2() {
    return {
      swagger: '2.0',
      info: { title: 'Kubernetes', version: 'v1.31.0' },
      paths: {},
      definitions: {},
    };
  }

  // --- Authorization ---
  @Post('apis/authorization.k8s.io/v1/selfsubjectaccessreviews')
  createSelfSubjectAccessReview(@Body() body: any) {
    return {
      apiVersion: 'authorization.k8s.io/v1',
      kind: 'SelfSubjectAccessReview',
      spec: body.spec,
      status: {
        allowed: true,
        denied: false,
        evaluationError: '',
        reason: '',
      },
    };
  }

  // --- OpenShift User / Groups ---
  @Get('apis/user.openshift.io/v1/users/~')
  getCurrentUser() {
    return {
      apiVersion: 'user.openshift.io/v1',
      kind: 'User',
      metadata: {
        name: 'kubeadmin',
        uid: 'mock-user-uid',
        resourceVersion: '1',
        creationTimestamp: new Date().toISOString(),
      },
      identities: [],
      groups: ['system:authenticated', 'system:cluster-admins'],
    };
  }

  @Get('apis/user.openshift.io/v1/groups')
  listGroups(@Query('limit') limit?: string) {
    return {
      apiVersion: 'user.openshift.io/v1',
      kind: 'GroupList',
      metadata: { resourceVersion: '1000' },
      items: [
        {
          metadata: {
            name: 'system:authenticated',
            uid: 'mock-group-1',
            resourceVersion: '1',
            creationTimestamp: new Date().toISOString(),
          },
          users: ['kubeadmin'],
        },
      ],
    };
  }

  // --- Console resources ---
  @Get('apis/console.openshift.io/v1/consolenotifications')
  listConsoleNotifications(@Query('limit') limit?: string) {
    return {
      apiVersion: 'console.openshift.io/v1',
      kind: 'ConsoleNotificationList',
      metadata: { resourceVersion: '1000' },
      items: [],
    };
  }

  @Get('apis/console.openshift.io/v1/consolelinks')
  listConsoleLinks(@Query('limit') limit?: string) {
    return {
      apiVersion: 'console.openshift.io/v1',
      kind: 'ConsoleLinkList',
      metadata: { resourceVersion: '1000' },
      items: [],
    };
  }

  @Get('apis/console.openshift.io/v1/consoleplugins/:name')
  getConsolePlugin(@Param('name') name: string) {
    return {
      apiVersion: 'console.openshift.io/v1',
      kind: 'ConsolePlugin',
      metadata: {
        name,
        uid: `mock-plugin-${name}`,
        resourceVersion: '1',
        creationTimestamp: new Date().toISOString(),
      },
      spec: {
        displayName: name,
        backend: { type: 'Service', service: { name: `${name}-service`, port: 9443 } },
      },
    };
  }

  @Get('apis/console.openshift.io/v1/consolequickstarts')
  listConsoleQuickStarts(@Query('limit') limit?: string) {
    return {
      apiVersion: 'console.openshift.io/v1',
      kind: 'ConsoleQuickStartList',
      metadata: { resourceVersion: '1000' },
      items: [],
    };
  }

  @Get('apis/config.openshift.io/v1/clusterversions/version')
  getClusterVersion() {
    return {
      apiVersion: 'config.openshift.io/v1',
      kind: 'ClusterVersion',
      metadata: {
        name: 'version',
        uid: 'mock-cv-uid',
        resourceVersion: '1',
        creationTimestamp: new Date().toISOString(),
      },
      spec: {
        channel: 'stable',
        clusterID: 'mock-cluster-id',
        upstream: 'https://api.openshift.com/api/upgrades_info/v1/graph',
        desiredUpdate: null,
      },
      status: {
        availableUpdates: [],
        conditions: [],
        desired: { image: '', version: '1.31.0' },
        history: [],
        observedGeneration: 0,
        versionHash: '',
      },
    };
  }

  @Get('apis/config.openshift.io/v1/infrastructures/cluster')
  getInfrastructure() {
    return {
      apiVersion: 'config.openshift.io/v1',
      kind: 'Infrastructure',
      metadata: {
        name: 'cluster',
        uid: 'mock-infra-uid',
        resourceVersion: '1',
        creationTimestamp: new Date().toISOString(),
      },
      spec: { cloudConfig: { name: '' }, platformSpec: {}, platformStatus: {} },
      status: {
        apiServerInternalURI: 'https://api.internal.example.com:6443',
        apiServerURL: 'https://api.example.com:6443',
        controlPlaneTopology: 'HighlyAvailable',
        infrastructureName: 'mock-cluster',
        infrastructureTopology: 'HighlyAvailable',
        platform: 'BareMetal',
        platformStatus: { type: 'BareMetal' },
      },
    };
  }

  @Get('apis/machineconfiguration.openshift.io/v1/machineconfigpools')
  listMachineConfigPools(@Query('limit') limit?: string) {
    return {
      apiVersion: 'machineconfiguration.openshift.io/v1',
      kind: 'MachineConfigPoolList',
      metadata: { resourceVersion: '1000' },
      items: [
        {
          metadata: {
            name: 'master',
            uid: 'mock-mcp-master',
            resourceVersion: '1',
            creationTimestamp: new Date().toISOString(),
          },
          spec: { machineConfigSelector: {}, nodeSelector: {}, configuration: { name: '', source: [] } },
          status: { configuration: { name: '', source: [] }, conditions: [], observedGeneration: 0 },
        },
        {
          metadata: {
            name: 'worker',
            uid: 'mock-mcp-worker',
            resourceVersion: '1',
            creationTimestamp: new Date().toISOString(),
          },
          spec: { machineConfigSelector: {}, nodeSelector: {}, configuration: { name: '', source: [] } },
          status: { configuration: { name: '', source: [] }, conditions: [], observedGeneration: 0 },
        },
      ],
    };
  }

  @Get('apis/storage.k8s.io/v1/storageclasses')
  listStorageClasses(@Query('limit') limit?: string) {
    return {
      apiVersion: 'storage.k8s.io/v1',
      kind: 'StorageClassList',
      metadata: { resourceVersion: '1000' },
      items: [
        {
          metadata: {
            name: 'standard',
            uid: 'mock-sc-uid',
            resourceVersion: '1',
            creationTimestamp: new Date().toISOString(),
          },
          provisioner: 'kubernetes.io/no-provisioner',
          parameters: {},
          reclaimPolicy: 'Delete',
          volumeBindingMode: 'Immediate',
          allowVolumeExpansion: false,
        },
      ],
    };
  }

  @Get('healthz')
  healthz() {
    return 'ok';
  }
}
