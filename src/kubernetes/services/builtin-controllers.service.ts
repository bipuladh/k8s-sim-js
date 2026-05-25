import { Injectable, OnModuleInit } from '@nestjs/common';
import { DataService } from './data.service';
import { HookService } from './hook.service';
import { DelayService } from './delay.service';
import { LogService } from './log.service';
import { Deployment, Pod, Service } from '../../types';

/**
 * Built-in Kubernetes controllers that cascade resource creation
 * Simulates real K8s reconciliation behavior
 */
@Injectable()
export class BuiltInControllersService implements OnModuleInit {
  private intervals: Map<string, NodeJS.Timeout> = new Map();
  private reconciliationLocks: Map<string, boolean> = new Map();

  constructor(
    private dataService: DataService,
    private hookService: HookService,
    private delayService: DelayService,
    private logService: LogService,
  ) {}

  onModuleInit() {
    console.log('🎮 Starting built-in Kubernetes controllers...');
    this.startDeploymentController();
    this.startNodeController();
    this.startServiceController();
    this.startStatefulSetController();
    this.startDaemonSetController();
    console.log('✅ Built-in controllers started');
  }

  private startDeploymentController() {
    const interval = setInterval(() => {
      this.reconcileDeployments();
    }, 3000); // Run every 3 seconds
    this.intervals.set('deployment-controller', interval);
  }

  private async reconcileDeployments() {
    // Prevent concurrent reconciliations
    if (this.reconciliationLocks.get('deployment')) {
      return;
    }
    this.reconciliationLocks.set('deployment', true);

    try {
      const deployments = this.dataService.getAllDeployments();

      for (const deployment of deployments) {
      try {
        const namespace = deployment.metadata?.namespace;
        const spec = deployment.spec;
        if (!namespace || !spec) continue;
        const selector = spec.selector?.matchLabels ?? {};
        const allPods = this.dataService.getAllPods(namespace);
        const ownedPods = allPods.filter(pod =>
          this.matchesLabels(pod.metadata?.labels ?? {}, selector) &&
          this.isOwnedBy(pod, deployment)
        );

        const desiredReplicas = spec.replicas ?? 0;
        const currentReplicas = ownedPods.length;

        // Scale up: create missing pods
        if (currentReplicas < desiredReplicas) {
          const toCreate = desiredReplicas - currentReplicas;
          this.logService.info('deployment-controller', `Scaling up ${deployment.metadata?.name ?? 'unknown'}: creating ${toCreate} pod(s)`);

          for (let i = 0; i < toCreate; i++) {
            await this.createPodFromDeployment(deployment, ownedPods.length + i);
          }
        }

        // Scale down: delete excess pods
        if (currentReplicas > desiredReplicas) {
          const toDelete = currentReplicas - desiredReplicas;
          this.logService.info('deployment-controller', `Scaling down ${deployment.metadata?.name ?? 'unknown'}: deleting ${toDelete} pod(s)`);

          for (let i = 0; i < toDelete; i++) {
            const pod = ownedPods[ownedPods.length - 1 - i];
            this.dataService.deleteResource('Pod', pod.metadata?.name ?? '', pod.metadata?.namespace);
          }
        }

        // Update deployment status
        const runningPods = ownedPods.filter(p => p.status?.phase === 'Running');
        if (deployment.status) {
          deployment.status.replicas = currentReplicas;
          deployment.status.availableReplicas = runningPods.length;
          deployment.status.readyReplicas = runningPods.length;
          deployment.status.updatedReplicas = currentReplicas;
        }
        this.dataService.upsertResource(deployment);

        // Transition pending pods to running
        for (const pod of ownedPods) {
          if (pod.status?.phase === 'Pending') {
            pod.status.phase = 'Running';
            pod.status.podIP = this.generateIP();
            pod.status.startTime = new Date().toISOString();
            this.dataService.upsertResource(pod);
          }
        }
        } catch (error) {
          console.error(`[Deployment Controller] Error reconciling ${deployment.metadata?.name ?? 'unknown'}:`, (error as Error).message);
        }
      }
    } finally {
      this.reconciliationLocks.set('deployment', false);
    }
  }

