export const StorageClusterModel: K8sModel = {
  label: 'Storage Cluster',
  labelPlural: 'Storage Clusters',
  apiVersion: 'v1',
  apiGroup: 'ocs.openshift.io',
  plural: 'storageclusters',
  abbr: 'OCS',
  namespaced: true,
  kind: 'StorageCluster',
  crd: true,
  id: 'ocscluster',
};

export declare type K8sModel = {
  abbr: string;
  kind: string;
  label: string;
  labelKey?: string;
  labelPlural: string;
  labelPluralKey?: string;
  plural: string;
  propagationPolicy?: 'Foreground' | 'Background';
  id?: string;
  crd?: boolean;
  apiVersion: string;
  apiGroup?: string;
  namespaced?: boolean;
  selector?: Selector;
  labels?: {
    [key: string]: string;
  };
  annotations?: {
    [key: string]: string;
  };
  verbs?: K8sVerb[];
  shortNames?: string[];
  badge?: BadgeType;
  color?: string;
  legacyPluralURL?: boolean;
};

export declare type Selector = {
  matchLabels?: MatchLabels;
  matchExpressions?: MatchExpression[];
};
declare type K8sVerb =
  | 'create'
  | 'get'
  | 'list'
  | 'update'
  | 'patch'
  | 'delete'
  | 'deletecollection'
  | 'watch'
  | 'impersonate';
declare enum BadgeType {
  DEV = 'Dev Preview',
  TECH = 'Tech Preview',
}
export declare type MatchExpression = {
  key: string;
  operator: Operator | string;
  values?: string[];
};
export declare type MatchLabels = {
  [key: string]: string;
};

export declare enum Operator {
  Exists = 'Exists',
  DoesNotExist = 'DoesNotExist',
  In = 'In',
  NotIn = 'NotIn',
  Equals = 'Equals',
  NotEqual = 'NotEqual',
  GreaterThan = 'GreaterThan',
  LessThan = 'LessThan',
  NotEquals = 'NotEquals',
}
