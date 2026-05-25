export type ObjectMetadata = {
  annotations?: {
    [key: string]: string;
  };
  clusterName?: string;
  creationTimestamp?: string;
  deletionGracePeriodSeconds?: number;
  deletionTimestamp?: string;
  finalizers?: string[];
  generateName?: string;
  generation?: number;
  labels?: {
    [key: string]: string;
  };
  managedFields?: any[];
  name?: string;
  namespace?: string;
  ownerReferences?: OwnerReference[];
  resourceVersion?: string;
  uid?: string;
};

export declare type K8sResourceCommon = {
  apiVersion?: string;
  kind?: string;
  metadata?: ObjectMetadata;
};

export type StorageClusterKind = K8sResourceCommon & {
  spec: {
    network?: {
      connections?: {
        encryption: {
          enabled: boolean;
        };
      };
      provider?: string;
      selectors?: {
        public: string;
        private?: string;
      };
      addressRanges?: {
        public: string[];
        cluster: string[];
      };
    };
    nfs?: {
      enable?: boolean;
    };
    managedResources?: {
      cephCluster: {
        monCount: 3 | 5;
      };
      cephBlockPools?: {
        defaultStorageClass?: boolean;
        defaultVirtualizationStorageClass?: boolean;
      };
      cephFilesystems?: {
        additionalDataPools?: DataPool[];
      };
      cephObjectStores?: {
        hostNetwork: boolean;
      };
    };
    storageDeviceSets?: DeviceSet[];
    resourceProfile?: ResourceProfile;
    resources?: StorageClusterResource;
    arbiter?: {
      enable: boolean;
    };
    nodeTopologies?: {
      arbiterLocation: string;
    };
    encryption?: {
      /** @deprecated - enable is deprecated from 4.10 */
      enable: boolean;
      clusterWide: boolean;
      storageClass: boolean;
      kms?: {
        enable: boolean;
      };
    };
    flexibleScaling?: boolean;
    monDataDirHostPath?: string;
    multiCloudGateway?: {
      reconcileStrategy?: string;
      dbStorageClassName?: string;
      externalPgConfig?: {
        pgSecretName?: string;
        allowSelfSignedCerts?: boolean;
        tlsSecretName?: string;
        enableTls?: boolean;
      };
      dbBackup?: {
        schedule: string;
        volumeSnapshot?: {
          maxSnapshots: number;
          volumeSnapshotClass: string;
        };
      };
      dbRecovery?: {
        volumeSnapshotName: string;
      };
    };
    externalStorage?: Record<string, unknown>;
    allowRemoteStorageConsumers?: boolean;
    hostNetwork?: boolean;
  };
  status?: {
    phase: StorageClusterPhase | string;
    failureDomain?: string;
    failureDomainValues: string[];
    currentMonCount?: number;
  };
};

export enum StorageClusterPhase {
  Ready = 'Ready',
  Error = 'Error',
}

export declare type OwnerReference = {
  name: string;
  kind: string;
  uid: string;
  apiVersion: string;
  controller?: boolean;
  blockOwnerDeletion?: boolean;
};
export declare type ObjectReference = {
  kind?: string;
  namespace?: string;
  name?: string;
  uid?: string;
  apiVersion?: string;
  resourceVersion?: string;
  fieldPath?: string;
};

export type DeviceSet = {
  name: string;
  count: number;
  replica: number;
  resources: ResourceConstraints;
  placement?: any;
  portable: boolean;
  dataPVCTemplate: {
    spec: {
      storageClassName: string;
      accessModes: string[];
      volumeMode: string;
      resources: {
        requests: {
          storage: string;
        };
      };
    };
  };
  deviceClass?: string;
};

export type ResourceConstraints = {
  limits?: {
    cpu: string;
    memory: string;
  };
  requests?: {
    cpu: string;
    memory: string;
  };
};

export enum ResourceProfile {
  Lean = 'lean',
  Balanced = 'balanced',
  Performance = 'performance',
}

export type ResourceProfileRequirementsMap = {
  [key in ResourceProfile]: {
    minCpu: number;
    minMem: number;
    osd: {
      cpu: number;
      mem: number;
    };
  };
};

export type StorageClusterResource = {
  mds?: ResourceConstraints;
  rgw?: ResourceConstraints;
};

export type DataPool = {
  compressionMode?: string;
  mirroring?: {
    enabled: boolean;
  };
  name?: string;
  replicated?: {
    size: number;
  };
};
