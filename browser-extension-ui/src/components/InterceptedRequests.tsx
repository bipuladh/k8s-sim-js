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
  Split,
  SplitItem,
  ExpandableSection,
} from '@patternfly/react-core';
import { Table, Thead, Tr, Th, Tbody, Td } from '@patternfly/react-table';

interface InterceptedRequest {
  id: string;
  timestamp: string;
  method: string;
  url: string;
  redirectUrl: string;
  type: string;
  tabId: number;
  tabUrl: string;
  tabTitle: string;
  frameId: number;
  initiator?: string;
}

interface InterceptedRequestsProps {
  mockServerUrl: string;
}

export const InterceptedRequests: React.FC<InterceptedRequestsProps> = ({ mockServerUrl }) => {
  const [requests, setRequests] = useState<InterceptedRequest[]>([]);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState('2');
  const [filter, setFilter] = useState('');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchRequests();
  }, []);

  useEffect(() => {
    let interval: number;
    if (autoRefresh) {
      interval = window.setInterval(fetchRequests, parseInt(refreshInterval) * 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [autoRefresh, refreshInterval]);

  const fetchRequests = async () => {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'getInterceptedRequests' });
      if (response && response.requests) {
        setRequests(response.requests);
      }
    } catch (error) {
      console.error('Failed to fetch intercepted requests:', error);
    }
  };

  const clearRequests = async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'clearInterceptedRequests' });
      setRequests([]);
    } catch (error) {
      console.error('Failed to clear requests:', error);
    }
  };

  const toggleRow = (id: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };

  const filteredRequests = requests.filter((req) => {
    if (!filter) return true;
    const searchStr = filter.toLowerCase();
    return (
      req.url.toLowerCase().includes(searchStr) ||
      req.method.toLowerCase().includes(searchStr) ||
      req.tabTitle.toLowerCase().includes(searchStr) ||
      req.tabUrl.toLowerCase().includes(searchStr) ||
      req.type.toLowerCase().includes(searchStr)
    );
  });

  const getMethodBadge = (method: string) => {
    const colorMap: { [key: string]: 'blue' | 'green' | 'orange' | 'red' | 'purple' | 'cyan' } = {
      GET: 'blue',
      POST: 'green',
      PUT: 'orange',
      PATCH: 'purple',
      DELETE: 'red',
      OPTIONS: 'cyan',
    };
    return <Badge color={colorMap[method] || 'grey'}>{method}</Badge>;
  };

  const getTypeBadge = (type: string) => {
    return <Badge isRead>{type}</Badge>;
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString();
  };

  const formatUrl = (url: string, maxLength = 60) => {
    if (url.length <= maxLength) return url;
    return url.substring(0, maxLength) + '...';
  };

  return (
    <Card>
      <CardTitle>🔍 Intercepted Requests</CardTitle>
      <CardBody>
        <Toolbar>
          <ToolbarContent>
            <ToolbarItem>
              <Button onClick={fetchRequests}>Refresh</Button>
            </ToolbarItem>
            <ToolbarItem>
              <Button variant="danger" onClick={clearRequests}>Clear</Button>
            </ToolbarItem>
            <ToolbarItem>
              <Switch
                id="auto-refresh-requests"
                label="Auto-refresh"
                isChecked={autoRefresh}
                onChange={(_event, checked) => setAutoRefresh(checked)}
              />
            </ToolbarItem>
            <ToolbarItem>
              <select
                value={refreshInterval}
                onChange={(e) => setRefreshInterval(e.target.value)}
                style={{
                  padding: '4px 8px',
                  border: '1px solid #d2d2d2',
                  borderRadius: '3px',
                }}
              >
                <option value="1">1 second</option>
                <option value="2">2 seconds</option>
                <option value="5">5 seconds</option>
                <option value="10">10 seconds</option>
              </select>
            </ToolbarItem>
            <ToolbarItem variant="separator" />
            <ToolbarItem>
              <TextInput
                type="text"
                placeholder="Filter requests..."
                value={filter}
                onChange={(_event, value) => setFilter(value)}
              />
            </ToolbarItem>
            <ToolbarItem>
              <Badge color="blue">{filteredRequests.length} requests</Badge>
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>

        <div style={{ marginTop: '20px', overflowX: 'auto' }}>
          {filteredRequests.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
              No intercepted requests yet. Navigate to a page with K8s API calls.
            </div>
          ) : (
            <Table variant="compact">
              <Thead>
                <Tr>
                  <Th>Time</Th>
                  <Th>Method</Th>
                  <Th>URL</Th>
                  <Th>Type</Th>
                  <Th>Tab</Th>
                  <Th>Details</Th>
                </Tr>
              </Thead>
              <Tbody>
                {filteredRequests.map((req) => (
                  <React.Fragment key={req.id}>
                    <Tr>
                      <Td>{formatTime(req.timestamp)}</Td>
                      <Td>{getMethodBadge(req.method)}</Td>
                      <Td>
                        <div style={{ maxWidth: '400px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          <strong>{formatUrl(req.url, 60)}</strong>
                        </div>
                      </Td>
                      <Td>{getTypeBadge(req.type)}</Td>
                      <Td>
                        <div style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {req.tabTitle}
                        </div>
                      </Td>
                      <Td>
                        <Button
                          variant="link"
                          onClick={() => toggleRow(req.id)}
                        >
                          {expandedRows.has(req.id) ? 'Hide' : 'Show'}
                        </Button>
                      </Td>
                    </Tr>
                    {expandedRows.has(req.id) && (
                      <Tr>
                        <Td colSpan={6}>
                          <div style={{ padding: '10px', background: '#f5f5f5', borderRadius: '4px' }}>
                            <Split hasGutter>
                              <SplitItem>
                                <strong>Request ID:</strong> {req.id}
                              </SplitItem>
                            </Split>
                            <Split hasGutter style={{ marginTop: '10px' }}>
                              <SplitItem>
                                <strong>Full URL:</strong>
                                <div style={{ wordBreak: 'break-all', marginTop: '5px' }}>
                                  {req.url}
                                </div>
                              </SplitItem>
                            </Split>
                            <Split hasGutter style={{ marginTop: '10px' }}>
                              <SplitItem>
                                <strong>Redirected To:</strong>
                                <div style={{ wordBreak: 'break-all', marginTop: '5px', color: '#0066cc' }}>
                                  {req.redirectUrl}
                                </div>
                              </SplitItem>
                            </Split>
                            <Split hasGutter style={{ marginTop: '10px' }}>
                              <SplitItem isFilled>
                                <strong>Tab URL:</strong>
                                <div style={{ wordBreak: 'break-all', marginTop: '5px' }}>
                                  {req.tabUrl}
                                </div>
                              </SplitItem>
                            </Split>
                            <Split hasGutter style={{ marginTop: '10px' }}>
                              <SplitItem>
                                <strong>Tab ID:</strong> {req.tabId}
                              </SplitItem>
                              <SplitItem>
                                <strong>Frame ID:</strong> {req.frameId}
                              </SplitItem>
                            </Split>
                            {req.initiator && (
                              <Split hasGutter style={{ marginTop: '10px' }}>
                                <SplitItem>
                                  <strong>Initiator:</strong> {req.initiator}
                                </SplitItem>
                              </Split>
                            )}
                          </div>
                        </Td>
                      </Tr>
                    )}
                  </React.Fragment>
                ))}
              </Tbody>
            </Table>
          )}
        </div>
      </CardBody>
    </Card>
  );
};
