import { Injectable } from '@nestjs/common';

const CRUD = ['create', 'delete', 'get', 'list', 'patch', 'update', 'watch'];
const READ = ['get', 'list', 'watch'];
const WRITE_ONLY = ['create'];

export interface ApiResource {
  name: string;
  singularName: string;
  namespaced: boolean;
  kind: string;
  verbs: string[];
  shortNames?: string[];
}

interface GroupVersionResources {
  group: string;
  version: string;
  resources: ApiResource[];
}

function r(
  name: string,
  kind: string,
  namespaced: boolean,
  verbs = CRUD,
  shortNames?: string[],
): ApiResource {
  return { name, singularName: '', namespaced, kind, verbs, ...(shortNames && { shortNames }) };
}

const CORE_RESOURCES: ApiResource[] = [
  r('namespaces', 'Namespace', false, CRUD, ['ns']),
  r('pods', 'Pod', true, CRUD, ['po']),
  r('services', 'Service', true, CRUD, ['svc']),
  r('nodes', 'Node', false, CRUD, ['no']),
  r('configmaps', 'ConfigMap', true, CRUD, ['cm']),
  r('secrets', 'Secret', true, CRUD),
  r('persistentvolumes', 'PersistentVolume', false, CRUD, ['pv']),
  r('persistentvolumeclaims', 'PersistentVolumeClaim', true, CRUD, ['pvc']),
  r('events', 'Event', true, CRUD, ['ev']),
  r('resourcequotas', 'ResourceQuota', true, CRUD, ['quota']),
  r('limitranges', 'LimitRange', true, CRUD, ['limits']),
  r('replicationcontrollers', 'ReplicationController', true, CRUD, ['rc']),
  r('serviceaccounts', 'ServiceAccount', true, CRUD, ['sa']),
  r('endpoints', 'Endpoints', true, CRUD, ['ep']),
];

