#!/usr/bin/env node

import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import axios from 'axios';
import chalk from 'chalk';
import Table from 'cli-table3';

const program = new Command();

// Configuration
const API_URL = process.env.MOCK_K8S_API || 'http://localhost:8443/api';

program
  .name('mock-kubectl')
  .description('CLI tool for mock Kubernetes API server')
  .version('2.0.0');

// Apply command
program
  .command('apply')
  .description('Apply a configuration to a resource from a file or stdin')
  .option('-f, --filename <file>', 'File containing the configuration')
  .action(async (options) => {
    try {
      if (!options.filename) {
        console.error(chalk.red('Error: --filename is required'));
        process.exit(1);
      }

      const yamlContent = fs.readFileSync(options.filename, 'utf8');
      
      const response = await axios.post(`${API_URL}/apply-many`, {
        yaml: yamlContent,
      });

      console.log(chalk.green(`✓ Applied ${response.data.applied} resource(s)`));
      
      if (response.data.failed > 0) {
        console.log(chalk.yellow(`⚠ Failed to apply ${response.data.failed} resource(s)`));
        response.data.results
          .filter((r: any) => r.status === 'Failed')
          .forEach((r: any) => {
            console.log(chalk.red(`  - ${r.resource?.kind}/${r.resource?.metadata?.name}: ${r.error}`));
          });
      }

      response.data.results
        .filter((r: any) => r.status === 'Success')
        .forEach((r: any) => {
          const res = r.resource;
          const ns = res.metadata.namespace ? ` -n ${res.metadata.namespace}` : '';
          console.log(chalk.gray(`  ${res.kind.toLowerCase()}/${res.metadata.name}${ns} configured`));
        });
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

// Get command
program
  .command('get <resource> [name]')
  .description('Display one or many resources')
  .option('-n, --namespace <namespace>', 'Namespace', 'default')
  .option('--all-namespaces', 'List resources across all namespaces')
  .option('-o, --output <format>', 'Output format (json|yaml|wide)', 'wide')
  .action(async (resource, name, options) => {
    try {
      let url = '';
      const isNamespaced = !['nodes', 'namespaces', 'ns', 'customresourcedefinitions', 'crds'].includes(resource);
      
      // Build URL based on resource type
      if (resource === 'namespaces' || resource === 'ns') {
        url = name ? `${API_URL}/v1/namespaces/${name}` : `${API_URL}/v1/namespaces`;
      } else if (resource === 'nodes') {
        url = name ? `${API_URL}/v1/nodes/${name}` : `${API_URL}/v1/nodes`;
      } else if (resource === 'pods' || resource === 'po') {
        if (options.allNamespaces) {
          url = `${API_URL}/v1/pods`;
        } else {
          url = name 
            ? `${API_URL}/v1/namespaces/${options.namespace}/pods/${name}`
            : `${API_URL}/v1/namespaces/${options.namespace}/pods`;
        }
      } else if (resource === 'services' || resource === 'svc') {
        url = options.allNamespaces
          ? `${API_URL}/v1/services`
          : name
            ? `${API_URL}/v1/namespaces/${options.namespace}/services/${name}`
            : `${API_URL}/v1/namespaces/${options.namespace}/services`;
      } else if (resource === 'deployments' || resource === 'deploy') {
        url = options.allNamespaces
          ? `${API_URL}/apis/apps/v1/deployments`
          : name
            ? `${API_URL}/apis/apps/v1/namespaces/${options.namespace}/deployments/${name}`
            : `${API_URL}/apis/apps/v1/namespaces/${options.namespace}/deployments`;
      } else if (resource === 'customresourcedefinitions' || resource === 'crds') {
        url = name
          ? `${API_URL}/apis/apiextensions.k8s.io/v1/customresourcedefinitions/${name}`
          : `${API_URL}/apis/apiextensions.k8s.io/v1/customresourcedefinitions`;
      } else {
        console.error(chalk.red(`Error: resource type "${resource}" not supported yet`));
        console.log(chalk.gray('Supported: pods, deployments, services, nodes, namespaces, crds'));
        process.exit(1);
      }

      const response = await axios.get(url);
      const data = response.data;

      if (options.output === 'json') {
        console.log(JSON.stringify(data, null, 2));
      } else if (options.output === 'yaml') {
        console.log(yaml.dump(data));
      } else {
        // Table output
        if (data.items) {
          printTable(resource, data.items, options.allNamespaces);
        } else {
          printTable(resource, [data], false);
        }
      }
    } catch (error: any) {
      if (error.response?.status === 404) {
        console.error(chalk.red(`Error: ${resource} "${name}" not found`));
      } else {
        console.error(chalk.red('Error:'), error.response?.data || error.message);
      }
      process.exit(1);
    }
  });

// Delete command
program
  .command('delete <resource> <name>')
  .description('Delete a resource')
  .option('-n, --namespace <namespace>', 'Namespace', 'default')
  .action(async (resource, name, options) => {
    try {
      let url = '';
      
      if (resource === 'pod' || resource === 'pods') {
        url = `${API_URL}/v1/namespaces/${options.namespace}/pods/${name}`;
      } else if (resource === 'deployment' || resource === 'deployments') {
        url = `${API_URL}/apis/apps/v1/namespaces/${options.namespace}/deployments/${name}`;
      } else if (resource === 'service' || resource === 'services') {
        url = `${API_URL}/v1/namespaces/${options.namespace}/services/${name}`;
      } else if (resource === 'namespace' || resource === 'namespaces') {
        url = `${API_URL}/v1/namespaces/${name}`;
      } else if (resource === 'crd' || resource === 'crds' || resource === 'customresourcedefinition') {
        url = `${API_URL}/apis/apiextensions.k8s.io/v1/customresourcedefinitions/${name}`;
      } else {
        console.error(chalk.red(`Error: resource type "${resource}" not supported for deletion`));
        process.exit(1);
      }

      await axios.delete(url);
      console.log(chalk.green(`✓ ${resource} "${name}" deleted`));
    } catch (error: any) {
      if (error.response?.status === 404) {
        console.error(chalk.red(`Error: ${resource} "${name}" not found`));
      } else {
        console.error(chalk.red('Error:'), error.response?.data || error.message);
      }
      process.exit(1);
    }
  });

// Controller commands
program
  .command('controller:list')
  .description('List registered controllers')
  .action(async () => {
    try {
      const response = await axios.get(`${API_URL}/controllers`);
      const controllers = response.data.controllers;

      if (controllers.length === 0) {
        console.log(chalk.yellow('No controllers registered'));
        return;
      }

      const table = new Table({
        head: ['Name', 'API Version', 'Kind', 'Interval (ms)'],
        style: { head: ['cyan'] },
      });

      controllers.forEach((c: any) => {
        table.push([c.name, c.apiVersion, c.kind, c.interval || 'N/A']);
      });

      console.log(table.toString());
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('controller:register <file>')
  .description('Register a controller from a JS file')
  .action(async (file) => {
    try {
      const code = fs.readFileSync(file, 'utf8');
      
      const response = await axios.post(`${API_URL}/controllers`, {
        code,
      });

      if (response.data.status === 'Success') {
        console.log(chalk.green(`✓ Controller "${response.data.controller.name}" registered`));
      } else {
        console.error(chalk.red(`Error: ${response.data.error}`));
        process.exit(1);
      }
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('controller:trigger <name>')
  .description('Manually trigger a controller')
  .action(async (name) => {
    try {
      await axios.post(`${API_URL}/controllers/${name}/trigger`);
      console.log(chalk.green(`✓ Controller "${name}" triggered`));
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('controller:delete <name>')
  .description('Delete a registered controller')
  .action(async (name) => {
    try {
      await axios.delete(`${API_URL}/controllers/${name}`);
      console.log(chalk.green(`✓ Controller "${name}" deleted`));
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

// Hook commands
program
  .command('hook:list')
  .description('List all registered hooks')
  .action(async () => {
    try {
      const response = await axios.get(`${API_URL}/hooks`);
      const hooks = response.data.hooks;

      if (hooks.length === 0) {
        console.log(chalk.yellow('No hooks registered'));
        return;
      }

      const table = new Table({
        head: ['ID', 'Name', 'Resource', 'Phase', 'Type', 'Enabled'],
        style: { head: ['cyan'] },
      });

      hooks.forEach((h: any) => {
        table.push([
          h.id.substr(0, 12) + '...',
          h.name,
          h.resourceKind,
          h.phase,
          h.type,
          h.enabled ? chalk.green('✓') : chalk.red('✗'),
        ]);
      });

      console.log(table.toString());
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('hook:create <file>')
  .description('Create a hook from a JS file')
  .requiredOption('-n, --name <name>', 'Hook name')
  .requiredOption('-r, --resource <kind>', 'Resource kind (e.g., Pod, Deployment)')
  .requiredOption('-p, --phase <phase>', 'Hook phase (pre-create, post-create, pre-update, post-update, pre-delete, post-delete)')
  .requiredOption('-t, --type <type>', 'Hook type (mutating or validating)')
  .option('-d, --description <description>', 'Hook description')
  .option('-a, --api-version <apiVersion>', 'API version')
  .action(async (file, options) => {
    try {
      const code = fs.readFileSync(file, 'utf8');
      
      const response = await axios.post(`${API_URL}/hooks`, {
        name: options.name,
        resourceKind: options.resource,
        phase: options.phase,
        type: options.type,
        code,
        description: options.description,
        apiVersion: options.apiVersion,
      });

      if (response.data.status === 'Success') {
        console.log(chalk.green(`✓ Hook "${response.data.hook.name}" created`));
        console.log(chalk.gray(`  ID: ${response.data.hook.id}`));
        console.log(chalk.gray(`  Resource: ${response.data.hook.resourceKind}`));
        console.log(chalk.gray(`  Phase: ${response.data.hook.phase}`));
        console.log(chalk.gray(`  Type: ${response.data.hook.type}`));
      } else {
        console.error(chalk.red(`Error: ${response.data.error}`));
        process.exit(1);
      }
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('hook:enable <id>')
  .description('Enable a hook')
  .action(async (id) => {
    try {
      await axios.put(`${API_URL}/hooks/${id}/enable`);
      console.log(chalk.green(`✓ Hook "${id}" enabled`));
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('hook:disable <id>')
  .description('Disable a hook')
  .action(async (id) => {
    try {
      await axios.put(`${API_URL}/hooks/${id}/disable`);
      console.log(chalk.yellow(`⏸  Hook "${id}" disabled`));
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('hook:delete <id>')
  .description('Delete a hook')
  .action(async (id) => {
    try {
      await axios.delete(`${API_URL}/hooks/${id}`);
      console.log(chalk.green(`✓ Hook "${id}" deleted`));
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

function printTable(resource: string, items: any[], showNamespace: boolean) {
  if (items.length === 0) {
    console.log(chalk.yellow(`No ${resource} found`));
    return;
  }

  const firstItem = items[0];
  
  if (resource === 'pods' || resource === 'po') {
    const head = showNamespace 
      ? ['Namespace', 'Name', 'Status', 'IP', 'Node']
      : ['Name', 'Status', 'IP', 'Node'];
    
    const table = new Table({
      head,
      style: { head: ['cyan'] },
    });

    items.forEach((pod) => {
      const row = showNamespace
        ? [
            pod.metadata.namespace,
            pod.metadata.name,
            pod.status.phase,
            pod.status.podIP || '<none>',
            pod.spec.nodeName || '<none>',
          ]
        : [
            pod.metadata.name,
            pod.status.phase,
            pod.status.podIP || '<none>',
            pod.spec.nodeName || '<none>',
          ];
      table.push(row);
    });

    console.log(table.toString());
  } else if (resource === 'nodes') {
    const table = new Table({
      head: ['Name', 'Status', 'Age', 'Version'],
      style: { head: ['cyan'] },
    });

    items.forEach((node) => {
      const condition = node.status.conditions.find((c: any) => c.type === 'Ready');
      table.push([
        node.metadata.name,
        condition?.status === 'True' ? 'Ready' : 'NotReady',
        calculateAge(node.metadata.creationTimestamp),
        node.status.nodeInfo.kubeletVersion,
      ]);
    });

    console.log(table.toString());
  } else if (resource === 'namespaces' || resource === 'ns') {
    const table = new Table({
      head: ['Name', 'Status', 'Age'],
      style: { head: ['cyan'] },
    });

    items.forEach((ns) => {
      table.push([
        ns.metadata.name,
        ns.status.phase,
        calculateAge(ns.metadata.creationTimestamp),
      ]);
    });

    console.log(table.toString());
  } else if (resource === 'deployments' || resource === 'deploy') {
    const head = showNamespace
      ? ['Namespace', 'Name', 'Ready', 'Up-to-date', 'Available']
      : ['Name', 'Ready', 'Up-to-date', 'Available'];
    
    const table = new Table({
      head,
      style: { head: ['cyan'] },
    });

    items.forEach((deploy) => {
      const row = showNamespace
        ? [
            deploy.metadata.namespace,
            deploy.metadata.name,
            `${deploy.status.readyReplicas || 0}/${deploy.spec.replicas}`,
            deploy.status.updatedReplicas || 0,
            deploy.status.availableReplicas || 0,
          ]
        : [
            deploy.metadata.name,
            `${deploy.status.readyReplicas || 0}/${deploy.spec.replicas}`,
            deploy.status.updatedReplicas || 0,
            deploy.status.availableReplicas || 0,
          ];
      table.push(row);
    });

    console.log(table.toString());
  } else if (resource === 'crds' || resource === 'customresourcedefinitions') {
    const table = new Table({
      head: ['Name', 'Group', 'Kind', 'Scope'],
      style: { head: ['cyan'] },
    });

    items.forEach((crd) => {
      table.push([
        `${crd.spec.names.plural}.${crd.spec.group}`,
        crd.spec.group,
        crd.spec.names.kind,
        crd.spec.scope,
      ]);
    });

    console.log(table.toString());
  } else {
    // Generic table
    const table = new Table({
      head: ['Name', 'Namespace', 'Kind'],
      style: { head: ['cyan'] },
    });

    items.forEach((item) => {
      table.push([
        item.metadata.name,
        item.metadata.namespace || '<cluster>',
        item.kind,
      ]);
    });

    console.log(table.toString());
  }
}

function calculateAge(timestamp: string): string {
  const created = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - created.getTime();
  
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  
  if (days > 0) return `${days}d`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

// Logs commands
program
  .command('logs:list')
  .description('List all log sources (controllers and hooks)')
  .action(async () => {
    try {
      const response = await axios.get(`${API_URL}/logs/sources`);
      const sources = response.data.sources || [];
      
      if (sources.length === 0) {
        console.log(chalk.yellow('No log sources found'));
        return;
      }

      const statsResponse = await axios.get(`${API_URL}/logs/stats`);
      const stats = statsResponse.data.stats || [];

      const table = new Table({
        head: ['Source', 'Log Count', 'Last Log'],
        style: { head: ['cyan'] },
      });

      stats.forEach((stat: any) => {
        table.push([
          stat.source,
          stat.count.toString(),
          stat.lastLog ? new Date(stat.lastLog).toLocaleString() : 'N/A',
        ]);
      });

      console.log(chalk.bold('\nLog Sources:\n'));
      console.log(table.toString());
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('logs <source>')
  .description('View logs for a specific controller or hook')
  .option('-t, --tail <number>', 'Show last N log entries', '50')
  .option('-l, --level <level>', 'Filter by log level (info|warn|error|debug)')
  .option('-f, --follow', 'Stream logs in real-time (not yet implemented)')
  .action(async (source, options) => {
    try {
      const params: any = {};
      if (options.tail) {
        params.tail = options.tail;
      }
      if (options.level) {
        params.level = options.level;
      }

      const response = await axios.get(`${API_URL}/logs/${source}`, { params });
      const logs = response.data.logs || [];

      if (logs.length === 0) {
        console.log(chalk.yellow(`No logs found for source: ${source}`));
        return;
      }

      console.log(chalk.bold(`\nLogs for ${source} (showing last ${logs.length}):\n`));

      logs.forEach((log: any) => {
        const time = new Date(log.timestamp).toLocaleTimeString();
        const level = log.level.toUpperCase().padEnd(5);
        
        let color: any = chalk.white;
        switch (log.level) {
          case 'error':
            color = chalk.red;
            break;
          case 'warn':
            color = chalk.yellow;
            break;
          case 'debug':
            color = chalk.gray;
            break;
          case 'info':
            color = chalk.white;
            break;
        }

        console.log(color(`[${time}] [${level}] ${log.message}`));
      });
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('logs:clear [source]')
  .description('Clear logs for a specific source or all logs')
  .action(async (source) => {
    try {
      const url = source ? `${API_URL}/logs/${source}` : `${API_URL}/logs`;
      await axios.delete(url);
      
      const message = source ? `Logs cleared for ${source}` : 'All logs cleared';
      console.log(chalk.green(`✓ ${message}`));
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

// Create resource with console-style headers (for browser extension testing)
program
  .command('create <file>')
  .description('Create a K8s resource with console-style headers (for browser extension testing)')
  .option('-n, --namespace <namespace>', 'Override namespace')
  .option('--csrf-token <token>', 'CSRF token (simulates browser cookie)')
  .option('--impersonate-user <user>', 'Impersonate user')
  .option('--impersonate-group <group...>', 'Impersonate groups (can specify multiple)')
  .option('--headers <json>', 'Additional headers as JSON object')
  .option('-o, --output <format>', 'Output format (json|yaml)', 'json')
  .action(async (file, options) => {
    try {
      const yamlContent = fs.readFileSync(file, 'utf8');
      const resource: any = yaml.load(yamlContent);

      // Override namespace if specified
      if (options.namespace && resource.metadata) {
        resource.metadata.namespace = options.namespace;
      }

      // Build console-style headers
      const headers: any = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      };

      // Add CSRF token if provided
      if (options.csrfToken) {
        headers['X-CSRFToken'] = options.csrfToken;
      }

      // Add impersonation headers
      if (options.impersonateUser) {
        headers['Impersonate-User'] = options.impersonateUser;
      }

      if (options.impersonateGroup && options.impersonateGroup.length > 0) {
        if (options.impersonateGroup.length === 1) {
          headers['Impersonate-Group'] = options.impersonateGroup[0];
        } else {
          // Multiple groups: use special header that backend can parse
          headers['X-Console-Impersonate-Groups'] = options.impersonateGroup.join(',');
        }
      }

      // Add custom headers if provided
      if (options.headers) {
        try {
          const customHeaders = JSON.parse(options.headers);
          Object.assign(headers, customHeaders);
        } catch (e) {
          console.error(chalk.red('Error parsing --headers JSON:'), (e as Error).message);
          process.exit(1);
        }
      }

      // Determine URL based on resource type
      const ns = resource.metadata?.namespace || 'default';
      const kind = resource.kind;
      const apiVersion = resource.apiVersion;
      let url = '';

      if (kind === 'Namespace') {
        url = `${API_URL}/v1/namespaces`;
      } else if (kind === 'Node') {
        url = `${API_URL}/v1/nodes`;
      } else if (kind === 'Pod') {
        url = `${API_URL}/v1/namespaces/${ns}/pods`;
      } else if (kind === 'Service') {
        url = `${API_URL}/v1/namespaces/${ns}/services`;
      } else if (kind === 'Deployment') {
        url = `${API_URL}/apis/apps/v1/namespaces/${ns}/deployments`;
      } else if (kind === 'StatefulSet') {
        url = `${API_URL}/apis/apps/v1/namespaces/${ns}/statefulsets`;
      } else if (kind === 'DaemonSet') {
        url = `${API_URL}/apis/apps/v1/namespaces/${ns}/daemonsets`;
      } else if (kind === 'CustomResourceDefinition') {
        url = `${API_URL}/apis/apiextensions.k8s.io/v1/customresourcedefinitions`;
      } else if (kind === 'StorageCluster') {
        url = `${API_URL}/apis/ocs.openshift.io/v1/namespaces/${ns}/storageclusters`;
      } else {
        // Try to construct URL from apiVersion and kind
        const [group, version] = apiVersion.includes('/')
          ? apiVersion.split('/')
          : ['', apiVersion];

        const plural = kind.toLowerCase() + 's'; // Simple pluralization

        if (group) {
          url = `${API_URL}/apis/${group}/${version}/namespaces/${ns}/${plural}`;
        } else {
          url = `${API_URL}/api/${version}/namespaces/${ns}/${plural}`;
        }
      }

      console.log(chalk.cyan('\n📦 Creating resource with console headers:'));
      console.log(chalk.gray(`   Kind: ${kind}`));
      console.log(chalk.gray(`   Name: ${resource.metadata?.name || '<generated>'}`));
      console.log(chalk.gray(`   Namespace: ${ns}`));
      console.log(chalk.gray(`   URL: ${url}\n`));

      console.log(chalk.cyan('📋 Request headers:'));
      Object.entries(headers).forEach(([key, value]) => {
        console.log(chalk.gray(`   ${key}: ${value}`));
      });
      console.log('');

      const response = await axios.post(url, resource, { headers });

      console.log(chalk.green('✓ Resource created successfully\n'));

      if (options.output === 'json') {
        console.log(JSON.stringify(response.data, null, 2));
      } else if (options.output === 'yaml') {
        console.log(yaml.dump(response.data));
      } else {
        const res = response.data;
        console.log(chalk.bold('Response:'));
        console.log(chalk.gray(`  Kind: ${res.kind}`));
        console.log(chalk.gray(`  Name: ${res.metadata?.name}`));
        console.log(chalk.gray(`  Namespace: ${res.metadata?.namespace || '<cluster>'}`));
        console.log(chalk.gray(`  UID: ${res.metadata?.uid}`));
        console.log(chalk.gray(`  Created: ${res.metadata?.creationTimestamp}`));
      }

    } catch (error: any) {
      console.error(chalk.red('\n✗ Error creating resource:'));
      if (error.response) {
        console.error(chalk.red(`  Status: ${error.response.status}`));
        console.error(chalk.red(`  Message: ${JSON.stringify(error.response.data, null, 2)}`));
      } else {
        console.error(chalk.red(`  ${error.message}`));
      }
      process.exit(1);
    }
  });

// Generate example K8s resource template
program
  .command('generate <kind>')
  .description('Generate an example K8s resource template')
  .option('-n, --name <name>', 'Resource name', 'example')
  .option('--namespace <namespace>', 'Namespace', 'default')
  .option('-o, --output <file>', 'Output file (prints to stdout if not specified)')
  .action((kind, options) => {
    let template: any = {};

    switch (kind.toLowerCase()) {
      case 'pod':
        template = {
          apiVersion: 'v1',
          kind: 'Pod',
          metadata: {
            name: options.name,
            namespace: options.namespace,
            labels: {
              app: options.name,
            },
          },
          spec: {
            containers: [
              {
                name: 'main',
                image: 'nginx:latest',
                ports: [{ containerPort: 80 }],
              },
            ],
          },
        };
        break;

      case 'deployment':
        template = {
          apiVersion: 'apps/v1',
          kind: 'Deployment',
          metadata: {
            name: options.name,
            namespace: options.namespace,
          },
          spec: {
            replicas: 3,
            selector: {
              matchLabels: {
                app: options.name,
              },
            },
            template: {
              metadata: {
                labels: {
                  app: options.name,
                },
              },
              spec: {
                containers: [
                  {
                    name: 'main',
                    image: 'nginx:latest',
                    ports: [{ containerPort: 80 }],
                  },
                ],
              },
            },
          },
        };
        break;

      case 'service':
        template = {
          apiVersion: 'v1',
          kind: 'Service',
          metadata: {
            name: options.name,
            namespace: options.namespace,
          },
          spec: {
            selector: {
              app: options.name,
            },
            ports: [
              {
                protocol: 'TCP',
                port: 80,
                targetPort: 80,
              },
            ],
            type: 'ClusterIP',
          },
        };
        break;

      case 'storagecluster':
      case 'odf':
        template = {
          apiVersion: 'ocs.openshift.io/v1',
          kind: 'StorageCluster',
          metadata: {
            name: options.name,
            namespace: options.namespace || 'openshift-storage',
            labels: {
              'cluster.ocs.openshift.io/openshift-storage': '',
            },
          },
          spec: {
            manageNodes: false,
            monDataDirHostPath: '/var/lib/rook',
            storageDeviceSets: [],
            resources: {
              cephCluster: { monCount: 3 },
            },
            externalStorage: {
              defaultStorageClass: true,
              defaultVirtualizationStorageClass: true,
            },
          },
        };
        break;

      case 'namespace':
        template = {
          apiVersion: 'v1',
          kind: 'Namespace',
          metadata: {
            name: options.name,
          },
        };
        break;

      default:
        console.error(chalk.red(`Error: Unknown resource kind "${kind}"`));
        console.log(chalk.gray('Supported kinds: pod, deployment, service, storagecluster, namespace'));
        process.exit(1);
    }

    const yamlOutput = yaml.dump(template);

    if (options.output) {
      fs.writeFileSync(options.output, yamlOutput);
      console.log(chalk.green(`✓ Template saved to ${options.output}`));
    } else {
      console.log(yamlOutput);
    }
  });

// Storage commands
program
  .command('storage:list')
  .description('List all resource files in persistent storage')
  .action(async () => {
    try {
      const response = await axios.get(`${API_URL}/storage/files`);
      const files = response.data.files || [];

      if (files.length === 0) {
        console.log(chalk.yellow('No resource files found in storage'));
        return;
      }

      const table = new Table({
        head: ['Filename', 'Size', 'Modified'],
        style: { head: ['cyan'] },
      });

      files.forEach((file: any) => {
        const size = file.size > 1024 ? `${(file.size / 1024).toFixed(1)} KB` : `${file.size} B`;
        const modified = new Date(file.modified).toLocaleString();
        table.push([file.filename, size, modified]);
      });

      console.log(table.toString());
      console.log(chalk.gray(`\nTotal: ${files.length} file(s)`));
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('storage:info')
  .description('Show persistent storage information')
  .action(async () => {
    try {
      const response = await axios.get(`${API_URL}/storage/info`);
      const info = response.data;

      console.log(chalk.bold('\n📁 Persistent Storage Info:\n'));
      console.log(chalk.gray(`   Directory: ${info.storageDir}`));
      console.log(chalk.gray(`   Enabled: ${info.enabled ? chalk.green('Yes') : chalk.red('No')}`));
      console.log(chalk.gray(`   Files: ${info.fileCount}`));
      console.log(chalk.gray(`   Total Size: ${(info.totalSize / 1024).toFixed(1)} KB\n`));
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('import <file>')
  .description('Import a resource file into persistent storage')
  .option('--name <filename>', 'Custom filename in storage (optional)')
  .action(async (file, options) => {
    try {
      if (!fs.existsSync(file)) {
        console.error(chalk.red(`Error: File not found: ${file}`));
        process.exit(1);
      }

      const content = fs.readFileSync(file, 'utf8');
      let resources: any;

      // Parse based on extension
      const ext = path.extname(file).toLowerCase();
      if (ext === '.json') {
        resources = JSON.parse(content);
      } else if (ext === '.yaml' || ext === '.yml') {
        resources = yaml.load(content);
      } else {
        console.error(chalk.red(`Error: Unsupported file format: ${ext}`));
        console.log(chalk.gray('Supported formats: .json, .yaml, .yml'));
        process.exit(1);
      }

      const filename = options.name || path.basename(file);

      const response = await axios.post(`${API_URL}/storage/import`, {
        filename,
        resources: Array.isArray(resources) ? resources : [resources],
      });

      console.log(chalk.green(`✓ Imported ${response.data.count} resource(s) to ${filename}`));

      if (response.data.resources) {
        response.data.resources.forEach((r: any) => {
          console.log(chalk.gray(`  - ${r.kind}/${r.metadata?.name}`));
        });
      }
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('export <kind> <name>')
  .description('Export a resource from the server to a file')
  .option('-n, --namespace <namespace>', 'Namespace', 'default')
  .option('-o, --output <file>', 'Output file (default: <kind>-<name>.json)')
  .option('--format <format>', 'Output format (json|yaml)', 'json')
  .action(async (kind, name, options) => {
    try {
      // Construct URL to get the resource
      let url = '';
      const ns = options.namespace;

      if (kind === 'pod' || kind === 'pods') {
        url = `${API_URL}/v1/namespaces/${ns}/pods/${name}`;
      } else if (kind === 'deployment' || kind === 'deployments') {
        url = `${API_URL}/apis/apps/v1/namespaces/${ns}/deployments/${name}`;
      } else if (kind === 'service' || kind === 'services') {
        url = `${API_URL}/v1/namespaces/${ns}/services/${name}`;
      } else if (kind === 'namespace' || kind === 'namespaces') {
        url = `${API_URL}/v1/namespaces/${name}`;
      } else if (kind === 'node' || kind === 'nodes') {
        url = `${API_URL}/v1/nodes/${name}`;
      } else {
        console.error(chalk.red(`Error: Unsupported resource kind: ${kind}`));
        process.exit(1);
      }

      const response = await axios.get(url);
      const resource = response.data;

      // Clean up managed fields and status for cleaner export
      if (resource.metadata) {
        delete resource.metadata.managedFields;
        delete resource.metadata.uid;
        delete resource.metadata.resourceVersion;
        delete resource.metadata.creationTimestamp;
        delete resource.metadata.selfLink;
      }
      delete resource.status;

      const outputFile =
        options.output || `${kind.toLowerCase()}-${name}.${options.format}`;

      const content =
        options.format === 'yaml'
          ? yaml.dump(resource)
          : JSON.stringify(resource, null, 2);

      fs.writeFileSync(outputFile, content);
      console.log(chalk.green(`✓ Exported ${kind}/${name} to ${outputFile}`));
    } catch (error: any) {
      if (error.response?.status === 404) {
        console.error(chalk.red(`Error: ${kind} "${name}" not found`));
      } else {
        console.error(chalk.red('Error:'), error.response?.data || error.message);
      }
      process.exit(1);
    }
  });

program
  .command('export-all')
  .description('Export all resources to the persistent storage directory')
  .option('--format <format>', 'Output format (json|yaml)', 'json')
  .action(async (options) => {
    try {
      const response = await axios.post(`${API_URL}/storage/export-all`, {
        format: options.format,
      });

      console.log(chalk.green(`✓ Exported ${response.data.count} resource(s)`));
      console.log(chalk.gray(`   Storage directory: ${response.data.storageDir}`));

      if (response.data.files) {
        console.log(chalk.bold('\nExported files:'));
        response.data.files.forEach((file: string) => {
          console.log(chalk.gray(`  - ${file}`));
        });
      }
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program
  .command('storage:delete <filename>')
  .description('Delete a resource file from persistent storage')
  .action(async (filename) => {
    try {
      await axios.delete(`${API_URL}/storage/files/${filename}`);
      console.log(chalk.green(`✓ Deleted ${filename}`));
    } catch (error: any) {
      console.error(chalk.red('Error:'), error.response?.data || error.message);
      process.exit(1);
    }
  });

program.parse();
