/**
 * Background Script - Local Server Mode
 * Tracks intercepted requests, proxies fetch, syncs with admin API.
 */

const LOCAL_SERVER = 'http://localhost:8444';
const MAX_REQUESTS = 200;
const MAX_PROXY_BODY_SIZE = 5 * 1024 * 1024;
const MAX_INGEST_BODY = 512 * 1024;

const REDIRECT_RULES_STORAGE_KEY = 'urlRedirectRules';

interface RedirectRule {
  id: string;
  sourcePattern: string;
  targetUrl: string;
  protocols: ('https' | 'ws')[];
}

interface InterceptedRequest {
  id: string;
  timestamp: string;
  method: string;
  url: string;
  rewrittenUrl: string;
  redirectUrl: string;
  type: string;
  tabId: number;
  tabUrl: string;
  tabTitle: string;
  frameId: number;
  initiator: string;
  status?: number;
  responseBody?: string;
}

interface TrackRequestMessage {
  type: 'trackRequest';
  method: string;
  originalUrl: string;
  rewrittenUrl?: string;
  status?: number;
  responseBody?: string;
  requestBody?: string;
  durationMs?: number;
  intercepted?: boolean;
}

interface ProxyFetchRequest {
  type: 'proxyFetch';
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string | null;
}

console.log('[K8s Mock] Background script loaded - Local Server Mode');
console.log('[K8s Mock] Redirecting to:', LOCAL_SERVER);

let interceptedRequests: InterceptedRequest[] = [];

function truncateForIngest(value?: string): string | undefined {
  if (value == null) return undefined;
  if (value.length <= MAX_INGEST_BODY) return value;
  return value.slice(0, MAX_INGEST_BODY) + '\n… [truncated]';
}

