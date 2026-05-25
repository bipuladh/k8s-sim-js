import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { DataService } from '../services/data.service';
import { KubeList, Node } from '../../types';

@Controller()
export class NodesController {
  constructor(private readonly dataService: DataService) {}

  @Get('v1/nodes')
  getAllNodes(): KubeList<Node> {
    const nodes = this.dataService.getAllNodes();
    return {
      kind: 'NodeList',
      apiVersion: 'v1',
      metadata: {
        resourceVersion: '1000',
      },
      items: nodes,
    };
  }

  @Get('v1/nodes/:name')
  getNodeByName(@Param('name') name: string): Node {
    const node = this.dataService.getNodeByName(name);
    if (!node) {
      throw new NotFoundException(`Node ${name} not found`);
    }
    return node;
  }
}
