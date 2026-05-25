import React, { useState, useEffect } from 'react';
import {
  Card,
  CardBody,
  CardTitle,
  Button,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
  TextInput,
  Switch,
  Badge,
} from '@patternfly/react-core';

interface MetricsViewerProps {
  mockServerUrl: string;
}

export const MetricsViewer: React.FC<MetricsViewerProps> = ({ mockServerUrl }) => {
  const [metrics, setMetrics] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshInterval, setRefreshInterval] = useState('15');
  const [filter, setFilter] = useState('');
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  useEffect(() => {
    fetchMetrics();
  }, [mockServerUrl]);

  useEffect(() => {
    let interval: number;
    if (autoRefresh) {
      interval = window.setInterval(fetchMetrics, parseInt(refreshInterval) * 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [autoRefresh, refreshInterval]);

  const fetchMetrics = async () => {
    try {
      const response = await fetch(`${mockServerUrl}/metrics`);
      const text = await response.text();
      setMetrics(text);
      setLastUpdate(new Date());
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('Failed to fetch metrics:', errorMsg);
      setMetrics('# Error fetching metrics\n# ' + errorMsg);
    }
  };

  const getFilteredMetrics = () => {
    if (!filter) return metrics;
    
    const lines = metrics.split('\n');
    return lines
      .filter(line => 
        line.toLowerCase().includes(filter.toLowerCase()) ||
        line.startsWith('#')
      )
      .join('\n');
  };

  const parseMetrics = (text: string) => {
    const lines = text.split('\n');
    const metricCounts = {
      total: 0,
      gauge: 0,
      counter: 0,
      histogram: 0,
    };

    lines.forEach(line => {
      if (line.startsWith('# TYPE')) {
        metricCounts.total++;
        if (line.includes('gauge')) metricCounts.gauge++;
        if (line.includes('counter')) metricCounts.counter++;
        if (line.includes('histogram')) metricCounts.histogram++;
      }
    });

    return metricCounts;
  };

  const stats = parseMetrics(metrics);
  const filteredMetrics = getFilteredMetrics();
  const lineCount = filteredMetrics.split('\n').length;

  return (
    <Card>
      <CardTitle>📈 Prometheus Metrics</CardTitle>
      <CardBody>
        <Toolbar>
          <ToolbarContent>
            <ToolbarItem>
              <Button onClick={fetchMetrics}>Refresh</Button>
            </ToolbarItem>
            <ToolbarItem>
              <Switch
                id="auto-refresh"
                label="Auto-refresh"
                isChecked={autoRefresh}
                onChange={(_event, checked) => setAutoRefresh(checked)}
              />
            </ToolbarItem>
            <ToolbarItem>
              <TextInput
                type="number"
                value={refreshInterval}
                onChange={(_event, value) => setRefreshInterval(value)}
                style={{ width: '80px' }}
                placeholder="Seconds"
                isDisabled={!autoRefresh}
              />
              <span style={{ marginLeft: '8px' }}>seconds</span>
            </ToolbarItem>
            <ToolbarItem style={{ flexGrow: 1 }}>
              <TextInput
                type="text"
                value={filter}
                onChange={(_event, value) => setFilter(value)}
                placeholder="Filter metrics..."
                style={{ maxWidth: '300px' }}
              />
            </ToolbarItem>
            <ToolbarItem>
              <div style={{ display: 'flex', gap: '12px' }}>
                <Badge>{stats.total} metrics</Badge>
                <Badge color="blue">{stats.counter} counters</Badge>
                <Badge color="green">{stats.gauge} gauges</Badge>
                <Badge color="orange">{stats.histogram} histograms</Badge>
              </div>
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>

        {lastUpdate && (
          <div style={{ 
            padding: '12px', 
            background: '#f5f5f5', 
            borderRadius: '4px',
            marginTop: '16px',
            fontSize: '13px',
            color: '#666'
          }}>
            Last updated: {lastUpdate.toLocaleTimeString()} · {lineCount} lines
            {filter && ` · Filtered`}
          </div>
        )}

        <div
          style={{
            marginTop: '16px',
            background: '#1e1e1e',
            color: '#d4d4d4',
            fontFamily: 'Consolas, Monaco, monospace',
            fontSize: '12px',
            padding: '16px',
            borderRadius: '4px',
            maxHeight: '600px',
            overflow: 'auto',
            whiteSpace: 'pre',
          }}
        >
          {filteredMetrics || 'Loading metrics...'}
        </div>

        <div style={{ marginTop: '16px', display: 'flex', gap: '8px' }}>
          <Button
            variant="secondary"
            onClick={() => {
              navigator.clipboard.writeText(filteredMetrics);
            }}
          >
            📋 Copy to Clipboard
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              const blob = new Blob([filteredMetrics], { type: 'text/plain' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `metrics-${Date.now()}.txt`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            💾 Download
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              window.open(`${mockServerUrl}/metrics`, '_blank');
            }}
          >
            🔗 Open in New Tab
          </Button>
        </div>
      </CardBody>
    </Card>
  );
};
