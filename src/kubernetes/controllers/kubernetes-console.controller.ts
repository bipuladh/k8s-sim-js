import { Controller, Get, Post, Body } from '@nestjs/common';
import { DataService } from '../services/data.service';

/**
 * Minimal console boot stubs under /api/kubernetes/...
 */
@Controller('kubernetes')
export class KubernetesConsoleController {
  constructor(private readonly dataService: DataService) {}

  @Get('api/v1/namespaces')
  listNamespaces() {
    return {
      kind: 'NamespaceList',
      apiVersion: 'v1',
      metadata: { resourceVersion: '1' },
      items: this.dataService.getAllNamespaces(),
    };
  }

  @Get('apis/apiextensions.k8s.io/v1/customresourcedefinitions')
  listCrds() {
    return {
      kind: 'CustomResourceDefinitionList',
      apiVersion: 'apiextensions.k8s.io/v1',
      metadata: { resourceVersion: '1' },
      items: this.dataService.getAllCRDs(),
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

  @Post('apis/authorization.k8s.io/v1/selfsubjectaccessreviews')
  createSelfSubjectAccessReview(@Body() body: { spec?: unknown }) {
    return {
      apiVersion: 'authorization.k8s.io/v1',
      kind: 'SelfSubjectAccessReview',
      spec: body.spec,
      status: { allowed: true, denied: false, reason: '' },
    };
  }

  @Get('apis/user.openshift.io/v1/users/~')
  getCurrentUser() {
    return {
      apiVersion: 'user.openshift.io/v1',
      kind: 'User',
      metadata: { name: 'kube:admin' },
      identities: ['kube:admin'],
      groups: ['kubeadmin', 'system:authenticated'],
    };
  }
}
