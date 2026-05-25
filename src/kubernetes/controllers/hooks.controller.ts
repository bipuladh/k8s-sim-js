import { Controller, Get, Post, Delete, Put, Body, Param, NotFoundException, BadRequestException } from '@nestjs/common';
import { HookService, Hook, HookPhase, HookType } from '../services/hook.service';

@Controller('hooks')
export class HooksController {
  constructor(private readonly hookService: HookService) {}

  @Get()
  listHooks() {
    const hooks = this.hookService.getAllHooks();
    return {
      hooks: hooks.map(h => ({
        id: h.id,
        name: h.name,
        description: h.description,
        resourceKind: h.resourceKind,
        apiVersion: h.apiVersion,
        phase: h.phase,
        type: h.type,
        enabled: h.enabled,
      })),
    };
  }

  @Get(':id')
  getHook(@Param('id') id: string) {
    const hook = this.hookService.getHook(id);
    if (!hook) {
      throw new NotFoundException(`Hook ${id} not found`);
    }
    return {
      id: hook.id,
      name: hook.name,
      description: hook.description,
      resourceKind: hook.resourceKind,
      apiVersion: hook.apiVersion,
      phase: hook.phase,
      type: hook.type,
      enabled: hook.enabled,
    };
  }

  @Post()
  createHook(@Body() body: {
    name: string;
    resourceKind: string;
    phase: HookPhase;
    type: HookType;
    code: string;
    description?: string;
    apiVersion?: string;
  }) {
    try {
      if (!body.name || !body.resourceKind || !body.phase || !body.type || !body.code) {
        throw new BadRequestException('Missing required fields: name, resourceKind, phase, type, code');
      }

      if (!['pre-create', 'post-create', 'pre-update', 'post-update', 'pre-delete', 'post-delete'].includes(body.phase)) {
        throw new BadRequestException('Invalid phase. Must be one of: pre-create, post-create, pre-update, post-update, pre-delete, post-delete');
      }

      if (!['mutating', 'validating'].includes(body.type)) {
        throw new BadRequestException('Invalid type. Must be: mutating or validating');
      }

      const hook = this.hookService.createHookFromCode(
        body.name,
        body.resourceKind,
        body.phase,
        body.type,
        body.code,
        body.description,
        body.apiVersion,
      );

      return {
        status: 'Success',
        hook: {
          id: hook.id,
          name: hook.name,
          resourceKind: hook.resourceKind,
          phase: hook.phase,
          type: hook.type,
        },
      };
    } catch (error) {
      return {
        status: 'Failed',
        error: error.message,
      };
    }
  }

  @Put(':id/enable')
  enableHook(@Param('id') id: string) {
    const enabled = this.hookService.enableHook(id);
    if (!enabled) {
      throw new NotFoundException(`Hook ${id} not found`);
    }
    return { status: 'Success', message: `Hook ${id} enabled` };
  }

  @Put(':id/disable')
  disableHook(@Param('id') id: string) {
    const disabled = this.hookService.disableHook(id);
    if (!disabled) {
      throw new NotFoundException(`Hook ${id} not found`);
    }
    return { status: 'Success', message: `Hook ${id} disabled` };
  }

  @Delete(':id')
  deleteHook(@Param('id') id: string) {
    const deleted = this.hookService.unregisterHook(id);
    if (!deleted) {
      throw new NotFoundException(`Hook ${id} not found`);
    }
    return { status: 'Success', message: `Hook ${id} deleted` };
  }
}
