/**
 * Core Kubernetes types from kubernetes-models (generated from official K8s OpenAPI).
 * Custom resources (e.g. StorageCluster) stay in ./types/StorageClusterKind.ts.
 */

import type {
  IPod,
  IService,
  INode,
  INamespace,
  IConfigMap,
  ISecret,
} from 'kubernetes-models/v1';
import type {
  IDeployment,
  IStatefulSet,
  IDaemonSet,
} from 'kubernetes-models/apps/v1';
import type { ICustomResourceDefinition } from 'kubernetes-models/apiextensions.k8s.io/v1';

// Re-export core resource types (interface types for plain object compatibility)
export type Pod = IPod;
export type Service = IService;
export type Node = INode;
export type Namespace = INamespace;
export type ConfigMap = IConfigMap;
export type Secret = ISecret;
export type Deployment = IDeployment;
export type StatefulSet = IStatefulSet;
export type DaemonSet = IDaemonSet;
export type CustomResourceDefinition = ICustomResourceDefinition;

/** Generic list response shape used by all list endpoints */
export interface KubeList<T> {
  kind: string;
  apiVersion: string;
  metadata?: {
    resourceVersion?: string;
    continue?: string;
  };
  items: T[];
}

/**
 * Generic custom resource (any CRD instance).
 * For typed CRDs (e.g. StorageCluster) use types from ./types/StorageClusterKind.
 */
export interface CustomResource {
  kind: string;
  apiVersion: string;
  metadata?: KubeMetadata;
  spec?: Record<string, unknown>;
  status?: Record<string, unknown>;
}

/**
 * Metadata shape used by the data generator (plain objects).
 * Compatible with IObjectMeta from @kubernetes-models/apimachinery.
 */
export interface KubeMetadata {
  name: string;
  namespace?: string;
  uid: string;
  resourceVersion: string;
  creationTimestamp: string;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
  ownerReferences?: Array<{
    apiVersion: string;
    kind: string;
    name: string;
    uid: string;
    controller?: boolean;
    blockOwnerDeletion?: boolean;
  }>;
}

/** @deprecated Use resource-specific types; kept for compatibility */
export interface KubeObjectMeta {
  kind: string;
  apiVersion: string;
  metadata: KubeMetadata;
}
