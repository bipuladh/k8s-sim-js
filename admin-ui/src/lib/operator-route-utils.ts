import type { CrdDiscoverItem, SchemaRegistryEntry } from '@/api/types';

export function crListPath(group: string, version: string, plural: string, namespace = '*'): string {
  return `/api/kubernetes/apis/${group}/${version}/namespaces/${namespace}/${plural}`;
}

export function crItemPath(
  group: string,
  version: string,
  plural: string,
  name: string,
  namespace: string,
): string {
  return `/api/kubernetes/apis/${group}/${version}/namespaces/${namespace}/${plural}/${name}`;
}

export function redirectSourcePattern(group: string, version: string, plural: string): string {
  return `*/api/kubernetes/apis/${group}/${version}/namespaces/*/${plural}*`;
}

export function routingPathPattern(group: string, version: string, plural: string): string {
  return `/api/kubernetes/apis/${group}/${version}/namespaces/*/${plural}*`;
}

export function describeOperatorRoutes(item: CrdDiscoverItem | SchemaRegistryEntry): {
  listPath: string;
  redirectPattern: string;
  routingPattern: string;
} {
  const group = item.group;
  const version = 'storageVersion' in item ? item.storageVersion : item.version;
  const plural = item.plural;
  return {
    listPath: crListPath(group, version, plural),
    redirectPattern: redirectSourcePattern(group, version, plural),
    routingPattern: routingPathPattern(group, version, plural),
  };
}