  private async createPodFromDeployment(deployment: Deployment, index: number): Promise<void> {
    const namespace = deployment.metadata?.namespace;
    const baseName = deployment.metadata?.name;
    const spec = deployment.spec;
    const template = spec?.template;
    if (!namespace || !baseName || !template?.spec?.containers?.length) return;
    const randomSuffix = this.generateRandomString(5);

    const pod: Pod = {
      kind: 'Pod',
      apiVersion: 'v1',
      metadata: {
        name: `${baseName}-${randomSuffix}`,
        namespace,
        uid: this.generateUID(),
        resourceVersion: '1',
        creationTimestamp: new Date().toISOString(),
        labels: { ...template.metadata?.labels },
        annotations: {},
        ownerReferences: [{
          apiVersion: deployment.apiVersion ?? 'apps/v1',
          kind: deployment.kind ?? 'Deployment',
          name: baseName,
          uid: deployment.metadata?.uid ?? this.generateUID(),
        }],
      },
      spec: {
        containers: template.spec.containers.map(c => ({
          name: c.name ?? 'main',
          image: c.image ?? 'busybox',
          ports: c.ports?.map(p => ({
            containerPort: p.containerPort,
            protocol: 'TCP',
          })),
          resources: this.generateContainerResources(c.image ?? 'busybox'),
        })),
        nodeName: this.assignToNode(),
      },
      status: {
        phase: 'Pending',
        conditions: [{
          type: 'PodScheduled',
          status: 'True',
          lastTransitionTime: new Date().toISOString(),
        }],
      },
    };

    // Add creation delay before hooks
    await this.delayService.delayPodCreation();

    // Run pre-create hooks
    const hookResult = await this.hookService.runHooks('Pod', 'pre-create', pod, {
      operation: 'create',
      namespace,
    });

    if (!hookResult.allowed) {
      console.log(`  ❌ Pod creation blocked by hook: ${hookResult.message}`);
      return;
    }

    const finalPod = hookResult.modifiedResource || pod;

    if (hookResult.warnings && hookResult.warnings.length > 0) {
      console.log(`  ⚠️  Warnings: ${hookResult.warnings.join(', ')}`);
    }

    this.dataService.upsertResource(finalPod);
    this.logService.info('deployment-controller', `Created pod: ${finalPod.metadata?.name ?? 'unknown'}`);

    // Run post-create hooks
    await this.hookService.runHooks('Pod', 'post-create', finalPod, {
      operation: 'create',
      namespace,
    });

    // Schedule state transition with delay
    this.scheduleStateTransition(finalPod);
  }

  private async scheduleStateTransition(pod: Pod): Promise<void> {
    const ns = pod.metadata?.namespace;
    const name = pod.metadata?.name;
    if (!ns || !name) return;
    setTimeout(async () => {
      await this.delayService.delayPodStateTransition();
      const existingPod = this.dataService.getPodByName(ns, name);
      if (existingPod?.status?.phase === 'Pending') {
        existingPod.status.phase = 'Running';
        existingPod.status.podIP = this.generateIP();
        existingPod.status.startTime = new Date().toISOString();
        this.dataService.upsertResource(existingPod);
        this.logService.info('deployment-controller', `Pod ${existingPod.metadata?.name ?? name} transitioned to Running`);
      }
    }, 100);
  }

  private startNodeController() {
    const interval = setInterval(() => {
      this.reconcileNodes();
    }, 10000); // Run every 10 seconds
    this.intervals.set('node-controller', interval);
  }

  private reconcileNodes() {
    if (this.reconciliationLocks.get('node')) {
      return;
    }
    this.reconciliationLocks.set('node', true);

    try {
      const nodes = this.dataService.getAllNodes();

      for (const node of nodes) {
      try {
        const nodeName = node.metadata?.name;
        if (!nodeName) continue;
        const systemPods = this.dataService.getAllPods('kube-system');
        const nodeSystemPods = systemPods.filter(p => p.spec?.nodeName === nodeName);

        if (!nodeSystemPods.find(p => p.metadata?.name?.startsWith('kube-proxy'))) {
          this.createSystemPod(nodeName, 'kube-proxy', 'k8s.gcr.io/kube-proxy:v1.28.0');
        }
        if (!nodeSystemPods.find(p => p.metadata?.name?.startsWith('calico-node'))) {
          this.createSystemPod(nodeName, 'calico-node', 'calico/node:v3.26.0');
        }
        } catch (error) {
          console.error(`[Node Controller] Error reconciling ${node.metadata?.name ?? 'unknown'}:`, (error as Error).message);
        }
      }
    } finally {
      this.reconciliationLocks.set('node', false);
    }
  }

