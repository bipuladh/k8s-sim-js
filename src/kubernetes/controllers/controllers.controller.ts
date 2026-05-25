import { Controller, Get, Post, Delete, Body, Param, NotFoundException } from '@nestjs/common';
import { ControllerService, ControllerDefinition } from '../services/controller.service';

@Controller('controllers')
export class ControllersController {
  constructor(private readonly controllerService: ControllerService) {}

  @Get()
  listControllers() {
    const controllers = this.controllerService.getControllers();
    return {
      controllers: controllers.map(c => ({
        name: c.name,
        apiVersion: c.apiVersion,
        kind: c.kind,
        interval: c.interval,
      })),
    };
  }

  @Post()
  registerController(@Body() body: { code: string; name?: string }) {
    try {
      // Evaluate the controller code
      // eslint-disable-next-line no-eval
      const controllerModule = eval(`(${body.code})`);
      
      let definition: ControllerDefinition;
      if (typeof controllerModule === 'function') {
        definition = controllerModule();
      } else {
        definition = controllerModule;
      }

      if (body.name) {
        definition.name = body.name;
      }

      this.controllerService.registerController(definition);

      return {
        status: 'Success',
        controller: {
          name: definition.name,
          apiVersion: definition.apiVersion,
          kind: definition.kind,
        },
      };
    } catch (error) {
      return {
        status: 'Failed',
        error: error.message,
      };
    }
  }

  @Post(':name/trigger')
  async triggerController(@Param('name') name: string) {
    const triggered = await this.controllerService.triggerController(name);
    
    if (!triggered) {
      throw new NotFoundException(`Controller ${name} not found`);
    }

    return {
      status: 'Success',
      message: `Controller ${name} triggered`,
    };
  }

  @Delete(':name')
  deleteController(@Param('name') name: string) {
    const deleted = this.controllerService.unregisterController(name);
    
    if (!deleted) {
      throw new NotFoundException(`Controller ${name} not found`);
    }

    return {
      status: 'Success',
      message: `Controller ${name} deleted`,
    };
  }
}