const GROUP_RESOURCES: GroupVersionResources[] = [
  {
    group: 'apps',
    version: 'v1',
    resources: [
      r('deployments', 'Deployment', true, CRUD, ['deploy']),
      r('replicasets', 'ReplicaSet', true, CRUD, ['rs']),
      r('daemonsets', 'DaemonSet', true, CRUD, ['ds']),
      r('statefulsets', 'StatefulSet', true, CRUD, ['sts']),
    ],
  },
  {
    group: 'batch',
    version: 'v1',
    resources: [
      r('jobs', 'Job', true, CRUD),
      r('cronjobs', 'CronJob', true, CRUD, ['cj']),
    ],
  },
  {
    group: 'autoscaling',
    version: 'v2',
    resources: [r('horizontalpodautoscalers', 'HorizontalPodAutoscaler', true, CRUD, ['hpa'])],
  },
  {
    group: 'networking.k8s.io',
    version: 'v1',
    resources: [
      r('networkpolicies', 'NetworkPolicy', true, CRUD, ['netpol']),
      r('ingresses', 'Ingress', true, CRUD, ['ing']),
    ],
  },
  {
    group: 'rbac.authorization.k8s.io',
    version: 'v1',
    resources: [
      r('clusterroles', 'ClusterRole', false, CRUD),
      r('clusterrolebindings', 'ClusterRoleBinding', false, CRUD),
      r('roles', 'Role', true, CRUD),
      r('rolebindings', 'RoleBinding', true, CRUD),
    ],
  },
  {
    group: 'storage.k8s.io',
    version: 'v1',
    resources: [
      r('storageclasses', 'StorageClass', false, CRUD, ['sc']),
      r('csinodes', 'CSINode', false, READ),
      r('csidrivers', 'CSIDriver', false, CRUD),
      r('volumeattributesclasses', 'VolumeAttributesClass', false, CRUD),
    ],
  },
  {
    group: 'apiextensions.k8s.io',
    version: 'v1',
    resources: [r('customresourcedefinitions', 'CustomResourceDefinition', false, CRUD, ['crd', 'crds'])],
  },
  {
    group: 'authorization.k8s.io',
    version: 'v1',
    resources: [
      r('selfsubjectaccessreviews', 'SelfSubjectAccessReview', false, WRITE_ONLY),
      r('selfsubjectrulesreviews', 'SelfSubjectRulesReview', false, WRITE_ONLY),
      r('subjectaccessreviews', 'SubjectAccessReview', false, WRITE_ONLY),
    ],
  },
  {
    group: 'authentication.k8s.io',
    version: 'v1',
    resources: [
      r('selfsubjectreviews', 'SelfSubjectReview', false, WRITE_ONLY),
      r('tokenreviews', 'TokenReview', false, WRITE_ONLY),
    ],
  },
  {
    group: 'policy',
    version: 'v1',
    resources: [r('poddisruptionbudgets', 'PodDisruptionBudget', true, CRUD, ['pdb'])],
  },
  {
    group: 'discovery.k8s.io',
    version: 'v1',
    resources: [r('endpointslices', 'EndpointSlice', true, CRUD)],
  },
  {
    group: 'certificates.k8s.io',
    version: 'v1',
    resources: [r('certificatesigningrequests', 'CertificateSigningRequest', false, CRUD, ['csr'])],
  },
  {
    group: 'snapshot.storage.k8s.io',
    version: 'v1',
    resources: [
      r('volumesnapshots', 'VolumeSnapshot', true, CRUD, ['vs']),
      r('volumesnapshotclasses', 'VolumeSnapshotClass', false, CRUD, ['vsclass']),
      r('volumesnapshotcontents', 'VolumeSnapshotContent', false, CRUD, ['vsc']),
    ],
  },
  {
    group: 'admissionregistration.k8s.io',
    version: 'v1',
    resources: [
      r('mutatingwebhookconfigurations', 'MutatingWebhookConfiguration', false, CRUD),
      r('validatingwebhookconfigurations', 'ValidatingWebhookConfiguration', false, CRUD),
    ],
  },
  // --- OpenShift groups ---
  {
    group: 'config.openshift.io',
    version: 'v1',
    resources: [
      r('clusterversions', 'ClusterVersion', false, CRUD),
      r('clusteroperators', 'ClusterOperator', false, READ, ['co']),
      r('oauths', 'OAuth', false, CRUD),
      r('infrastructures', 'Infrastructure', false, CRUD),
      r('authentications', 'Authentication', false, CRUD),
      r('operatorhubs', 'OperatorHub', false, CRUD),
      r('ingresses', 'Ingress', false, CRUD),
      r('networks', 'Network', false, CRUD),
      r('schedulers', 'Scheduler', false, CRUD),
      r('proxies', 'Proxy', false, CRUD),
      r('dnses', 'DNS', false, CRUD),
      r('apiservers', 'APIServer', false, CRUD),
      r('featuregates', 'FeatureGate', false, CRUD),
    ],
  },
  {
    group: 'console.openshift.io',
    version: 'v1',
    resources: [
      r('consolelinks', 'ConsoleLink', false, CRUD),
      r('consoleclidownloads', 'ConsoleCLIDownload', false, CRUD),
      r('consolenotifications', 'ConsoleNotification', false, CRUD),
      r('consoleexternalloglinks', 'ConsoleExternalLogLink', false, CRUD),
      r('consoleyamlsamples', 'ConsoleYAMLSample', false, CRUD),
      r('consoleplugins', 'ConsolePlugin', false, CRUD),
      r('consolequickstarts', 'ConsoleQuickStart', false, CRUD),
    ],
  },
  {
    group: 'operator.openshift.io',
    version: 'v1',
    resources: [
      r('consoles', 'Console', false, CRUD),
      r('cloudcredentials', 'CloudCredential', false, CRUD),
    ],
  },
  {
    group: 'project.openshift.io',
    version: 'v1',
    resources: [
      r('projects', 'Project', false, CRUD),
      r('projectrequests', 'ProjectRequest', false, ['create', 'list']),
    ],
  },
  {
    group: 'user.openshift.io',
    version: 'v1',
    resources: [
      r('users', 'User', false, CRUD),
      r('groups', 'Group', false, CRUD),
      r('identities', 'Identity', false, CRUD),
    ],
  },
  {
    group: 'route.openshift.io',
    version: 'v1',
    resources: [r('routes', 'Route', true, CRUD)],
  },
  {
    group: 'image.openshift.io',
    version: 'v1',
    resources: [
      r('imagestreams', 'ImageStream', true, CRUD, ['is']),
      r('imagestreamtags', 'ImageStreamTag', true, CRUD, ['istag']),
      r('imagestreamimports', 'ImageStreamImport', true, WRITE_ONLY),
    ],
  },
  {
    group: 'build.openshift.io',
    version: 'v1',
    resources: [
      r('builds', 'Build', true, CRUD),
      r('buildconfigs', 'BuildConfig', true, CRUD, ['bc']),
    ],
  },
  {
    group: 'apps.openshift.io',
    version: 'v1',
    resources: [r('deploymentconfigs', 'DeploymentConfig', true, CRUD, ['dc'])],
  },
  {
    group: 'operators.coreos.com',
    version: 'v1alpha1',
    resources: [
      r('catalogsources', 'CatalogSource', true, CRUD, ['catsrc']),
      r('clusterserviceversions', 'ClusterServiceVersion', true, CRUD, ['csv']),
      r('installplans', 'InstallPlan', true, CRUD, ['ip']),
      r('subscriptions', 'Subscription', true, CRUD, ['sub', 'subs']),
    ],
  },
  {
    group: 'operators.coreos.com',
    version: 'v1',
    resources: [
      r('operatorgroups', 'OperatorGroup', true, CRUD, ['og']),
      r('operators', 'Operator', false, READ),
    ],
  },
  {
    group: 'packages.operators.coreos.com',
    version: 'v1',
    resources: [r('packagemanifests', 'PackageManifest', true, READ)],
  },
  {
    group: 'machine.openshift.io',
    version: 'v1beta1',
    resources: [
      r('machines', 'Machine', true, CRUD),
      r('machinesets', 'MachineSet', true, CRUD),
      r('machinehealthchecks', 'MachineHealthCheck', true, CRUD, ['mhc']),
    ],
  },
  {
    group: 'machineconfiguration.openshift.io',
    version: 'v1',
    resources: [
      r('machineconfigpools', 'MachineConfigPool', false, CRUD, ['mcp']),
      r('machineconfigs', 'MachineConfig', false, CRUD, ['mc']),
    ],
  },
  {
    group: 'monitoring.coreos.com',
    version: 'v1',
    resources: [
      r('prometheuses', 'Prometheus', true, CRUD),
      r('servicemonitors', 'ServiceMonitor', true, CRUD),
      r('alertmanagers', 'Alertmanager', true, CRUD),
      r('prometheusrules', 'PrometheusRule', true, CRUD),
    ],
  },
  {
    group: 'template.openshift.io',
    version: 'v1',
    resources: [
      r('templates', 'Template', true, CRUD),
      r('templateinstances', 'TemplateInstance', true, CRUD),
    ],
  },
  {
    group: 'quota.openshift.io',
    version: 'v1',
    resources: [
      r('clusterresourcequotas', 'ClusterResourceQuota', false, CRUD, ['clusterquota']),
      r('appliedclusterresourcequotas', 'AppliedClusterResourceQuota', true, READ),
    ],
  },
  {
    group: 'autoscaling.openshift.io',
    version: 'v1',
    resources: [
      r('clusterautoscalers', 'ClusterAutoscaler', false, CRUD, ['ca']),
      r('machineautoscalers', 'MachineAutoscaler', true, CRUD, ['ma']),
    ],
  },
  {
    group: 'authorization.openshift.io',
    version: 'v1',
    resources: [
      r('resourceaccessreviews', 'ResourceAccessReview', false, WRITE_ONLY),
      r('localresourceaccessreviews', 'LocalResourceAccessReview', true, WRITE_ONLY),
    ],
  },
  {
    group: 'olm.operatorframework.io',
    version: 'v1',
    resources: [r('clusterextensions', 'ClusterExtension', false, CRUD)],
  },
  // --- ODF / OCS / Ceph / NooBaa groups ---
  {
    group: 'ocs.openshift.io',
    version: 'v1',
    resources: [
      r('storageclusters', 'StorageCluster', true, CRUD),
      r('storageautoscalers', 'StorageAutoScaler', true, CRUD),
    ],
  },
  {
    group: 'ocs.openshift.io',
    version: 'v1alpha1',
    resources: [
      r('storageconsumers', 'StorageConsumer', true, CRUD),
      r('storageclients', 'StorageClient', false, CRUD),
    ],
  },
  {
    group: 'odf.openshift.io',
    version: 'v1alpha1',
    resources: [r('storagesystems', 'StorageSystem', true, CRUD)],
  },
  {
    group: 'ceph.rook.io',
    version: 'v1',
    resources: [
      r('cephclusters', 'CephCluster', true, CRUD),
      r('cephblockpools', 'CephBlockPool', true, CRUD),
      r('cephfilesystems', 'CephFilesystem', true, CRUD),
      r('cephobjectstores', 'CephObjectStore', true, CRUD),
      r('cephblockpoolradosnamespaces', 'CephBlockPoolRadosNamespace', true, CRUD),
    ],
  },
  {
    group: 'noobaa.io',
    version: 'v1alpha1',
    resources: [
      r('noobaas', 'NooBaa', true, CRUD),
      r('backingstores', 'BackingStore', true, CRUD),
      r('namespacestores', 'NamespaceStore', true, CRUD),
      r('bucketclasses', 'BucketClass', true, CRUD),
    ],
  },
  {
    group: 'objectbucket.io',
    version: 'v1alpha1',
    resources: [
      r('objectbucketclaims', 'ObjectBucketClaim', true, CRUD),
      r('objectbuckets', 'ObjectBucket', false, CRUD),
    ],
  },
  {
    group: 'local.storage.openshift.io',
    version: 'v1alpha1',
    resources: [
      r('localvolumesets', 'LocalVolumeSet', true, CRUD),
      r('localvolumediscoveries', 'LocalVolumeDiscovery', true, CRUD),
      r('localvolumediscoveryresults', 'LocalVolumeDiscoveryResult', true, READ),
    ],
  },
  // --- DR / MCO groups ---
  {
    group: 'ramendr.openshift.io',
    version: 'v1alpha1',
    resources: [
      r('drpolicies', 'DRPolicy', false, CRUD),
      r('drclusters', 'DRCluster', false, CRUD),
      r('drplacementcontrols', 'DRPlacementControl', true, CRUD),
      r('drclusterconfigs', 'DRClusterConfig', false, CRUD),
      r('volumereplicationgroups', 'VolumeReplicationGroup', true, CRUD),
    ],
  },
  {
    group: 'multicluster.odf.openshift.io',
    version: 'v1alpha1',
    resources: [
      r('mirrorpeers', 'MirrorPeer', false, CRUD),
      r('s3configurations', 'S3Configuration', false, CRUD),
      r('protectedapplicationviews', 'ProtectedApplicationView', true, READ),
    ],
  },
  {
    group: 'cluster.open-cluster-management.io',
    version: 'v1beta1',
    resources: [
      r('placements', 'Placement', true, CRUD),
      r('placementdecisions', 'PlacementDecision', true, CRUD),
      r('clustercurators', 'ClusterCurator', true, CRUD),
    ],
  },
  {
    group: 'apps.open-cluster-management.io',
    version: 'v1',
    resources: [
      r('placementrules', 'PlacementRule', true, CRUD),
      r('subscriptions', 'Subscription', true, CRUD),
      r('channels', 'Channel', true, CRUD),
      r('helmreleases', 'HelmRelease', true, CRUD),
    ],
  },
  {
    group: 'app.k8s.io',
    version: 'v1beta1',
    resources: [r('applications', 'Application', true, CRUD)],
  },
  {
    group: 'groupsnapshot.storage.k8s.io',
    version: 'v1beta1',
    resources: [r('volumegroupsnapshotclasses', 'VolumeGroupSnapshotClass', false, CRUD)],
  },
  // --- ACM / MCE groups ---
  {
    group: 'operator.open-cluster-management.io',
    version: 'v1',
    resources: [r('multiclusterhubs', 'MultiClusterHub', true, CRUD)],
  },
  {
    group: 'multicluster.openshift.io',
    version: 'v1',
    resources: [r('multiclusterengines', 'MultiClusterEngine', true, CRUD)],
  },
  {
    group: 'cluster.open-cluster-management.io',
    version: 'v1',
    resources: [r('managedclusters', 'ManagedCluster', false, CRUD)],
  },
  {
    group: 'cluster.open-cluster-management.io',
    version: 'v1beta2',
    resources: [
      r('managedclustersets', 'ManagedClusterSet', false, CRUD),
      r('managedclustersetbindings', 'ManagedClusterSetBinding', true, CRUD),
    ],
  },
  {
    group: 'internal.open-cluster-management.io',
    version: 'v1beta1',
    resources: [r('managedclusterinfos', 'ManagedClusterInfo', true, CRUD)],
  },
  {
    group: 'addon.open-cluster-management.io',
    version: 'v1alpha1',
    resources: [
      r('clustermanagementaddons', 'ClusterManagementAddOn', false, CRUD),
      r('managedclusteraddons', 'ManagedClusterAddOn', true, CRUD),
    ],
  },
  {
    group: 'hive.openshift.io',
    version: 'v1',
    resources: [
      r('clusterdeployments', 'ClusterDeployment', true, CRUD),
      r('clusterclaims', 'ClusterClaim', true, CRUD),
      r('clusterpools', 'ClusterPool', true, CRUD),
      r('clusterimagesets', 'ClusterImageSet', false, CRUD),
      r('clusterprovisions', 'ClusterProvision', true, CRUD),
      r('machinepools', 'MachinePool', true, CRUD),
    ],
  },
  {
    group: 'extensions.hive.openshift.io',
    version: 'v1beta1',
    resources: [r('agentclusterinstalls', 'AgentClusterInstall', true, CRUD)],
  },
  {
    group: 'agent-install.openshift.io',
    version: 'v1beta1',
    resources: [
      r('agents', 'Agent', true, CRUD),
      r('agentserviceconfigs', 'AgentServiceConfig', false, CRUD),
      r('infraenvs', 'InfraEnv', true, CRUD),
      r('nmstateconfigs', 'NMStateConfig', true, CRUD),
    ],
  },
  {
    group: 'discovery.open-cluster-management.io',
    version: 'v1',
    resources: [
      r('discoveredclusters', 'DiscoveredCluster', true, CRUD),
      r('discoveryconfigs', 'DiscoveryConfig', true, CRUD),
    ],
  },
  {
    group: 'policy.open-cluster-management.io',
    version: 'v1',
    resources: [
      r('policies', 'Policy', true, CRUD),
      r('placementbindings', 'PlacementBinding', true, CRUD),
    ],
  },
  {
    group: 'policy.open-cluster-management.io',
    version: 'v1beta1',
    resources: [
      r('policysets', 'PolicySet', true, CRUD),
      r('policyautomations', 'PolicyAutomation', true, CRUD),
    ],
  },
  {
    group: 'tower.ansible.com',
    version: 'v1alpha1',
    resources: [
      r('ansiblejobs', 'AnsibleJob', true, CRUD),
      r('ansibleworkflows', 'AnsibleWorkflow', true, CRUD),
    ],
  },
  {
    group: 'argoproj.io',
    version: 'v1alpha1',
    resources: [
      r('applications', 'Application', true, CRUD),
      r('applicationsets', 'ApplicationSet', true, CRUD),
    ],
  },
  {
    group: 'argoproj.io',
    version: 'v1beta1',
    resources: [r('argocds', 'ArgoCD', true, CRUD)],
  },
  {
    group: 'apps.open-cluster-management.io',
    version: 'v1alpha1',
    resources: [r('subscriptionreports', 'SubscriptionReport', true, READ)],
  },
  {
    group: 'apps.open-cluster-management.io',
    version: 'v1beta1',
    resources: [r('gitopsclusters', 'GitOpsCluster', true, CRUD)],
  },
  {
    group: 'hypershift.openshift.io',
    version: 'v1beta1',
    resources: [
      r('hostedclusters', 'HostedCluster', true, CRUD),
      r('nodepools', 'NodePool', true, CRUD),
    ],
  },
  {
    group: 'metal3.io',
    version: 'v1alpha1',
    resources: [r('baremetalhosts', 'BareMetalHost', true, CRUD)],
  },
  {
    group: 'submarineraddon.open-cluster-management.io',
    version: 'v1alpha1',
    resources: [r('submarinerconfigs', 'SubmarinerConfig', true, CRUD)],
  },
  {
    group: 'capi-provider.agent-install.openshift.io',
    version: 'v1beta1',
    resources: [r('agentmachines', 'AgentMachine', true, CRUD)],
  },
  {
    group: 'search.open-cluster-management.io',
    version: 'v1alpha1',
    resources: [r('searches', 'Search', false, CRUD)],
  },
  {
    group: 'rbac.open-cluster-management.io',
    version: 'v1beta1',
    resources: [r('multiclusterroleassignments', 'MulticlusterRoleAssignment', true, CRUD)],
  },
  {
    group: 'clusterview.open-cluster-management.io',
    version: 'v1',
    resources: [
      r('managedclusters', 'ManagedCluster', false, READ),
      r('managedclustersets', 'ManagedClusterSet', false, READ),
    ],
  },
  {
    group: 'view.open-cluster-management.io',
    version: 'v1beta1',
    resources: [r('managedclusterviews', 'ManagedClusterView', true, CRUD)],
  },
  {
    group: 'action.open-cluster-management.io',
    version: 'v1beta1',
    resources: [r('managedclusteractions', 'ManagedClusterAction', true, CRUD)],
  },
  {
    group: 'observability.open-cluster-management.io',
    version: 'v1beta2',
    resources: [r('multiclusterobservabilities', 'MultiClusterObservability', false, CRUD)],
  },
];

