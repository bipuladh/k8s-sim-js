import { Injectable } from '@nestjs/common';
import { LogService } from './log.service';

export type HookPhase = 'pre-create' | 'post-create' | 'pre-update' | 'post-update' | 'pre-delete' | 'post-delete';
export type HookType = 'mutating' | 'validating';

export interface HookResult {
  allowed: boolean;
  message?: string;
  modifiedResource?: any;
  warnings?: string[];
}

export interface Hook {
  id: string;
  name: string;
  description?: string;
  resourceKind: string;
  apiVersion?: string;
  phase: HookPhase;
  type: HookType;
  handler: (resource: any, context: HookContext) => Promise<HookResult> | HookResult;
  enabled: boolean;
}

export interface HookContext {
  operation: 'create' | 'update' | 'delete';
  namespace?: string;
  user?: string;
  dryRun?: boolean;
}

/**
 * Hook Service - Allows injecting JavaScript code to intercept resource operations
 * Similar to Kubernetes Admission Webhooks
 */
@Injectable()
export class HookService {
  private hooks: Map<string, Hook> = new Map();

  constructor(private logService: LogService) {}

  registerHook(hook: Hook): void {
    this.hooks.set(hook.id, hook);
    this.logService.info('hook-service', `Registered ${hook.type} hook: ${hook.name} (${hook.resourceKind}/${hook.phase})`);
  }

  unregisterHook(id: string): boolean {
    const hook = this.hooks.get(id);
    const deleted = this.hooks.delete(id);
    if (deleted && hook) {
      this.logService.info('hook-service', `Unregistered hook: ${hook.name}`);
    }
    return deleted;
  }

  getHook(id: string): Hook | undefined {
    return this.hooks.get(id);
  }

  getAllHooks(): Hook[] {
    return Array.from(this.hooks.values());
  }

  getHooksForResource(kind: string, apiVersion?: string, phase?: HookPhase): Hook[] {
    return Array.from(this.hooks.values()).filter(hook => {
      if (!hook.enabled) return false;
      if (hook.resourceKind !== kind) return false;
      if (apiVersion && hook.apiVersion && hook.apiVersion !== apiVersion) return false;
      if (phase && hook.phase !== phase) return false;
      return true;
    });
  }

  async runHooks(
    kind: string,
    phase: HookPhase,
    resource: any,
    context: HookContext,
  ): Promise<HookResult> {
    const hooks = this.getHooksForResource(kind, resource.apiVersion, phase);
    
    if (hooks.length === 0) {
      return { allowed: true, modifiedResource: resource };
    }

    let currentResource = { ...resource };
    const allWarnings: string[] = [];

    // Run validating hooks first
    const validatingHooks = hooks.filter(h => h.type === 'validating');
    for (const hook of validatingHooks) {
      try {
        this.logService.debug(hook.name, `Validating ${kind}/${resource.metadata?.name || 'unnamed'}`);
        const result = await hook.handler(currentResource, context);
        
        if (!result.allowed) {
          this.logService.warn(hook.name, `Rejected ${kind}/${resource.metadata?.name || 'unnamed'}: ${result.message}`);
          return {
            allowed: false,
            message: result.message || `Rejected by ${hook.name}`,
          };
        }

        if (result.warnings) {
          result.warnings.forEach(w => this.logService.warn(hook.name, w));
          allWarnings.push(...result.warnings);
        }
      } catch (error) {
        this.logService.error(hook.name, `Error: ${error.message}`);
        return {
          allowed: false,
          message: `Hook ${hook.name} failed: ${error.message}`,
        };
      }
    }

    // Run mutating hooks
    const mutatingHooks = hooks.filter(h => h.type === 'mutating');
    for (const hook of mutatingHooks) {
      try {
        this.logService.debug(hook.name, `Mutating ${kind}/${resource.metadata?.name || 'unnamed'}`);
        const result = await hook.handler(currentResource, context);
        
        if (!result.allowed) {
          this.logService.warn(hook.name, `Rejected ${kind}/${resource.metadata?.name || 'unnamed'}: ${result.message}`);
          return {
            allowed: false,
            message: result.message || `Rejected by ${hook.name}`,
          };
        }

        if (result.modifiedResource) {
          currentResource = result.modifiedResource;
          this.logService.info(hook.name, `Modified ${kind}/${resource.metadata?.name || 'unnamed'}`);
        }

        if (result.warnings) {
          result.warnings.forEach(w => this.logService.warn(hook.name, w));
          allWarnings.push(...result.warnings);
        }
      } catch (error) {
        this.logService.error(hook.name, `Error: ${error.message}`);
        return {
          allowed: false,
          message: `Hook ${hook.name} failed: ${error.message}`,
        };
      }
    }

    return {
      allowed: true,
      modifiedResource: currentResource,
      warnings: allWarnings.length > 0 ? allWarnings : undefined,
    };
  }

  enableHook(id: string): boolean {
    const hook = this.hooks.get(id);
    if (hook) {
      hook.enabled = true;
      this.logService.info('hook-service', `Enabled hook: ${hook.name}`);
      return true;
    }
    return false;
  }

  disableHook(id: string): boolean {
    const hook = this.hooks.get(id);
    if (hook) {
      hook.enabled = false;
      this.logService.info('hook-service', `Disabled hook: ${hook.name}`);
      return true;
    }
    return false;
  }

  // Create a hook from JavaScript code string
  createHookFromCode(
    name: string,
    resourceKind: string,
    phase: HookPhase,
    type: HookType,
    code: string,
    description?: string,
    apiVersion?: string,
  ): Hook {
    // Evaluate the code to get the handler function
    // The code should export a function: (resource, context) => HookResult
    let handler: any;
    
    try {
      // eslint-disable-next-line no-eval
      const moduleExports = eval(`(${code})`);
      
      if (typeof moduleExports === 'function') {
        handler = moduleExports;
      } else if (moduleExports.handler && typeof moduleExports.handler === 'function') {
        handler = moduleExports.handler;
      } else {
        throw new Error('Code must export a function or an object with a handler function');
      }
    } catch (error) {
      throw new Error(`Failed to evaluate hook code: ${error.message}`);
    }

    const hook: Hook = {
      id: this.generateHookId(),
      name,
      description,
      resourceKind,
      apiVersion,
      phase,
      type,
      handler,
      enabled: true,
    };

    this.registerHook(hook);
    return hook;
  }

  private generateHookId(): string {
    return `hook-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}
