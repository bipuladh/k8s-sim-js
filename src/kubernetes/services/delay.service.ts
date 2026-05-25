import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface DelayConfig {
  // Pod state transition delays (milliseconds)
  podPendingToRunning: number;
  podCreation: number;
  
  // Deployment delays
  deploymentCreation: number;
  deploymentScale: number;
  
  // General delays
  resourceCreation: number;
  resourceUpdate: number;
  resourceDelete: number;
  
  // Conditional delays
  enableRandomJitter: boolean;
  jitterMaxMs: number;
}

/**
 * Service to manage creation delays and timing control
 * Simulates realistic Kubernetes timing behavior
 */
@Injectable()
export class DelayService {
  private config: DelayConfig;

  constructor(private configService: ConfigService) {
    this.config = {
      podPendingToRunning: parseInt(configService.get('DELAY_POD_PENDING_TO_RUNNING', '2000')),
      podCreation: parseInt(configService.get('DELAY_POD_CREATION', '1000')),
      deploymentCreation: parseInt(configService.get('DELAY_DEPLOYMENT_CREATION', '500')),
      deploymentScale: parseInt(configService.get('DELAY_DEPLOYMENT_SCALE', '1000')),
      resourceCreation: parseInt(configService.get('DELAY_RESOURCE_CREATION', '0')),
      resourceUpdate: parseInt(configService.get('DELAY_RESOURCE_UPDATE', '0')),
      resourceDelete: parseInt(configService.get('DELAY_RESOURCE_DELETE', '0')),
      enableRandomJitter: configService.get('DELAY_ENABLE_JITTER', 'false') === 'true',
      jitterMaxMs: parseInt(configService.get('DELAY_JITTER_MAX_MS', '500')),
    };
  }

  async delayPodCreation(): Promise<void> {
    await this.delay(this.config.podCreation);
  }

  async delayPodStateTransition(): Promise<void> {
    await this.delay(this.config.podPendingToRunning);
  }

  async delayDeploymentCreation(): Promise<void> {
    await this.delay(this.config.deploymentCreation);
  }

  async delayDeploymentScale(): Promise<void> {
    await this.delay(this.config.deploymentScale);
  }

  async delayResourceCreation(): Promise<void> {
    await this.delay(this.config.resourceCreation);
  }

  async delayResourceUpdate(): Promise<void> {
    await this.delay(this.config.resourceUpdate);
  }

  async delayResourceDelete(): Promise<void> {
    await this.delay(this.config.resourceDelete);
  }

  async delayCustom(ms: number): Promise<void> {
    await this.delay(ms);
  }

  private async delay(ms: number): Promise<void> {
    if (ms <= 0) return;

    const actualDelay = this.config.enableRandomJitter
      ? ms + Math.random() * this.config.jitterMaxMs
      : ms;

    return new Promise(resolve => setTimeout(resolve, actualDelay));
  }

  getConfig(): DelayConfig {
    return { ...this.config };
  }

  updateConfig(updates: Partial<DelayConfig>): void {
    this.config = { ...this.config, ...updates };
    console.log('🕐 Delay configuration updated:', updates);
  }

  // Utility function for use in hooks
  sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