// Build a lookup map keyed by "group/version"
const groupVersionMap = new Map<string, GroupVersionResources>();
for (const gvr of GROUP_RESOURCES) {
  const key = `${gvr.group}/${gvr.version}`;
  const existing = groupVersionMap.get(key);
  if (existing) {
    existing.resources.push(...gvr.resources);
  } else {
    groupVersionMap.set(key, { ...gvr });
  }
}

// Deduplicate groups for the API group list (some groups have multiple versions)
const groupNames = [...new Set(GROUP_RESOURCES.map((g) => g.group))];
const API_GROUPS = groupNames.map((name) => {
  const entries = GROUP_RESOURCES.filter((g) => g.group === name);
  const versions = entries.map((e) => ({
    groupVersion: `${e.group}/${e.version}`,
    version: e.version,
  }));
  return {
    name,
    versions,
    preferredVersion: versions[0],
  };
});

@Injectable()
export class ApiDiscoveryService {
  getApiVersions() {
    return {
      kind: 'APIVersions',
      versions: ['v1'],
      serverAddressByClientCIDRs: [
        { clientCIDR: '0.0.0.0/0', serverAddress: 'localhost:8444' },
      ],
    };
  }

  getCoreResources() {
    return {
      kind: 'APIResourceList',
      groupVersion: 'v1',
      resources: CORE_RESOURCES,
    };
  }

  getApiGroups() {
    return {
      kind: 'APIGroupList',
      apiVersion: 'v1',
      groups: API_GROUPS,
    };
  }

  getApiGroup(group: string): object | null {
    const entry = API_GROUPS.find((g) => g.name === group);
    return entry ? { kind: 'APIGroup', apiVersion: 'v1', ...entry } : null;
  }

  getGroupResources(group: string, version: string): object | null {
    const gvr = groupVersionMap.get(`${group}/${version}`);
    if (!gvr) return null;
    return {
      kind: 'APIResourceList',
      groupVersion: `${group}/${version}`,
      resources: gvr.resources,
    };
  }
}
