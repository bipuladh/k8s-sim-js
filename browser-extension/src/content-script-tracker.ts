/**
 * Content script running in ISOLATED world to forward tracking data and proxy fetch.
 * Must be self-contained; no imports (compiled with module: none).
 */
(function (): void {
  const REDIRECT_RULES_STORAGE_KEY = 'urlRedirectRules';

  console.log('[K8s Mock Tracker] Listening for intercepted requests...');
  let trackedCount = 0;
  const LOG_EVERY_N = 20;
  let extensionInvalidated = false;
  let invalidatedWarned = false;

  function isRuntimeAvailable(): boolean {
    try {
      return Boolean(chrome.runtime?.id);
    } catch {
      return false;
    }
  }

  function safeSendMessage<T>(
    message: unknown,
    callback: (response: T | undefined, error?: string) => void,
  ): void {
    if (extensionInvalidated || !isRuntimeAvailable()) {
      extensionInvalidated = true;
      callback(undefined, 'Extension context invalidated — reload this page after updating the extension');
      return;
    }
    try {
      chrome.runtime.sendMessage(message, (response: T) => {
        const err = chrome.runtime.lastError;
        if (err?.message?.includes('Extension context invalidated')) {
          extensionInvalidated = true;
          if (!invalidatedWarned) {
            invalidatedWarned = true;
            console.warn(
              '[K8s Mock Tracker] Extension was reloaded. Reload this tab to restore redirect and traffic logging.',
            );
          }
          callback(undefined, err.message);
          return;
        }
        if (err) {
          callback(undefined, err.message);
          return;
        }
        callback(response);
      });
    } catch (e) {
      extensionInvalidated = true;
      const msg = (e as Error)?.message || String(e);
      callback(undefined, msg);
    }
  }

  function sendRulesToMainWorld(rules: { id: string; sourcePattern: string; targetUrl: string; protocols: string[] }[]): void {
    window.postMessage({ type: 'k8s-mock-rules', payload: rules }, '*');
  }

  function fetchAndSendRules(): void {
    safeSendMessage<{ rules?: unknown[] }>({ type: 'getRedirectRules' }, (response, error) => {
      if (error) return;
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
    rewrittenUrl?: string;
    method: string;
    timestamp: string;
    status?: number;
    responseBody?: string;
    requestBody?: string;
    durationMs?: number;
    intercepted?: boolean;
  }

  window.addEventListener('k8s-mock-request', (event: Event) => {
    const customEvent = event as CustomEvent<K8sMockRequestDetail>;
    const detail = customEvent.detail;
    trackedCount += 1;
    if (trackedCount % LOG_EVERY_N === 1) {
      console.log('[K8s Mock Tracker] Intercepted:', detail.originalUrl);
    }

    safeSendMessage({ type: 'trackRequest', ...detail }, () => {
      /* fire-and-forget */
    });
  });

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || event.data?.type !== 'k8s-mock-fetch-request') {
      return;
    }
    const { id, url, method, headers, body } = event.data;
    safeSendMessage<{
      status: number;
      statusText: string;
      headers: Record<string, string>;
      body: string;
      error?: string;
    }>(
      { type: 'proxyFetch', url, method, headers: headers || {}, body: body ?? null },
      (response, error) => {
        if (error || !response) {
          window.postMessage(
            {
              type: 'k8s-mock-fetch-response',
              id,
              error: error || 'No response from extension',
            },
            '*',
          );
          return;
        }
        window.postMessage(
          {
            type: 'k8s-mock-fetch-response',
            id,
            status: response.status ?? 0,
            statusText: response.statusText ?? '',
            headers: response.headers ?? {},
            body: response.body ?? '',
            error: response.error,
          },
          '*',
        );
      },
    );
  });

  console.log('[K8s Mock Tracker] ✅ Tracker ready (tracking + proxy fetch)');
})();
