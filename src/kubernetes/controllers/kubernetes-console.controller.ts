import { Controller, Get, Post, Param, Body, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { ApiDiscoveryService } from '../services/api-discovery.service';

@Controller('kubernetes')
export class KubernetesConsoleController {
  constructor(
    private readonly dataService: DataService,
    private readonly discovery: ApiDiscoveryService,
  ) {}

  // --- API Discovery ---

  @Get('api')
  getApiVersions() {
    return this.discovery.getApiVersions();
  }

  @Get('api/v1')
  getCoreResources() {
    return this.discovery.getCoreResources();
  }

  @Get('apis')
  getApiGroups() {
    return this.discovery.getApiGroups();
  }

  @Get('apis/:group/:version')
  getGroupResources(@Param('group') group: string, @Param('version') version: string) {
    const result = this.discovery.getGroupResources(group, version);
    if (!result) throw new NotFoundException(`Unknown API group ${group}/${version}`);
    return result;
  }

  // --- Auth ---

  @Post('apis/authentication.k8s.io/v1/selfsubjectreviews')
  createSelfSubjectReview() {
    return {
      apiVersion: 'authentication.k8s.io/v1',
      kind: 'SelfSubjectReview',
      status: {
        userInfo: {
          username: 'kube:admin',
          uid: 'mock-uid-001',
          groups: ['system:cluster-admins', 'system:authenticated'],
          extra: {},
        },
      },
    };
  }

  @Post('apis/authentication.k8s.io/v1/tokenreviews')
  createTokenReview(@Body() body: { spec?: { token?: string } }) {
    return {
      apiVersion: 'authentication.k8s.io/v1',
      kind: 'TokenReview',
      spec: body.spec,
      status: {
        authenticated: true,
        user: {
          username: 'kube:admin',
          uid: 'mock-uid-001',
          groups: ['system:cluster-admins', 'system:authenticated'],
        },
      },
    };
  }

  @Post('apis/authorization.k8s.io/v1/selfsubjectaccessreviews')
  createSelfSubjectAccessReview(@Body() body: { spec?: unknown }) {
    return {
      apiVersion: 'authorization.k8s.io/v1',
      kind: 'SelfSubjectAccessReview',
      spec: body.spec,
      status: { allowed: true, denied: false, reason: '' },
    };
  }

  @Post('apis/authorization.k8s.io/v1/selfsubjectrulesreviews')
  createSelfSubjectRulesReview(@Body() body: { spec?: unknown }) {
    return {
      apiVersion: 'authorization.k8s.io/v1',
      kind: 'SelfSubjectRulesReview',
      spec: body.spec,
      status: {
        resourceRules: [
          { verbs: ['*'], apiGroups: ['*'], resources: ['*'] },
        ],
        nonResourceRules: [{ verbs: ['*'], nonResourceURLs: ['*'] }],
        incomplete: false,
      },
    };
  }

  // --- User ---

  @Get('apis/user.openshift.io/v1/users/~')
  getCurrentUser() {
    return {
      apiVersion: 'user.openshift.io/v1',
      kind: 'User',
      metadata: {
        name: 'kube:admin',
        uid: 'mock-uid-001',
        resourceVersion: '1',
      },
      fullName: 'Mock Admin',
      identities: ['kube:admin'],
      groups: ['system:cluster-admins', 'system:authenticated'],
    };
  }

  // --- Config resources ---

  @Get('apis/config.openshift.io/v1/clusterversions/version')
  getClusterVersion() {
    return {
      apiVersion: 'config.openshift.io/v1',
      kind: 'ClusterVersion',
      metadata: {
        name: 'version',
        uid: 'cv-mock-001',
        resourceVersion: '1',
      },
      spec: {
        clusterID: 'mock-00000000-0000-0000-0000-000000000000',
        channel: 'stable-4.17',
      },
      status: {
        desired: { version: '4.17.0', image: 'quay.io/openshift-release-dev/ocp-release:4.17.0' },
        history: [
          {
            state: 'Completed',
            version: '4.17.0',
            image: 'quay.io/openshift-release-dev/ocp-release:4.17.0',
            startedTime: '2024-01-01T00:00:00Z',
            completionTime: '2024-01-01T01:00:00Z',
          },
        ],
        conditions: [
          { type: 'Available', status: 'True', lastTransitionTime: '2024-01-01T01:00:00Z' },
          { type: 'Progressing', status: 'False', lastTransitionTime: '2024-01-01T01:00:00Z' },
          { type: 'Degraded', status: 'False', lastTransitionTime: '2024-01-01T01:00:00Z' },
        ],
        availableUpdates: [],
      },
    };
  }

  @Get('apis/config.openshift.io/v1/infrastructures/cluster')
  getInfrastructure() {
    return {
      apiVersion: 'config.openshift.io/v1',
      kind: 'Infrastructure',
      metadata: { name: 'cluster', uid: 'infra-mock-001', resourceVersion: '1' },
      spec: {},
      status: {
        platform: 'None',
        platformStatus: { type: 'None' },
        controlPlaneTopology: 'HighlyAvailable',
        infrastructureTopology: 'HighlyAvailable',
        apiServerURL: 'https://localhost:8444',
      },
    };
  }

  @Get('apis/operator.openshift.io/v1/consoles/cluster')
  getConsoleOperatorConfig() {
    return {
      apiVersion: 'operator.openshift.io/v1',
      kind: 'Console',
      metadata: { name: 'cluster', uid: 'console-op-mock-001', resourceVersion: '1' },
      spec: {
        managementState: 'Managed',
        logLevel: 'Normal',
      },
      status: {
        conditions: [
          { type: 'Available', status: 'True', lastTransitionTime: '2024-01-01T00:00:00Z' },
        ],
      },
    };
  }

  // --- Core resources (api/ prefix — no conflict with redirected controller) ---

  @Get('api/v1/namespaces')
  listNamespaces() {
    return {
      kind: 'NamespaceList',
      apiVersion: 'v1',
      metadata: { resourceVersion: '1' },
      items: this.dataService.getAllNamespaces(),
    };
  }

  @Get('openapi/v2')
  getOpenApiV2() {
    return {
      swagger: '2.0',
      info: { title: 'Kubernetes', version: 'v1.31.0' },
      paths: {},
      definitions: {},
    };
  }
}