  private createSystemPod(nodeName: string, name: string, image: string): void {
    const pod: Pod = {
      kind: 'Pod',
      apiVersion: 'v1',
      metadata: {
        name: `${name}-${nodeName}`,
        namespace: 'kube-system',
        uid: this.generateUID(),
        resourceVersion: '1',
        creationTimestamp: new Date().toISOString(),
        labels: { component: name, tier: 'node' },
        annotations: {},
      },
      spec: {
        containers: [{
          name,
          image,
          resources: {
            requests: { cpu: '100m', memory: '128Mi' },
            limits: { cpu: '200m', memory: '256Mi' },
          },
        }],
        nodeName,
      },
      status: {
        phase: 'Running',
        podIP: this.generateIP(),
        startTime: new Date().toISOString(),
        conditions: [{
          type: 'Ready',
          status: 'True',
          lastTransitionTime: new Date().toISOString(),
        }],
      },
    };

    this.dataService.upsertResource(pod);
    this.logService.info('node-controller', `Created system pod: ${pod.metadata?.name ?? 'unknown'} on ${nodeName}`);
  }

  private startServiceController() {
    const interval = setInterval(() => {
      this.reconcileServices();
    }, 5000);
    this.intervals.set('service-controller', interval);
  }

  private reconcileServices() {
    if (this.reconciliationLocks.get('service')) {
      return;
    }
    this.reconciliationLocks.set('service', true);

    try {
      const services = this.dataService.getAllServices();

      for (const service of services) {
      try {
        const ns = service.metadata?.namespace;
        if (!ns) continue;
        const spec = service.spec;
        const allPods = this.dataService.getAllPods(ns);
        const matchingPods = allPods.filter(pod =>
          pod.status?.phase === 'Running' &&
          this.matchesLabels(pod.metadata?.labels ?? {}, spec?.selector ?? {})
        );

        if (spec?.type === 'LoadBalancer' && !service.status?.loadBalancer?.ingress) {
          if (!service.status) service.status = {};
          service.status.loadBalancer = {
            ingress: [{ ip: `203.0.113.${Math.floor(Math.random() * 256)}` }],
          };
          this.dataService.upsertResource(service);
          console.log(`[Service Controller] Assigned LoadBalancer IP to ${service.metadata?.name ?? 'unknown'}`);
        }
        } catch (error) {
          console.error(`[Service Controller] Error reconciling ${service.metadata?.name ?? 'unknown'}:`, (error as Error).message);
        }
      }
    } finally {
      this.reconciliationLocks.set('service', false);
    }
  }

  private startStatefulSetController() {
    const interval = setInterval(() => {
      this.reconcileStatefulSets();
    }, 5000);
    this.intervals.set('statefulset-controller', interval);
  }

  private reconcileStatefulSets() {
    if (this.reconciliationLocks.get('statefulset')) {
      return;
    }
    this.reconciliationLocks.set('statefulset', true);

    try {
      const statefulSets = this.dataService.getAllStatefulSets();

      for (const sts of statefulSets) {
      try {
        const namespace = sts.metadata?.namespace;
        const stsSpec = sts.spec;
        if (!namespace || !stsSpec) continue;
        const selector = stsSpec.selector?.matchLabels ?? {};
        const allPods = this.dataService.getAllPods(namespace);
        const ownedPods = allPods.filter(pod =>
          this.matchesLabels(pod.metadata?.labels ?? {}, selector) &&
          this.isOwnedBy(pod, sts)
        );

        const desiredReplicas = stsSpec.replicas ?? 0;
        const currentReplicas = ownedPods.length;

        if (currentReplicas < desiredReplicas) {
          for (let i = currentReplicas; i < desiredReplicas; i++) {
            this.createPodFromStatefulSet(sts, i);
          }
        }

        const runningPods = ownedPods.filter(p => p.status?.phase === 'Running');
        if (sts.status) {
          sts.status.replicas = currentReplicas;
          sts.status.readyReplicas = runningPods.length;
          sts.status.currentReplicas = currentReplicas;
        }
        this.dataService.upsertResource(sts);
        } catch (error) {
          console.error(`[StatefulSet Controller] Error:`, (error as Error).message);
        }
      }
    } finally {
      this.reconciliationLocks.set('statefulset', false);
    }
  }

  private createPodFromStatefulSet(sts: any, ordinal: number): void {
    const namespace = sts.metadata.namespace!;
    const pod: Pod = {
      kind: 'Pod',
      apiVersion: 'v1',
      metadata: {
        name: `${sts.metadata.name}-${ordinal}`,
        namespace,
        uid: this.generateUID(),
        resourceVersion: '1',
        creationTimestamp: new Date().toISOString(),
        labels: { ...sts.spec.template.metadata.labels },
        annotations: {},
        ownerReferences: [{
          apiVersion: sts.apiVersion,
          kind: sts.kind,
          name: sts.metadata.name,
          uid: sts.metadata.uid,
        }],
      },
      spec: {
        containers: sts.spec.template.spec.containers.map((c: any) => ({
          name: c.name,
          image: c.image,
          resources: this.generateContainerResources(c.image),
        })),
        nodeName: this.assignToNode(),
      },
      status: {
        phase: 'Pending',
      },
    };

    this.dataService.upsertResource(pod);
    console.log(`[StatefulSet Controller] Created pod: ${pod.metadata?.name ?? 'unknown'}`);
  }

