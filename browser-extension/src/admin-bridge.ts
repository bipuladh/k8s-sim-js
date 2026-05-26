/**
 * Bridges the hosted admin dashboard (localhost:8444/admin) to the extension background.
 */
(function (): void {
  const ADMIN_ORIGINS = ['http://localhost:8444', 'http://127.0.0.1:8444', 'http://localhost:8443', 'http://127.0.0.1:8443'];

  if (!ADMIN_ORIGINS.some((o) => window.location.origin.startsWith(o))) {
    return;
  }

  console.log('[K8s Mock] Admin bridge active');

  function isRuntimeAvailable(): boolean {
    try {
      return Boolean(chrome.runtime?.id);
    } catch {
      return false;
    }
  }

  function safeSendMessage(payload: unknown): Promise<unknown> {
    return new Promise((resolve) => {
      if (!isRuntimeAvailable()) {
        resolve({ error: 'Extension context invalidated — reload this admin tab' });
        return;
      }
      try {
        chrome.runtime.sendMessage(payload, (result) => {
          const err = chrome.runtime.lastError;
          resolve(err ? { error: err.message } : result);
        });
      } catch (e) {
        resolve({ error: (e as Error)?.message || String(e) });
      }
    });
  }

  window.addEventListener('message', async (event: MessageEvent) => {
    if (event.source !== window || event.data?.type !== 'k8s-mock-admin-bridge') return;

    const { id, payload } = event.data;

    if (payload?.type === 'ping') {
      window.postMessage(
        { type: 'k8s-mock-admin-bridge-response', id, result: { ok: true } },
        '*',
      );
      return;
    }

    const result = await safeSendMessage(payload);
    window.postMessage(
      {
        type: 'k8s-mock-admin-bridge-response',
        id,
        result,
      },
      '*',
    );
  });
})();
