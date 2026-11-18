import { useEffect, useState } from 'react';
import { Button, Checkbox, TextInput, Toolbar, ToolbarContent, ToolbarItem } from '@patternfly/react-core';
import type { RedirectedResponse, RedirectRule } from '@/api/types';
import { pushRulesToExtension } from '@/bridge/extension';
import {
  mockServerOrigin,
  redirectRulesForHandler,
  suggestRedirectPattern,
  upsertRedirectRule,
} from '@/lib/redirect-utils';
import {
  useCreateResponseMutation,
  useDeleteResponseMutation,
  useRedirectRulesQuery,
  useReplaceRedirectRulesMutation,
  useResponsesQuery,
  useUpdateResponseMutation,
  useUpdateSettingsMutation,
  useSettingsQuery,
} from '@/hooks/useAdminQueries';
import ResponseHandlerModal from './ResponseHandlerModal';

export default function MockRoutesTab() {
  const { data: responses = [], refetch: refetchResponses } = useResponsesQuery();
  const { data: serverRules = [], refetch: refetchRules } = useRedirectRulesQuery();
  const [rules, setRules] = useState<RedirectRule[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RedirectedResponse | null>(null);

  const createResponse = useCreateResponseMutation();
  const updateResponse = useUpdateResponseMutation();
  const deleteResponse = useDeleteResponseMutation();
  const replaceRules = useReplaceRedirectRulesMutation();
  const { data: settings } = useSettingsQuery();
  const updateSettings = useUpdateSettingsMutation();

  useEffect(() => {
    setRules(serverRules);
  }, [serverRules]);

  useEffect(() => {
    const raw = sessionStorage.getItem('k8s-mock-pending-redirect');
    if (!raw) return;
    try {
      const pending = JSON.parse(raw) as {
        redirectPattern: string;
        listPath: string;
        label: string;
      };
      sessionStorage.removeItem('k8s-mock-pending-redirect');
      const target = mockServerOrigin();
      const next = upsertRedirectRule(rules, pending.redirectPattern, target);
      setRules(next);
      alert(
        `Added redirect rule for ${pending.label}. Save rules and push to the extension.\n\nPattern: ${pending.redirectPattern}`,
      );
    } catch {
      /* ignore */
    }
  }, []);

  const saveRules = async (next?: RedirectRule[]) => {
    const payload = next ?? rules;
    const saved = await replaceRules.mutateAsync(payload);
    setRules(saved);
    return saved;
  };

  const onPushExtension = async () => {
    const saved = await saveRules();
    const result = await pushRulesToExtension(saved);
    alert(result.message ?? (result.ok ? 'Pushed' : 'Failed'));
  };

  const onAddRule = () => {
    setRules((r) => [
      ...r,
      {
        id: `r-${Date.now()}`,
        sourcePattern: '*/api/kubernetes/*',
        targetUrl: mockServerOrigin(),
        protocols: ['https'],
      },
    ]);
  };

  const onRemoveRule = (index: number) => {
    setRules((r) => r.filter((_, i) => i !== index));
  };

  const onSaveResponse = async (payload: {
    method: string;
    pathPattern: string;
    status: number;
    description?: string;
    body: unknown;
    enabled: boolean;
    syncRedirect: boolean;
    redirectPattern: string;
  }) => {
    const body = {
      method: payload.method,
      pathPattern: payload.pathPattern,
      status: payload.status,
      description: payload.description,
      body: payload.body,
      enabled: payload.enabled,
    };
    if (editing) {
      await updateResponse.mutateAsync({ id: editing.id, body });
    } else {
      await createResponse.mutateAsync(body);
    }
    let nextRules = rules;
    if (payload.syncRedirect) {
      nextRules = upsertRedirectRule(rules, payload.redirectPattern, mockServerOrigin());
      setRules(nextRules);
      await saveRules(nextRules);
    }
    await refetchResponses();
    await refetchRules();
  };

  const onAddRedirectForHandler = async (pathPattern: string) => {
    const next = upsertRedirectRule(rules, suggestRedirectPattern(pathPattern), mockServerOrigin());
    setRules(next);
    await saveRules(next);
    await refetchResponses();
  };

  return (
    <div className="mock-routes-tab">
      <p className="admin-page__hint">
        A <strong>mock route</strong> is two steps: (1) a <em>redirect rule</em> sends browser traffic to this server,
        (2) a <em>response handler</em> returns your JSON. Both are configured here — use <strong>Push routes → extension</strong>
        after changing redirects, then reload the console tab. State is saved under <code>config/</code> on disk and reloaded on
        server start.
      </p>

      <Toolbar className="mock-routes-tab__toolbar">
        <ToolbarContent>
          <ToolbarItem>
            <Checkbox
              id="auto-capture"
              label="Auto-capture redirected JSON"
              isChecked={settings?.autoCaptureRedirectedResponses !== false}
              onChange={(_e, checked) => {
                updateSettings.mutateAsync({ autoCaptureRedirectedResponses: checked }).catch((e: Error) => alert(e.message));
              }}
            />
          </ToolbarItem>
          <ToolbarItem>
            <Button variant="primary" onClick={() => { setEditing(null); setModalOpen(true); }}>
              + New mock route
            </Button>
          </ToolbarItem>
          <ToolbarItem>
            <Button variant="secondary" onClick={() => saveRules().then(() => alert('Redirect rules saved.'))}>
              Save redirect rules
            </Button>
          </ToolbarItem>
          <ToolbarItem>
            <Button variant="secondary" onClick={onPushExtension}>
              Push routes → extension
            </Button>
          </ToolbarItem>
          <ToolbarItem>
            <Button variant="secondary" onClick={() => { refetchResponses(); refetchRules(); }}>
              Refresh
            </Button>
          </ToolbarItem>
        </ToolbarContent>
      </Toolbar>

      <h2 className="mock-routes-tab__heading">
        Response handlers <span className="mock-routes-tab__sub">(mock server)</span>
      </h2>

      {responses.length === 0 ? (
        <div className="admin-page__empty">
          No mock routes yet. Capture from <strong>Traffic</strong>, or click <strong>+ New mock route</strong>.
        </div>
      ) : (
        responses.map((r) => {
          const matching = redirectRulesForHandler(r.pathPattern, rules);
          return (
            <div key={r.id} className="mock-routes-tab__card">
              <h3>
                <span className={`admin-page__method admin-page__method--${r.method}`}>{r.method}</span> {r.pathPattern}
              </h3>
              <div className="mock-routes-tab__meta">
                Status {r.status} · {r.source} · {r.enabled ? 'enabled' : 'disabled'}
                {r.description ? ` · ${r.description}` : ''}
              </div>
              <div
                className={`mock-routes-tab__route-status ${matching.length ? 'mock-routes-tab__route-status--ok' : 'mock-routes-tab__route-status--warn'}`}
              >
                {matching.length
                  ? `Redirect: ${matching.map((m) => m.sourcePattern).join(', ')}`
                  : 'No redirect rule — browser will not reach this handler'}
              </div>
              <div className="mock-routes-tab__card-actions">
                {matching.length === 0 && (
                  <Button variant="secondary" onClick={() => onAddRedirectForHandler(r.pathPattern)}>
                    Add redirect rule
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEditing(r);
                    setModalOpen(true);
                  }}
                >
                  Edit
                </Button>
                <Button
                  variant="danger"
                  onClick={async () => {
                    if (!window.confirm('Delete this handler?')) return;
                    await deleteResponse.mutateAsync(r.id);
                  }}
                >
                  Delete
                </Button>
              </div>
            </div>
          );
        })
      )}

      <h2 className="mock-routes-tab__heading">
        Browser redirect rules <span className="mock-routes-tab__sub">(extension)</span>
      </h2>
      <p className="admin-page__hint">Match console URLs (e.g. <code>*/api/kubernetes/*</code>) → {mockServerOrigin()}</p>
      <Toolbar className="mock-routes-tab__toolbar">
        <ToolbarContent>
          <ToolbarItem>
            <Button variant="secondary" onClick={onAddRule}>
              + Add redirect rule
            </Button>
          </ToolbarItem>
        </ToolbarContent>
      </Toolbar>

      <table className="mock-routes-tab__table">
        <thead>
          <tr>
            <th>Source pattern</th>
            <th>Target URL</th>
            <th>Protocols</th>
            <th scope="col"><span className="pf-v5-u-screen-reader">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rules.map((rule, index) => (
            <tr key={rule.id}>
              <td>
                <TextInput
                  aria-label="Source pattern"
                  value={rule.sourcePattern}
                  onChange={(_e, v) =>
                    setRules((rows) => rows.map((r, i) => (i === index ? { ...r, sourcePattern: v } : r)))
                  }
                />
              </td>
              <td>
                <TextInput
                  aria-label="Target URL"
                  value={rule.targetUrl}
                  onChange={(_e, v) =>
                    setRules((rows) => rows.map((r, i) => (i === index ? { ...r, targetUrl: v } : r)))
                  }
                />
              </td>
              <td>
                <TextInput
                  aria-label="Protocols"
                  value={(rule.protocols || ['https']).join(',')}
                  placeholder="https,ws"
                  onChange={(_e, v) => {
                    const protocols = v
                      .split(',')
                      .map((p) => p.trim())
                      .filter((p): p is 'https' | 'ws' => p === 'https' || p === 'ws');
                    setRules((rows) =>
                      rows.map((r, i) =>
                        i === index ? { ...r, protocols: protocols.length ? protocols : ['https'] } : r,
                      ),
                    );
                  }}
                />
              </td>
              <td>
                <Button variant="danger" onClick={() => onRemoveRule(index)}>
                  Remove
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ResponseHandlerModal
        isOpen={modalOpen}
        editing={editing}
        redirectRules={rules}
        onClose={() => setModalOpen(false)}
        onSave={onSaveResponse}
      />
    </div>
  );
}