  private startDaemonSetController() {
    const interval = setInterval(() => {
      this.reconcileDaemonSets();
    }, 5000);
    this.intervals.set('daemonset-controller', interval);
  }

  private reconcileDaemonSets() {
    if (this.reconciliationLocks.get('daemonset')) {
      return;
    }
    this.reconciliationLocks.set('daemonset', true);

    try {
      const daemonSets = this.dataService.getAllDaemonSets();
      const nodes = this.dataService.getAllNodes();

      for (const ds of daemonSets) {
      try {
        const namespace = ds.metadata?.namespace;
        if (!namespace) continue;
        for (const node of nodes) {
          const nodeName = node.metadata?.name;
          if (!nodeName) continue;
          const allPods = this.dataService.getAllPods(namespace);
          const nodeHasPod = allPods.some(pod =>
            pod.spec?.nodeName === nodeName &&
            this.isOwnedBy(pod, ds)
          );
          if (!nodeHasPod) {
            this.createPodFromDaemonSet(ds, nodeName);
          }
        }
        if (ds.status) {
          ds.status.currentNumberScheduled = nodes.length;
          ds.status.numberReady = nodes.length;
          ds.status.desiredNumberScheduled = nodes.length;
        }
        this.dataService.upsertResource(ds);
        } catch (error) {
          console.error(`[DaemonSet Controller] Error:`, (error as Error).message);
        }
      }
    } finally {
      this.reconciliationLocks.set('daemonset', false);
    }
  }

  private createPodFromDaemonSet(ds: any, nodeName: string): void {
    const namespace = ds.metadata.namespace!;
    const pod: Pod = {
      kind: 'Pod',
      apiVersion: 'v1',
      metadata: {
        name: `${ds.metadata.name}-${this.generateRandomString(5)}`,
        namespace,
        uid: this.generateUID(),
        resourceVersion: '1',
        creationTimestamp: new Date().toISOString(),
        labels: { ...ds.spec.template.metadata.labels },
        annotations: {},
        ownerReferences: [{
          apiVersion: ds.apiVersion,
          kind: ds.kind,
          name: ds.metadata.name,
          uid: ds.metadata.uid,
        }],
      },
      spec: {
        containers: ds.spec.template.spec.containers.map((c: any) => ({
          name: c.name,
          image: c.image,
          resources: this.generateContainerResources(c.image),
        })),
        nodeName,
      },
      status: {
        phase: 'Running',
        podIP: this.generateIP(),
        startTime: new Date().toISOString(),
      },
    };

    this.dataService.upsertResource(pod);
    console.log(`[DaemonSet Controller] Created pod: ${pod.metadata?.name ?? 'unknown'} on ${nodeName}`);
  }

  // Helper methods
  private matchesLabels(podLabels: Record<string, string>, selector: Record<string, string>): boolean {
    return Object.entries(selector).every(([key, value]) => podLabels[key] === value);
  }

  private isOwnedBy(pod: Pod, owner: { kind?: string; metadata?: { name?: string } }): boolean {
    return pod.metadata?.ownerReferences?.some(ref =>
      ref.kind === owner.kind && ref.name === owner.metadata?.name
    ) ?? false;
  }

  private generateContainerResources(image: string) {
    // Generate realistic resources based on image type
    const baseMemory = 128;
    const baseCPU = 100;
    
    let multiplier = 1;
    if (image.includes('nginx') || image.includes('redis')) {
      multiplier = 1;
    } else if (image.includes('postgres') || image.includes('mysql')) {
      multiplier = 4;
    } else if (image.includes('java') || image.includes('jdk')) {
      multiplier = 8;
    }

    return {
      requests: {
        cpu: `${baseCPU * multiplier}m`,
        memory: `${baseMemory * multiplier}Mi`,
      },
      limits: {
        cpu: `${baseCPU * multiplier * 2}m`,
        memory: `${baseMemory * multiplier * 2}Mi`,
      },
    };
  }

  private assignToNode(): string {
    const nodes = this.dataService.getAllNodes();
    if (nodes.length === 0) return 'unknown';
    const randomNode = nodes[Math.floor(Math.random() * nodes.length)];
    return randomNode.metadata?.name ?? 'unknown';
  }

  private generateIP(): string {
    return `10.244.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`;
  }

  private generateUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  private generateRandomString(length: number): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  stopAll() {
    for (const [name, interval] of this.intervals.entries()) {
      clearInterval(interval);
      console.log(`⏸️  Stopped ${name}`);
    }
  }
}
