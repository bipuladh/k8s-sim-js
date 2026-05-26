export interface TrafficEntry {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  query?: string;
  status: number;
  durationMs: number;
  requestHeaders?: Record<string, string>;
  requestBody?: string;
  responseHeaders?: Record<string, string>;
  responseBody?: string;
  /** True when responseBody was cut to fit storage limits */
  responseBodyTruncated?: boolean;
  source: 'server' | 'extension';
  originalUrl?: string;
  rewrittenUrl?: string;
  tabTitle?: string;
  tabUrl?: string;
  /** false = observed on page but not redirected to mock server */
  intercepted?: boolean;
}

export interface RedirectedResponse {
  id: string;
  method: string;
  pathPattern: string;
  status: number;
  headers?: Record<string, string>;
  body: unknown;
  enabled: boolean;
  source: 'manual' | 'traffic' | 'auto';
  description?: string;
  originalUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EndpointOverride {
  id: string;
  method: string;
  pathPattern: string;
  status: number;
  headers?: Record<string, string>;
  body: unknown;
  enabled: boolean;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RedirectRule {
  id: string;
  sourcePattern: string;
  targetUrl: string;
  protocols: ('https' | 'ws')[];
}

export interface AdminConfig {
  mockServerUrl: string;
  extensionLastSeen?: string;
}
