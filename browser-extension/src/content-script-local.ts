/**
 * Content script running in MAIN world (page context).
 * Must be self-contained; no imports (compiled with module: none).
 */
(function (): void {
  const LOG_EVERY_N = 20;
  let fetchCallCount = 0;

  interface RedirectRule {
    id: string;
    sourcePattern: string;
    targetUrl: string;
    protocols: ('https' | 'ws')[];
  }

  interface TrafficDetail {
    originalUrl: string;
    rewrittenUrl?: string;
    method: string;
    timestamp: string;
    status?: number;
    responseBody?: string;
    requestBody?: string;
    durationMs?: number;
    intercepted: boolean;
  }

  let redirectRulesCache: RedirectRule[] | null = null;

  function patternToRegex(p: string): RegExp {
    const parts = p.split('*');
    const escaped = parts.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp('^' + escaped.join('.*') + '$');
  }

  /** Match source pattern against full URL, pathname, or path+query (path-only patterns are common). */
  function urlMatchesPattern(absUrl: string, pattern: string): boolean {
    const p = pattern.trim();
    if (!p) return false;

    let pathname = absUrl;
    let pathWithQuery = absUrl;
    let hostAndPath = absUrl;
    try {
      const u = new URL(absUrl);
      pathname = u.pathname;
      pathWithQuery = u.pathname + u.search;
      hostAndPath = u.host + pathWithQuery;
    } catch {
      /* relative URL */
    }

    const candidates = [absUrl, pathWithQuery, pathname, hostAndPath];
    try {
      const re = patternToRegex(p);
      for (const c of candidates) {
        if (re.test(c)) return true;
      }
    } catch {
      /* fall through */
    }

    for (const c of candidates) {
      if (c.includes(p)) return true;
    }

    if (p.startsWith('/') && !p.includes('*')) {
      return (
        pathname === p ||
        pathWithQuery === p ||
        pathname.startsWith(p + '/') ||
        pathWithQuery.startsWith(p + '?')
      );
    }

    return false;
  }

  function resolveUrl(url: string): string {
    try {
      return new URL(url, window.location.href).href;
    } catch {
      return url;
    }
  }

  /** URLs we always record in admin traffic (even when no redirect rule matches). */
  function isK8sLikeUrl(url: string): boolean {
    const u = resolveUrl(url);
    return (
      /\/api\/kubernetes\//i.test(u) ||
      /\/apis\//i.test(u) ||
      /\/api\/prometheus\//i.test(u) ||
      /\/api\/alertmanager\//i.test(u) ||
      /\/api\/olm\//i.test(u) ||
      /\/metrics(\?|$|\/)/i.test(u) ||
      /\/federate(\?|$)/i.test(u)
    );
  }

  function matchRule(url: string, protocol: 'https' | 'ws'): RedirectRule | null {
    const rules = redirectRulesCache ?? [];
    const abs = resolveUrl(url);
    const urlProtocol = abs.startsWith('wss:') || abs.startsWith('ws:') ? 'ws' : 'https';
    if (urlProtocol !== protocol) return null;
    for (const r of rules) {
      if (!r.protocols || !r.protocols.includes(protocol)) continue;
      if (urlMatchesPattern(abs, r.sourcePattern)) return r;
    }
    return null;
  }

  function rewriteWithRule(url: string, rule: RedirectRule): string {
    try {
      const urlObj = new URL(resolveUrl(url));
      const base = rule.targetUrl.replace(/\/+$/, '');
      return base + (urlObj.pathname || '/') + urlObj.search + urlObj.hash;
    } catch (e) {
      console.error('[K8s Mock] Rewrite error:', e);
      return url;
    }
  }

  function emitTraffic(detail: TrafficDetail): void {
    window.dispatchEvent(new CustomEvent('k8s-mock-request', { detail }));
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

  async function ensureRules(): Promise<void> {
    if (redirectRulesCache === null) await getRulesViaPostMessage();
  }

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.data?.type === 'k8s-mock-rules' && Array.isArray(event.data?.payload)) {
      redirectRulesCache = event.data.payload;
    }
  });

  console.log('[K8s Mock] Installing fetch + XHR interceptors (MAIN world)...');

  const originalFetch = window.fetch;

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

  async function readResponseBody(response: Response): Promise<string> {
    try {
      const text = await response.clone().text();
      if (text.length > 512 * 1024) return text.slice(0, 512 * 1024) + '\n… [truncated]';
      return text;
    } catch {
      return '';
    }
  }

  window.fetch = async function (
    ...args: [RequestInfo | URL, RequestInit?]
  ): Promise<Response> {
    const [resource, config] = args;
    const rawUrl = typeof resource === 'string' ? resource : (resource as Request).url;
    const absUrl = resolveUrl(rawUrl);
    const method = (config?.method as string) || 'GET';

    const shouldLog = ++fetchCallCount % LOG_EVERY_N === 1;
    if (shouldLog) console.log('[K8s Mock] Fetch:', method, absUrl);

    await ensureRules();

    const matchedRule = matchRule(absUrl, 'https');
    if (!matchedRule) {
      if (isK8sLikeUrl(absUrl)) {
        const startedAt = Date.now();
        try {
          const response = await originalFetch.apply(window, args);
          emitTraffic({
            originalUrl: absUrl,
            method,
            timestamp: new Date().toISOString(),
            status: response.status,
            responseBody: await readResponseBody(response),
            requestBody:
              typeof config?.body === 'string'
                ? config.body
                : undefined,
            durationMs: Date.now() - startedAt,
            intercepted: false,
          });
          return response;
        } catch (err) {
          emitTraffic({
            originalUrl: absUrl,
            method,
            timestamp: new Date().toISOString(),
            status: 0,
            durationMs: Date.now() - startedAt,
            intercepted: false,
          });
          throw err;
        }
      }
      if (shouldLog) console.log('[K8s Mock] No rule matched, passing through');
      return originalFetch.apply(window, args);
    }

    const rewrittenUrl = rewriteWithRule(absUrl, matchedRule);
    if (shouldLog) console.log('[K8s Mock] Matched rule -> redirecting', absUrl, '->', rewrittenUrl);

    try {
      const startedAt = Date.now();
      let requestBody: string | undefined;
      if (config?.body != null) {
        if (typeof config.body === 'string') requestBody = config.body;
        else if (config.body instanceof Blob) requestBody = await config.body.text();
        else requestBody = String(config.body);
      }
      const headers = headersToObject(config?.headers);
      const response = await proxyFetch(rewrittenUrl, method, headers, requestBody);

      emitTraffic({
        originalUrl: absUrl,
        rewrittenUrl,
        method,
        timestamp: new Date().toISOString(),
        status: response.status,
        responseBody: await readResponseBody(response),
        requestBody,
        durationMs: Date.now() - startedAt,
        intercepted: true,
      });

      return response;
    } catch (error) {
      console.warn('[K8s Mock] Proxy failed, using original fetch:', (error as Error)?.message ?? error);
      return originalFetch.apply(window, args);
    }
  };

  // XHR — OpenShift Console and many K8s clients use XMLHttpRequest, not fetch.
  interface XhrWithMeta extends XMLHttpRequest {
    _k8sMockMethod?: string;
    _k8sMockUrl?: string;
  }

  const xhrProto = XMLHttpRequest.prototype;
  const origOpen = xhrProto.open;
  const origSend = xhrProto.send;

  xhrProto.open = function (
    this: XhrWithMeta,
    method: string,
    url: string | URL,
    async?: boolean,
    username?: string | null,
    password?: string | null
  ) {
    this._k8sMockMethod = method;
    this._k8sMockUrl = typeof url === 'string' ? url : url.toString();
    return origOpen.call(this, method, url, async ?? true, username, password);
  };

  xhrProto.send = function (this: XhrWithMeta, body?: Document | XMLHttpRequestBodyInit | null) {
    const xhr = this;
    const absUrl = resolveUrl(xhr._k8sMockUrl || '');
    const method = xhr._k8sMockMethod || 'GET';

    void (async () => {
      await ensureRules();
      const matchedRule = matchRule(absUrl, 'https');

      if (!matchedRule) {
        if (isK8sLikeUrl(absUrl)) {
          const startedAt = Date.now();
          xhr.addEventListener(
            'loadend',
            () => {
              let responseBody = '';
              try {
                responseBody = String(xhr.responseText || '');
                if (responseBody.length > 512 * 1024) {
                  responseBody = responseBody.slice(0, 512 * 1024) + '\n… [truncated]';
                }
              } catch {
                responseBody = '';
              }
              emitTraffic({
                originalUrl: absUrl,
                method,
                timestamp: new Date().toISOString(),
                status: xhr.status,
                responseBody,
                requestBody: typeof body === 'string' ? body : undefined,
                durationMs: Date.now() - startedAt,
                intercepted: false,
              });
            },
            { once: true }
          );
        }
        origSend.call(xhr, body);
        return;
      }

      const rewrittenUrl = rewriteWithRule(absUrl, matchedRule);
      const startedAt = Date.now();
      const requestBody = typeof body === 'string' ? body : undefined;

      try {
        const response = await proxyFetch(rewrittenUrl, method, {}, requestBody);
        const text = await response.text();
        const truncated =
          text.length > 512 * 1024 ? text.slice(0, 512 * 1024) + '\n… [truncated]' : text;

        Object.defineProperty(xhr, 'status', { value: response.status, configurable: true });
        Object.defineProperty(xhr, 'statusText', {
          value: response.statusText || '',
          configurable: true,
        });
        Object.defineProperty(xhr, 'responseText', { value: truncated, configurable: true });
        Object.defineProperty(xhr, 'response', { value: truncated, configurable: true });
        Object.defineProperty(xhr, 'readyState', { value: 4, configurable: true });

        emitTraffic({
          originalUrl: absUrl,
          rewrittenUrl,
          method,
          timestamp: new Date().toISOString(),
          status: response.status,
          responseBody: truncated,
          requestBody,
          durationMs: Date.now() - startedAt,
          intercepted: true,
        });

        xhr.dispatchEvent(new Event('readystatechange'));
        xhr.dispatchEvent(new Event('load'));
        xhr.dispatchEvent(new Event('loadend'));
      } catch (error) {
        console.warn('[K8s Mock] XHR proxy failed, using original:', (error as Error)?.message ?? error);
        origSend.call(xhr, body);
      }
    })();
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

  void ensureRules();
  console.log('[K8s Mock] ✅ Fetch + XHR interceptors installed!');
})();
