import type {
  EndpointOverride,
  MockAdminSettings,
  RedirectedResponse,
  RedirectRule,
  TrafficEntry,
} from './types';

const API = '/api/admin';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers as Record<string, string>) },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  if (res.status === 204) return null as T;
  return res.json() as Promise<T>;
}

export const adminClient = {
  getSettings: () => request<MockAdminSettings>('/settings'),
  updateSettings: (body: Partial<MockAdminSettings>) =>
    request<MockAdminSettings>('/settings', { method: 'PUT', body: JSON.stringify(body) }),

  listTraffic: (limit = 200) =>
    request<{ entries: TrafficEntry[] }>(`/traffic?limit=${limit}`),
  getTraffic: (id: string) => request<TrafficEntry | { error: string }>(`/traffic/${id}`),
  clearTraffic: () => request<{ ok: boolean }>('/traffic', { method: 'DELETE' }),

  listOverrides: () => request<{ overrides: EndpointOverride[] }>('/overrides'),
  createOverride: (body: {
    method: string;
    pathPattern: string;
    status: number;
    body: unknown;
    headers?: Record<string, string>;
    enabled?: boolean;
    description?: string;
  }) => request<EndpointOverride>('/overrides', { method: 'POST', body: JSON.stringify(body) }),
  updateOverride: (id: string, body: Partial<EndpointOverride>) =>
    request<EndpointOverride>(`/overrides/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteOverride: (id: string) =>
    request<{ ok: boolean }>(`/overrides/${id}`, { method: 'DELETE' }),

  listResponses: () => request<{ responses: RedirectedResponse[] }>('/responses'),
  createResponse: (body: {
    method: string;
    pathPattern: string;
    status: number;
    body: unknown;
    headers?: Record<string, string>;
    enabled?: boolean;
    description?: string;
    originalUrl?: string;
  }) => request<RedirectedResponse>('/responses', { method: 'POST', body: JSON.stringify(body) }),
  updateResponse: (id: string, body: Partial<RedirectedResponse>) =>
    request<RedirectedResponse>(`/responses/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteResponse: (id: string) =>
    request<{ ok: boolean }>(`/responses/${id}`, { method: 'DELETE' }),
  captureResponse: (body: Record<string, unknown>) =>
    request<RedirectedResponse & { error?: string }>('/responses/capture', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listRedirectRules: () => request<{ rules: RedirectRule[] }>('/redirect-rules'),
  replaceRedirectRules: (rules: RedirectRule[]) =>
    request<{ rules: RedirectRule[] }>('/redirect-rules', {
      method: 'PUT',
      body: JSON.stringify({ rules }),
    }),

  extensionHeartbeat: () =>
    request<{ ok: boolean; lastSeen?: string }>('/extension/heartbeat', { method: 'POST' }),

  getClusterStatus: () => request<import('./types').ClusterStatus>('/cluster/status'),

  discoverSchemas: (search?: string) =>
    request<{ items: import('./types').CrdDiscoverItem[]; total: number }>(
      `/schemas/discover${search ? `?search=${encodeURIComponent(search)}` : ''}`,
    ),

  listSchemaRegistry: () =>
    request<{ entries: import('./types').SchemaRegistryEntry[] }>('/schemas/registry'),

  importSchemas: (crdNames: string[]) =>
    request<{ imported: import('./types').SchemaRegistryEntry[] }>('/schemas/import', {
      method: 'POST',
      body: JSON.stringify({ crdNames }),
    }),

  removeSchema: (name: string) =>
    request<{ ok: boolean }>(`/schemas/registry/${encodeURIComponent(name)}`, { method: 'DELETE' }),

  mockSeed: (body: {
    group: string;
    version: string;
    kind: string;
    namespace: string;
    count: number;
    namePrefix?: string;
  }) =>
    request<import('./types').MockSeedResult>('/mock-seed', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  cleanupMockSeed: () => request<{ removed: number }>('/mock-seed', { method: 'DELETE' }),

  listTrafficRouting: () => request<{ rules: import('./types').TrafficRouteRule[] }>('/traffic-routing'),

  replaceTrafficRouting: (rules: import('./types').TrafficRouteRule[]) =>
    request<{ rules: import('./types').TrafficRouteRule[] }>('/traffic-routing', {
      method: 'PUT',
      body: JSON.stringify({ rules }),
    }),

  resetTrafficRouting: () =>
    request<{ rules: import('./types').TrafficRouteRule[] }>('/traffic-routing/reset', {
      method: 'POST',
    }),
};
