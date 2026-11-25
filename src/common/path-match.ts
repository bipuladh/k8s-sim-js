export function pathToRegex(pattern: string): RegExp {
  const parts = pattern.split("*").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp("^" + parts.join(".*") + "$");
}

export function matchPath(pattern: string, path: string): boolean {
  const pathOnly = path.split("?")[0];
  return pathToRegex(pattern).test(pathOnly);
}

export function normalizePathPattern(path: string): string {
  return path.split("?")[0];
}

const KNOWN_KINDS: Record<string, string> = {
  // Core v1
  namespaces: 'Namespace',
  pods: 'Pod',
  services: 'Service',
  configmaps: 'ConfigMap',
  secrets: 'Secret',
  serviceaccounts: 'ServiceAccount',
  persistentvolumeclaims: 'PersistentVolumeClaim',
  persistentvolumes: 'PersistentVolume',
  resourcequotas: 'ResourceQuota',
  limitranges: 'LimitRange',
  endpoints: 'Endpoints',
  events: 'Event',
  nodes: 'Node',
  // apps/v1
  deployments: 'Deployment',
  statefulsets: 'StatefulSet',
  daemonsets: 'DaemonSet',
  replicasets: 'ReplicaSet',
  // batch/v1
  jobs: 'Job',
  cronjobs: 'CronJob',
  // networking
  ingresses: 'Ingress',
  networkpolicies: 'NetworkPolicy',
  // storage
  storageclasses: 'StorageClass',
  // rbac
  roles: 'Role',
  rolebindings: 'RoleBinding',
  clusterroles: 'ClusterRole',
  clusterrolebindings: 'ClusterRoleBinding',
  // OLM
  clusterserviceversions: 'ClusterServiceVersion',
  subscriptions: 'Subscription',
  operatorgroups: 'OperatorGroup',
  // apiextensions
  customresourcedefinitions: 'CustomResourceDefinition',
  // OpenShift
  provisionings: 'Provisioning',
  projects: 'Project',
  projectrequests: 'ProjectRequest',
  routes: 'Route',
  builds: 'Build',
  buildconfigs: 'BuildConfig',
  imagestreams: 'ImageStream',
  clusterversions: 'ClusterVersion',
  infrastructures: 'Infrastructure',
};

export function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (source[key] === null) {
      delete result[key];
    } else if (
      typeof source[key] === 'object' && !Array.isArray(source[key]) &&
      typeof result[key] === 'object' && !Array.isArray(result[key]) &&
      result[key] !== null
    ) {
      result[key] = deepMerge(result[key] as Record<string, unknown>, source[key] as Record<string, unknown>);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

export function registerPluralKind(plural: string, kind: string): void {
  KNOWN_KINDS[plural] = kind;
}

export function pluralToKind(plural: string): string {
  if (KNOWN_KINDS[plural]) return KNOWN_KINDS[plural];
  if (plural.endsWith("ies")) return plural.charAt(0).toUpperCase() + plural.slice(1, -3) + "y";
  if (plural.endsWith("ses")) return plural.charAt(0).toUpperCase() + plural.slice(1, -2);
  if (plural.endsWith("s")) return plural.charAt(0).toUpperCase() + plural.slice(1, -1);
  return plural.charAt(0).toUpperCase() + plural.slice(1);
}
