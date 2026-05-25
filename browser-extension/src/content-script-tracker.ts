/**
 * Content script running in ISOLATED world to forward tracking data and proxy fetch.
 * Must be self-contained; no imports (compiled with module: none).
 */
(function (): void {
  const REDIRECT_RULES_STORAGE_KEY = 'urlRedirectRules';

  console.log('[K8s Mock Tracker] Listening for intercepted requests...');
  let trackedCount = 0;
  const LOG_EVERY_N = 20;

  function sendRulesToMainWorld(rules: { id: string; sourcePattern: string; targetUrl: string; protocols: string[] }[]): void {
    window.postMessage({ type: 'k8s-mock-rules', payload: rules }, '*');
  }

  function fetchAndSendRules(): void {
    chrome.runtime.sendMessage({ type: 'getRedirectRules' }, (response: { rules?: unknown[] }) => {
      if (chrome.runtime.lastError) return;
      const rules = response?.rules ?? [];
      sendRulesToMainWorld(rules as { id: string; sourcePattern: string; targetUrl: string; protocols: string[] }[]);
    });
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes[REDIRECT_RULES_STORAGE_KEY]) {
      const rules = changes[REDIRECT_RULES_STORAGE_KEY].newValue ?? [];
      sendRulesToMainWorld(rules);
    }
  });

  fetchAndSendRules();

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || event.data?.type !== 'k8s-mock-get-rules') return;
    fetchAndSendRules();
  });

  interface K8sMockRequestDetail {
    originalUrl: string;
    rewrittenUrl: string;
    method: string;
    timestamp: string;
    status?: number;
    responseBody?: string;
    requestBody?: string;
    durationMs?: number;
  }

  window.addEventListener('k8s-mock-request', (event: Event) => {
    const customEvent = event as CustomEvent<K8sMockRequestDetail>;
    const detail = customEvent.detail;
    trackedCount += 1;
    if (trackedCount % LOG_EVERY_N === 1) {
      console.log('[K8s Mock Tracker] Intercepted:', detail.originalUrl);
    }

    chrome.runtime.sendMessage(
      {
        type: 'trackRequest',
        originalUrl: detail.originalUrl,
        rewrittenUrl: detail.rewrittenUrl,
        method: detail.method,
        status: detail.status,
        responseBody: detail.responseBody,
        requestBody: detail.requestBody,
        durationMs: detail.durationMs,
      },
      () => {
        if (chrome.runtime.lastError) {
          console.warn(
            '[K8s Mock Tracker] Could not send request tracking:',
            chrome.runtime.lastError.message
          );
        }
      }
    );
  });

  // Bridge: main world posts fetch requests here; we proxy via background and post response back.
  // This avoids mixed-content block (HTTPS page cannot fetch http://localhost directly).
  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || event.data?.type !== 'k8s-mock-fetch-request') {
      return;
    }
    const { id, url, method, headers, body } = event.data;
    chrome.runtime.sendMessage(
      { type: 'proxyFetch', url, method, headers: headers || {}, body: body ?? null },
      (response: { status: number; statusText: string; headers: Record<string, string>; body: string; error?: string }) => {
        if (chrome.runtime.lastError) {
          window.postMessage(
            {
              type: 'k8s-mock-fetch-response',
              id,
              error: chrome.runtime.lastError.message,
            },
            '*'
          );
          return;
        }
        window.postMessage(
          {
            type: 'k8s-mock-fetch-response',
            id,
            status: response?.status ?? 0,
            statusText: response?.statusText ?? '',
            headers: response?.headers ?? {},
            body: response?.body ?? '',
            error: response?.error,
          },
          '*'
        );
      }
    );
  });

  console.log('[K8s Mock Tracker] ✅ Tracker ready (tracking + proxy fetch)');
})();
