import React, { useState, useEffect, useRef } from 'react';
import {
  Card,
  CardBody,
  CardTitle,
  TextInput,
  Button,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
} from '@patternfly/react-core';

interface TerminalPanelProps {
  mockServerUrl: string;
}

interface CommandHistory {
  command: string;
  output: string;
  timestamp: Date;
  success: boolean;
}

export const TerminalPanel: React.FC<TerminalPanelProps> = ({ mockServerUrl }) => {
  const [command, setCommand] = useState('');
  const [history, setHistory] = useState<CommandHistory[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const terminalRef = useRef<HTMLDivElement>(null);

  // Quick commands
  const quickCommands = [
    { label: 'List Pods', cmd: 'get pods --all-namespaces' },
    { label: 'List Nodes', cmd: 'get nodes' },
    { label: 'List Deployments', cmd: 'get deployments -A' },
    { label: 'List CRDs', cmd: 'get crds' },
    { label: 'List Controllers', cmd: 'controller:list' },
    { label: 'List Hooks', cmd: 'hook:list' },
    { label: 'View Logs', cmd: 'logs:list' },
  ];

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [history]);

  const executeCommand = async () => {
    if (!command.trim()) return;

    const timestamp = new Date();
    const cmd = command.trim();
    
    try {
      // Parse command
      const parts = cmd.split(' ');
      const action = parts[0];

      let result = '';
      let success = true;

      // Route to appropriate API endpoint
      if (action === 'get') {
        result = await handleGetCommand(parts.slice(1));
      } else if (action === 'logs:list') {
        result = await handleLogsListCommand();
      } else if (action === 'logs' && parts.length > 1) {
        result = await handleLogsViewCommand(parts[1], parts.slice(2));
      } else if (action === 'controller:list') {
        result = await handleControllerListCommand();
      } else if (action === 'hook:list') {
        result = await handleHookListCommand();
      } else if (action === 'apply' && parts.includes('-f')) {
        const fileIndex = parts.indexOf('-f') + 1;
        result = 'Use the UI to apply YAMLs or use the real CLI tool';
        success = false;
      } else {
        result = `Unknown command: ${action}\n\nAvailable commands:\n` +
                `- get <resource> [--all-namespaces|-A]\n` +
                `- logs:list\n` +
                `- logs <source> [--tail N]\n` +
                `- controller:list\n` +
                `- hook:list`;
        success = false;
      }

      setHistory([...history, { command: cmd, output: result, timestamp, success }]);
    } catch (error: unknown) {
      setHistory([
        ...history,
        {
          command: cmd,
          output: `Error: ${error instanceof Error ? error.message : String(error)}`,
          timestamp,
          success: false,
        },
      ]);
    }

    setCommand('');
    setHistoryIndex(-1);
  };

  const handleGetCommand = async (args: string[]): Promise<string> => {
    const resource = args[0];
    const allNamespaces = args.includes('--all-namespaces') || args.includes('-A');
    
    let endpoint = '';
    switch (resource) {
      case 'pods':
      case 'po':
        endpoint = `${mockServerUrl}/api/v1/pods`;
        break;
      case 'nodes':
        endpoint = `${mockServerUrl}/api/v1/nodes`;
        break;
      case 'namespaces':
      case 'ns':
        endpoint = `${mockServerUrl}/api/v1/namespaces`;
        break;
      case 'deployments':
      case 'deploy':
        endpoint = `${mockServerUrl}/apis/apps/v1/deployments`;
        break;
      case 'services':
      case 'svc':
        endpoint = `${mockServerUrl}/api/v1/services`;
        break;
      case 'crds':
        endpoint = `${mockServerUrl}/apis/apiextensions.k8s.io/v1/customresourcedefinitions`;
        break;
      default:
        return `Unknown resource type: ${resource}`;
    }

    const response = await fetch(endpoint);
    const data = await response.json();
    
    const items = data.items || [];
    if (items.length === 0) {
      return `No ${resource} found`;
    }

    // Format output as table
    let output = `NAME${allNamespaces ? '\t\tNAMESPACE' : ''}\t\tSTATUS\n`;
    output += '─'.repeat(60) + '\n';
    
    items.slice(0, 20).forEach((item: any) => {
      const name = item.metadata?.name || '[no-name]';
      const ns = item.metadata?.namespace || '-';
      const status = item.status?.phase || item.status?.conditions?.[0]?.type || 'Unknown';
      
      output += `${name}${allNamespaces ? `\t${ns}` : ''}\t${status}\n`;
    });

    if (items.length > 20) {
      output += `\n... and ${items.length - 20} more`;
    }

    return output;
  };

  const handleLogsListCommand = async (): Promise<string> => {
    const response = await fetch(`${mockServerUrl}/api/logs/stats`);
    const data = await response.json();
    const stats = data.stats || [];

    let output = 'SOURCE\t\t\tCOUNT\tLAST LOG\n';
    output += '─'.repeat(70) + '\n';

    stats.forEach((stat: any) => {
      const lastLog = stat.lastLog 
        ? new Date(stat.lastLog).toLocaleString()
        : 'Never';
      output += `${stat.source}\t${stat.count}\t${lastLog}\n`;
    });

    return output || 'No log sources found';
  };

  const handleLogsViewCommand = async (source: string, args: string[]): Promise<string> => {
    const tailIndex = args.indexOf('--tail');
    const tail = tailIndex >= 0 ? args[tailIndex + 1] : '10';

    const response = await fetch(`${mockServerUrl}/api/logs/${source}?tail=${tail}`);
    const data = await response.json();
    const logs = data.logs || [];

    let output = `Logs for ${source} (last ${logs.length}):\n\n`;
    logs.forEach((log: any) => {
      const time = new Date(log.timestamp).toLocaleTimeString();
      output += `[${time}] [${log.level.toUpperCase()}] ${log.message}\n`;
    });

    return output || 'No logs found';
  };

  const handleControllerListCommand = async (): Promise<string> => {
    const response = await fetch(`${mockServerUrl}/api/controllers`);
    const data = await response.json();
    const controllers = data.controllers || [];

    let output = 'NAME\t\t\tKIND\t\tINTERVAL\n';
    output += '─'.repeat(60) + '\n';

    controllers.forEach((ctrl: any) => {
      output += `${ctrl.name}\t${ctrl.kind}\t${ctrl.interval}ms\n`;
    });

    return output || 'No controllers registered';
  };

  const handleHookListCommand = async (): Promise<string> => {
    const response = await fetch(`${mockServerUrl}/api/hooks`);
    const data = await response.json();
    const hooks = data.hooks || [];

    let output = 'NAME\t\t\tKIND\t\tPHASE\t\tENABLED\n';
    output += '─'.repeat(70) + '\n';

    hooks.forEach((hook: any) => {
      output += `${hook.name}\t${hook.resourceKind}\t${hook.phase}\t${hook.enabled ? 'Yes' : 'No'}\n`;
    });

    return output || 'No hooks registered';
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      executeCommand();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (historyIndex < history.length - 1) {
        const newIndex = historyIndex + 1;
        setHistoryIndex(newIndex);
        setCommand(history[history.length - 1 - newIndex].command);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex > 0) {
        const newIndex = historyIndex - 1;
        setHistoryIndex(newIndex);
        setCommand(history[history.length - 1 - newIndex].command);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setCommand('');
      }
    }
  };

  return (
    <Card>
      <CardTitle>💻 CLI Terminal</CardTitle>
      <CardBody>
        <Toolbar>
          <ToolbarContent>
            <ToolbarItem style={{ width: '100%' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {quickCommands.map((qc) => (
                  <Button
                    key={qc.label}
                    variant="secondary"
                    size="sm"
                    onClick={() => setCommand(qc.cmd)}
                  >
                    {qc.label}
                  </Button>
                ))}
              </div>
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>

        <div
          ref={terminalRef}
          style={{
            background: '#1e1e1e',
            color: '#d4d4d4',
            fontFamily: 'Consolas, Monaco, monospace',
            fontSize: '13px',
            padding: '16px',
            borderRadius: '4px',
            minHeight: '400px',
            maxHeight: '600px',
            overflow: 'auto',
            marginTop: '16px',
            marginBottom: '16px',
          }}
        >
          {history.map((entry, index) => (
            <div key={index} style={{ marginBottom: '16px' }}>
              <div style={{ color: '#569cd6' }}>
                $ {entry.command}
              </div>
              <div
                style={{
                  color: entry.success ? '#d4d4d4' : '#f48771',
                  whiteSpace: 'pre-wrap',
                  marginTop: '4px',
                }}
              >
                {entry.output}
              </div>
            </div>
          ))}
          {history.length === 0 && (
            <div style={{ color: '#858585' }}>
              Welcome to K8s API Mocker CLI!
              <br />
              Type commands or use quick buttons above.
              <br />
              <br />
              Try: get pods --all-namespaces
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <span style={{ color: '#569cd6', fontFamily: 'monospace' }}>$</span>
          <TextInput
            value={command}
            onChange={(_event, value) => setCommand(value)}
            onKeyDown={handleKeyDown}
            placeholder="Enter command..."
            style={{ fontFamily: 'Consolas, Monaco, monospace' }}
          />
          <Button onClick={executeCommand}>Execute</Button>
        </div>
      </CardBody>
    </Card>
  );
};
