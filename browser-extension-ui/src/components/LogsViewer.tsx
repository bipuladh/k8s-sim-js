import React, { useState, useEffect, useRef } from 'react';
import {
  Card,
  CardBody,
  CardTitle,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
  Button,
  TextInput,
  Badge,
  Split,
  SplitItem,
} from '@patternfly/react-core';
import { Table, Thead, Tr, Th, Tbody, Td } from '@patternfly/react-table';

interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  source: string;
  message: string;
}

interface LogsViewerProps {
  mockServerUrl: string;
}

export const LogsViewer: React.FC<LogsViewerProps> = ({ mockServerUrl }) => {
  const [sources, setSources] = useState<string[]>([]);
  const [selectedSource, setSelectedSource] = useState<string>('');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filterLevel, setFilterLevel] = useState<string>('all');
  const [tail, setTail] = useState('50');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const intervalRef = useRef<number>();

  useEffect(() => {
    loadSources();
  }, [mockServerUrl]);

  useEffect(() => {
    if (selectedSource) {
      loadLogs();
    }
  }, [selectedSource, filterLevel, tail]);

  useEffect(() => {
    if (autoRefresh && selectedSource) {
      intervalRef.current = window.setInterval(loadLogs, 2000);
    }
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [autoRefresh, selectedSource, filterLevel, tail]);

  const loadSources = async () => {
    try {
      const response = await fetch(`${mockServerUrl}/api/logs/sources`);
      const data = await response.json();
      setSources(data.sources || []);
      if ((data.sources || []).length > 0 && !selectedSource) {
        setSelectedSource((data.sources || [])[0]);
      }
    } catch (error) {
      console.error('Failed to load sources:', error);
    }
  };

  const loadLogs = async () => {
    if (!selectedSource) return;
    
    try {
      const response = await fetch(`${mockServerUrl}/api/logs/${selectedSource}?tail=${tail}`);
      const data = await response.json();
      setLogs(data.logs || []);
    } catch (error) {
      console.error('Failed to load logs:', error);
    }
  };

  const clearLogs = async () => {
    if (!selectedSource) return;
    
    try {
      // Use mock external URL that will be intercepted
      const url = mockServerUrl 
        ? `${mockServerUrl}/api/logs/${selectedSource}`
        : `https://mock-k8s-cluster.local/api/logs/${selectedSource}`;
      
      await fetch(url, {
        method: 'DELETE',
      });
      setLogs([]);
    } catch (error) {
      console.error('Failed to clear logs:', error);
    }
  };

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'error': return 'red';
      case 'warn': return 'orange';
      case 'debug': return 'grey';
      default: return 'blue';
    }
  };

  return (
    <Card>
      <CardTitle>📊 Log Viewer</CardTitle>
      <CardBody>
        <Toolbar>
          <ToolbarContent>
            <ToolbarItem>
              <select
                value={selectedSource}
                onChange={(e) => setSelectedSource(e.target.value)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '4px',
                  border: '1px solid #ccc',
                  width: '250px',
                }}
              >
                <option value="">Select source</option>
                {sources.map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
            </ToolbarItem>
            <ToolbarItem>
              <select
                value={filterLevel}
                onChange={(e) => setFilterLevel(e.target.value)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '4px',
                  border: '1px solid #ccc',
                }}
              >
                <option value="all">All Levels</option>
                <option value="info">Info</option>
                <option value="warn">Warn</option>
                <option value="error">Error</option>
                <option value="debug">Debug</option>
              </select>
            </ToolbarItem>
            <ToolbarItem>
              <TextInput
                type="number"
                value={tail}
                onChange={(_event, value) => setTail(value)}
                placeholder="Tail"
                style={{ width: '80px' }}
              />
            </ToolbarItem>
            <ToolbarItem>
              <Button onClick={loadLogs}>Refresh</Button>
            </ToolbarItem>
            <ToolbarItem>
              <Button variant="secondary" onClick={clearLogs}>
                Clear
              </Button>
            </ToolbarItem>
            <ToolbarItem>
              <Button
                variant={autoRefresh ? 'primary' : 'secondary'}
                onClick={() => setAutoRefresh(!autoRefresh)}
              >
                {autoRefresh ? '⏸ Pause' : '▶️ Auto'}
              </Button>
            </ToolbarItem>
            <ToolbarItem>
              <Badge>{logs.length} entries</Badge>
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>

        <div style={{ marginTop: '20px', maxHeight: '600px', overflow: 'auto' }}>
          <Table variant="compact">
            <Thead>
              <Tr>
                <Th width={20}>Time</Th>
                <Th width={10}>Level</Th>
                <Th>Message</Th>
              </Tr>
            </Thead>
            <Tbody>
              {logs.map((log, index) => (
                <Tr key={index}>
                  <Td>{new Date(log.timestamp).toLocaleTimeString()}</Td>
                  <Td>
                    <Badge color={getLevelColor(log.level)}>
                      {log.level.toUpperCase()}
                    </Badge>
                  </Td>
                  <Td style={{ fontFamily: 'monospace', fontSize: '13px' }}>
                    {log.message}
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
          {logs.length === 0 && (
            <div style={{ padding: '40px', textAlign: 'center', color: '#6a6e73' }}>
              No logs to display. Select a source and wait for activity.
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
};
