import type { RedirectRule } from '@/api/types';

export type BridgeResult = Record<string, unknown> & { ok?: boolean; success?: boolean; error?: string; body?: string };

export function extensionBridge(payload: Record<string, unknown>): Promise<BridgeResult> {
  return new Promise((resolve) => {
    const id = `bridge-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const timeout = setTimeout(() => resolve({ error: 'Extension not responding' }), 3000);

    const handler = (event: MessageEvent) => {
      if (
        event.source !== window ||
        event.data?.type !== 'k8s-mock-admin-bridge-response' ||
        event.data?.id !== id
      ) {
        return;
      }
      window.removeEventListener('message', handler);
      clearTimeout(timeout);
      resolve((event.data.result as BridgeResult) ?? { error: 'No result' });
    };
    window.addEventListener('message', handler);
    window.postMessage({ type: 'k8s-mock-admin-bridge', id, payload }, '*');
  });
}

export async function checkExtension(onHeartbeat?: () => Promise<void>): Promise<boolean> {
  const result = await extensionBridge({ type: 'ping' });
  if (result?.ok) {
    if (onHeartbeat) await onHeartbeat();
    return true;
  }
  return false;
}

export async function pushRulesToExtension(rules: RedirectRule[]): Promise<{ ok: boolean; message?: string }> {
  const result = await extensionBridge({ type: 'setRedirectRules', rules });
  if (result?.success) {
    return {
      ok: true,
      message: `Pushed ${rules.length} redirect rule(s) to the extension.\n\nReload your OpenShift/console tab. Response handlers still run on this server once traffic shows as "redirected".`,
    };
  }
  return { ok: false, message: result?.error || 'Could not push rules. Is the extension installed?' };
}

export async function proxyFetchViaExtension(
  url: string,
  method: string,
): Promise<BridgeResult> {
  return extensionBridge({
    type: 'proxyFetch',
    url,
    method,
    headers: { Accept: 'application/json' },
  });
}
