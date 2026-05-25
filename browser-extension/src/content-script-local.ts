/**
 * Content script running in MAIN world (page context).
 * Must be self-contained; no imports (compiled with module: none).
 */
(function (): void {
  const LOCAL_SERVER = 'http://localhost:8443';
  const LOG_EVERY_N = 20;
  let fetchCallCount = 0;

  interface RedirectRule {
    id: string;
    sourcePattern: string;
    targetUrl: string;
    protocols: ('https' | 'ws')[];
  }

  let redirectRulesCache: RedirectRule[] | null = null;

  function patternToRegex(p: string): RegExp {
    const parts = p.split('*');
    const escaped = parts.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp('^' + escaped.join('.*') + '$');
  }

  function matchRule(url: string, protocol: 'https' | 'ws'): RedirectRule | null {
    const rules = redirectRulesCache ?? [];
    const urlProtocol = url.startsWith('wss:') || url.startsWith('ws:') ? 'ws' : 'https';
    if (urlProtocol !== protocol) return null;
    for (const r of rules) {
      if (!r.protocols || !r.protocols.includes(protocol)) continue;
      try {
        const re = patternToRegex(r.sourcePattern);
        if (re.test(url)) return r;
      } catch {
        if (url.startsWith(r.sourcePattern)) return r;
      }
    }
    return null;
  }

  function rewriteWithRule(url: string, rule: RedirectRule): string {
    try {
      const urlObj = new URL(url, window.location.origin);
      const base = rule.targetUrl.replace(/\/+$/, '');
      return base + (urlObj.pathname || '/') + urlObj.search + urlObj.hash;
    } catch (e) {
      console.error('[K8s Mock] Rewrite error:', e);
      return url;
    }
  }

  function getRulesViaPostMessage(): Promise<RedirectRule[]> {
    return new Promise((resolve) => {
      const handler = (event: MessageEvent) => {
        if (event.data?.type !== 'k8s-mock-rules') return;
        window.removeEventListener('message', handler);
        const rules = event.data?.payload ?? [];
        redirectRulesCache = Array.isArray(rules) ? rules : [];
        resolve(redirectRulesCache);
      };
      window.addEventListener('message', handler);
      window.postMessage({ type: 'k8s-mock-get-rules' }, '*');
      setTimeout(() => {
        window.removeEventListener('message', handler);
        if (redirectRulesCache === null) redirectRulesCache = [];
        resolve(redirectRulesCache);
      }, 500);
    });
  }

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.data?.type === 'k8s-mock-rules' && Array.isArray(event.data?.payload)) {
      redirectRulesCache = event.data.payload;
    }
  });

  console.log('[K8s Mock] Installing fetch interceptor (MAIN world)...');

  const originalFetch = window.fetch;

  /** Turn config.headers into a plain object (for postMessage). */
  function headersToObject(headers: HeadersInit | undefined): Record<string, string> {
    if (!headers) return {};
    if (headers instanceof Headers) {
      const o: Record<string, string> = {};
      headers.forEach((v, k) => {
        o[k] = v;
      });
      return o;
    }
    if (Array.isArray(headers)) {
      return Object.fromEntries(headers as [string, string][]);
    }
    return headers as Record<string, string>;
  }

  /**
   * Proxy fetch via extension background to avoid mixed-content block.
   * (HTTPS page cannot fetch http://localhost; extension background can.)
   */
  function proxyFetch(
    rewrittenUrl: string,
    method: string,
    headers: Record<string, string>,
    body: string | undefined
  ): Promise<Response> {
    return new Promise((resolve, reject) => {
      const id = 'k8s-mock-' + Date.now() + '-' + Math.random().toString(36).slice(2);
      const handler = (event: MessageEvent) => {
        if (event.data?.type !== 'k8s-mock-fetch-response' || event.data.id !== id) return;
        window.removeEventListener('message', handler);
        if (event.data.error) {
          reject(new TypeError(event.data.error));
          return;
        }
        resolve(
          new Response(event.data.body, {
            status: event.data.status,
            statusText: event.data.statusText || undefined,
            headers: event.data.headers || {},
          })
        );
      };
      window.addEventListener('message', handler);
      window.postMessage(
        {
          type: 'k8s-mock-fetch-request',
          id,
          url: rewrittenUrl,
          method,
          headers,
          body,
        },
        '*'
      );
    });
  }

  window.fetch = async function (
    ...args: [RequestInfo | URL, RequestInit?]
  ): Promise<Response> {
    const [resource, config] = args;
    const url = typeof resource === 'string' ? resource : (resource as Request).url;
    const method = (config?.method as string) || 'GET';

    const shouldLog = ++fetchCallCount % LOG_EVERY_N === 1;
    if (shouldLog) console.log('[K8s Mock] Fetch:', method, url);

    // Load redirect rules if not cached
    if (redirectRulesCache === null) await getRulesViaPostMessage();

    // Only intercept if there's a matching redirect rule
    const matchedRule = matchRule(url, 'https');
    if (!matchedRule) {
      if (shouldLog) console.log('[K8s Mock] No rule matched, passing through');
      return originalFetch.apply(window, args);
    }

    // Rewrite URL using the matched rule
    const rewrittenUrl = rewriteWithRule(url, matchedRule);

    if (shouldLog) console.log('[K8s Mock] Matched rule -> redirecting');

    try {
      if (shouldLog) console.log('[K8s Mock] Rewriting:', url, '->', rewrittenUrl);

      const startedAt = Date.now();
      let requestBody: string | undefined;
      if (config?.body != null) {
        if (typeof config.body === 'string') requestBody = config.body;
        else if (config.body instanceof Blob) requestBody = await config.body.text();
        else requestBody = String(config.body);
      }
      const headers = headersToObject(config?.headers);
      const response = await proxyFetch(rewrittenUrl, method, headers, requestBody);

      let responseBody = '';
      try {
        responseBody = await response.clone().text();
        if (responseBody.length > 16384) {
          responseBody = responseBody.slice(0, 16384) + '\n… [truncated]';
        }
      } catch {
        responseBody = '';
      }

      window.dispatchEvent(
        new CustomEvent('k8s-mock-request', {
          detail: {
            originalUrl: url,
            rewrittenUrl,
            method,
            timestamp: new Date().toISOString(),
            status: response.status,
            responseBody,
            requestBody,
            durationMs: Date.now() - startedAt,
          },
        })
      );

      if (shouldLog) console.log('[K8s Mock] Success');
      return response;
    } catch (error) {
      console.warn('[K8s Mock] Proxy failed, using original fetch:', (error as Error)?.message ?? error);
      return originalFetch.apply(window, args);
    }
  };

  const OriginalWebSocket = window.WebSocket;
  const WebSocketWrapper = function (url: string | URL, protocols?: string | string[]) {
    const urlStr = typeof url === 'string' ? url : url.toString();
    const rule = redirectRulesCache !== null ? matchRule(urlStr, 'ws') : null;
    const targetUrl = rule ? rewriteWithRule(urlStr, rule) : urlStr;
    return new OriginalWebSocket(targetUrl, protocols);
  };
  Object.defineProperty(WebSocketWrapper, 'CONNECTING', { value: OriginalWebSocket.CONNECTING });
  Object.defineProperty(WebSocketWrapper, 'OPEN', { value: OriginalWebSocket.OPEN });
  Object.defineProperty(WebSocketWrapper, 'CLOSING', { value: OriginalWebSocket.CLOSING });
  Object.defineProperty(WebSocketWrapper, 'CLOSED', { value: OriginalWebSocket.CLOSED });
  window.WebSocket = WebSocketWrapper as unknown as typeof WebSocket;

  console.log('[K8s Mock] ✅ Fetch interceptor installed!');
})();
