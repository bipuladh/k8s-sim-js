import { useEffect, useState } from 'react';
import {
  Button,
  Checkbox,
  Form,
  FormGroup,
  Modal,
  TextInput,
} from '@patternfly/react-core';
import type { RedirectedResponse, RedirectRule } from '@/api/types';
import { mockServerOrigin, suggestRedirectPattern, suggestRedirectPatternForHandler } from '@/lib/redirect-utils';
import { parseJson } from '@/lib/k8s-utils';
import JsonEditor from './JsonEditor';
import K8sToolsPanel from './K8sToolsPanel';

export type ResponseFormState = {
  method: string;
  pathPattern: string;
  status: number;
  description: string;
  bodyText: string;
  enabled: boolean;
  syncRedirect: boolean;
  redirectPattern: string;
};

type ResponseHandlerModalProps = {
  isOpen: boolean;
  editing: RedirectedResponse | null;
  redirectRules: RedirectRule[];
  onClose: () => void;
  onSave: (payload: {
    method: string;
    pathPattern: string;
    status: number;
    description?: string;
    body: unknown;
    enabled: boolean;
    syncRedirect: boolean;
    redirectPattern: string;
  }) => Promise<void>;
};

const defaultBody = `{
  "apiVersion": "v1",
  "kind": "List",
  "items": []
}`;

export default function ResponseHandlerModal({
  isOpen,
  editing,
  redirectRules,
  onClose,
  onSave,
}: ResponseHandlerModalProps) {
  const [form, setForm] = useState<ResponseFormState>({
    method: 'GET',
    pathPattern: '/api/kubernetes/apis/group/v1/plural',
    status: 200,
    description: '',
    bodyText: defaultBody,
    enabled: true,
    syncRedirect: true,
    redirectPattern: '*/api/kubernetes/*',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const pathPattern = editing?.pathPattern || '/api/kubernetes/apis/group/v1/plural';
    setForm({
      method: editing?.method || 'GET',
      pathPattern,
      status: editing?.status ?? 200,
      description: editing?.description || '',
      bodyText: editing ? JSON.stringify(editing.body, null, 2) : defaultBody,
      enabled: editing?.enabled !== false,
      syncRedirect: true,
      redirectPattern: suggestRedirectPatternForHandler(pathPattern, redirectRules),
    });
  }, [isOpen, editing, redirectRules]);

  const onPathChange = (pathPattern: string) => {
    setForm((f) => ({
      ...f,
      pathPattern,
      redirectPattern: suggestRedirectPattern(pathPattern),
    }));
  };

  const onSubmit = async () => {
    const parsed = parseJson(form.bodyText);
    if (!parsed.ok) {
      alert(`Response body must be valid JSON: ${parsed.error}`);
      return;
    }
    setSaving(true);
    try {
      await onSave({
        method: form.method.trim(),
        pathPattern: form.pathPattern.trim(),
        status: form.status,
        description: form.description.trim() || undefined,
        body: parsed.value,
        enabled: form.enabled,
        syncRedirect: form.syncRedirect,
        redirectPattern: form.redirectPattern.trim() || suggestRedirectPattern(form.pathPattern),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      variant="medium"
      isOpen={isOpen}
      onClose={onClose}
      title={editing ? 'Edit mock route' : 'New mock route'}
      actions={[
        <Button key="save" variant="primary" onClick={onSubmit} isLoading={saving}>
          Save
        </Button>,
        <Button key="cancel" variant="link" onClick={onClose}>
          Cancel
        </Button>,
      ]}
    >
      <Form>
        <FormGroup label="Method">
          <TextInput value={form.method} onChange={(_e, v) => setForm((f) => ({ ...f, method: v }))} />
        </FormGroup>
        <FormGroup label="Path pattern">
          <TextInput value={form.pathPattern} onChange={(_e, v) => onPathChange(v)} />
        </FormGroup>
        <FormGroup label="Status">
          <TextInput
            type="number"
            value={String(form.status)}
            onChange={(_e, v) => setForm((f) => ({ ...f, status: parseInt(v, 10) || 200 }))}
          />
        </FormGroup>
        <FormGroup label="Description">
          <TextInput value={form.description} onChange={(_e, v) => setForm((f) => ({ ...f, description: v }))} />
        </FormGroup>
        <FormGroup label="Response body (JSON)">
          <K8sToolsPanel jsonText={form.bodyText} onJsonChange={(bodyText) => setForm((f) => ({ ...f, bodyText }))} />
          <JsonEditor value={form.bodyText} onChange={(bodyText) => setForm((f) => ({ ...f, bodyText }))} height="240px" />
          <Button
            variant="link"
            onClick={() => {
              const p = parseJson(form.bodyText);
              if (p.ok) setForm((f) => ({ ...f, bodyText: JSON.stringify(p.value, null, 2) }));
              else alert(`Invalid JSON: ${p.error}`);
            }}
          >
            Format JSON
          </Button>
        </FormGroup>
        <Checkbox
          id="response-enabled"
          label="Enabled"
          isChecked={form.enabled}
          onChange={(_e, checked) => setForm((f) => ({ ...f, enabled: checked }))}
        />
        <fieldset className="mock-routes-tab__card" style={{ marginTop: '0.75rem' }}>
          <legend className="admin-page__hint">Browser redirect (extension)</legend>
          <Checkbox
            id="sync-redirect"
            label="Create/update redirect rule when saving"
            isChecked={form.syncRedirect}
            onChange={(_e, checked) => setForm((f) => ({ ...f, syncRedirect: checked }))}
          />
          <FormGroup label="Redirect source pattern">
            <TextInput
              value={form.redirectPattern}
              onChange={(_e, v) => setForm((f) => ({ ...f, redirectPattern: v }))}
            />
          </FormGroup>
          <p className="admin-page__hint">Target: {mockServerOrigin()}</p>
        </fieldset>
      </Form>
    </Modal>
  );
}
