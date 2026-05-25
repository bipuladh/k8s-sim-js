/**
 * Bridges the hosted admin dashboard (localhost:8443/admin) to the extension background.
 */
(function (): void {
  const ADMIN_ORIGINS = ['http://localhost:8443', 'http://127.0.0.1:8443'];

  if (!ADMIN_ORIGINS.some((o) => window.location.origin.startsWith(o))) {
    return;
  }

  console.log('[K8s Mock] Admin bridge active');

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || event.data?.type !== 'k8s-mock-admin-bridge') return;

    const { id, payload } = event.data;

    if (payload?.type === 'ping') {
      window.postMessage(
        { type: 'k8s-mock-admin-bridge-response', id, result: { ok: true } },
        '*',
      );
      return;
    }

    chrome.runtime.sendMessage(payload, (result) => {
      const err = chrome.runtime.lastError;
      window.postMessage(
        {
          type: 'k8s-mock-admin-bridge-response',
          id,
          result: err ? { error: err.message } : result,
        },
        '*',
      );
    });
  });
})();