function ingestToServer(entry: {
  method: string;
  path: string;
  status: number;
  durationMs: number;
  originalUrl?: string;
  rewrittenUrl?: string;
  requestBody?: string;
  responseBody?: string;
  tabTitle?: string;
  tabUrl?: string;
  intercepted?: boolean;
}): void {
  fetch(`${LOCAL_SERVER}/api/admin/traffic/ingest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...entry,
      requestBody: truncateForIngest(entry.requestBody),
      responseBody: truncateForIngest(entry.responseBody),
    }),
  }).catch(() => {
    /* server may be down */
  });
}

function pathFromUrl(url: string): string {
  try {
    return new URL(url).pathname + new URL(url).search;
  } catch {
    return url;
  }
}

async function syncRedirectRulesFromServer(): Promise<void> {
  try {
    const res = await fetch(`${LOCAL_SERVER}/api/admin/redirect-rules`);
    if (!res.ok) return;
    const data = (await res.json()) as { rules?: RedirectRule[] };
    if (data.rules?.length) {
      await chrome.storage.local.set({ [REDIRECT_RULES_STORAGE_KEY]: data.rules });
      console.log('[K8s Mock] Loaded', data.rules.length, 'redirect rules from server');
    }
  } catch {
    /* server offline */
  }
}

chrome.runtime.onInstalled.addListener(() => {
  syncRedirectRulesFromServer();
});

chrome.runtime.onStartup.addListener(() => {
  syncRedirectRulesFromServer();
});

chrome.runtime.onMessage.addListener(
  (
    request: { type: string; method?: string; originalUrl?: string; rewrittenUrl?: string; rules?: RedirectRule[] },
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: unknown) => void,
  ) => {
    if (request.type === 'checkServer') {
      fetch(`${LOCAL_SERVER}/api/v1/namespaces`)
        .then((response) => {
          sendResponse({ available: response.ok, url: LOCAL_SERVER });
        })
        .catch(() => {
          sendResponse({ available: false, url: LOCAL_SERVER });
        });
      return true;
    }

    if (request.type === 'ping') {
      sendResponse({ ok: true });
      return true;
    }

    if (request.type === 'getInterceptedRequests') {
      sendResponse({
        requests: interceptedRequests,
        count: interceptedRequests.length,
      });
      return true;
    }

    if (request.type === 'clearInterceptedRequests') {
      interceptedRequests = [];
      sendResponse({ success: true });
      return true;
    }

    if (request.type === 'getRedirectRules') {
      chrome.storage.local.get([REDIRECT_RULES_STORAGE_KEY], (result) => {
        const rules = (result[REDIRECT_RULES_STORAGE_KEY] as RedirectRule[]) ?? [];
        sendResponse({ rules });
      });
      return true;
    }

    if (request.type === 'setRedirectRules') {
      const rules = (request as { type: string; rules: RedirectRule[] }).rules;
      chrome.storage.local.set({ [REDIRECT_RULES_STORAGE_KEY]: rules }, () => {
        sendResponse({ success: true });
        syncRedirectRulesToServer(rules);
      });
      return true;
    }

    if (request.type === 'trackRequest') {
      const req = request as TrackRequestMessage;
      const requestInfo: InterceptedRequest = {
        id: `${Date.now()}-${Math.random()}`,
        timestamp: new Date().toISOString(),
        method: req.method,
        url: req.originalUrl ?? '',
        rewrittenUrl: req.rewrittenUrl ?? '',
        redirectUrl: req.rewrittenUrl ?? '',
        type: 'fetch',
        tabId: sender.tab?.id ?? -1,
        tabUrl: sender.tab?.url ?? 'Unknown',
        tabTitle: sender.tab?.title ?? 'Unknown',
        frameId: sender.frameId ?? 0,
        initiator: sender.origin ?? sender.url ?? 'Unknown',
        status: req.status,
        responseBody: req.responseBody,
      };

      interceptedRequests.unshift(requestInfo);
      if (interceptedRequests.length > MAX_REQUESTS) {
        interceptedRequests = interceptedRequests.slice(0, MAX_REQUESTS);
      }

      const logPath = req.rewrittenUrl
        ? pathFromUrl(req.rewrittenUrl)
        : pathFromUrl(req.originalUrl ?? '');
      ingestToServer({
        method: req.method,
        path: logPath,
        status: req.status ?? 0,
        durationMs: req.durationMs ?? 0,
        originalUrl: req.originalUrl,
        rewrittenUrl: req.rewrittenUrl,
        requestBody: req.requestBody,
        responseBody: req.responseBody,
        tabTitle: requestInfo.tabTitle,
        tabUrl: requestInfo.tabUrl,
        intercepted: req.intercepted,
      });

      sendResponse({ success: true });
      return true;
    }

    if (request.type === 'proxyFetch') {
      const req = request as ProxyFetchRequest;
      const init: RequestInit = {
        method: req.method,
        headers: req.headers,
        body: req.body ?? undefined,
      };
      fetch(req.url, init)
        .then((res) => {
          const headers: Record<string, string> = {};
          res.headers.forEach((value, key) => {
            headers[key] = value;
          });
          return res.text().then((body) => {
            if (body.length > MAX_PROXY_BODY_SIZE) {
              return {
                status: 0,
                statusText: 'Response too large',
                headers: {},
                body: '',
                error: `Response body too large (${(body.length / 1024 / 1024).toFixed(1)}MB). Max ${MAX_PROXY_BODY_SIZE / 1024 / 1024}MB.`,
              };
            }
            return { status: res.status, statusText: res.statusText, headers, body };
          });
        })
        .then(sendResponse)
        .catch((err) => {
          sendResponse({
            status: 0,
            statusText: err?.message || 'Failed to fetch',
            headers: {},
            body: '',
            error: String(err?.message || err),
          });
        });
      return true;
    }
  },
);

function syncRedirectRulesToServer(rules: RedirectRule[]): void {
  fetch(`${LOCAL_SERVER}/api/admin/redirect-rules`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rules }),
  }).catch(() => {});
}

console.log('[K8s Mock] Background script ready');
