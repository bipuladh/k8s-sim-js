import { useEffect, useState } from 'react';
import {
  Button,
  Checkbox,
  Form,
  FormGroup,
  Modal,
  TextInput,
} from '@patternfly/react-core';
import type { EndpointOverride } from '@/api/types';
import { parseJson } from '@/lib/k8s-utils';
import JsonEditor from './JsonEditor';

type OverrideModalProps = {
  isOpen: boolean;
  editing: EndpointOverride | null;
  onClose: () => void;
  onSave: (payload: {
    method: string;
    pathPattern: string;
    status: number;
    description?: string;
    body: unknown;
    enabled: boolean;
  }) => Promise<void>;
};

const defaultBody = `{
  "kind": "PodList",
  "apiVersion": "v1",
  "items": []
}`;

export default function OverrideModal({ isOpen, editing, onClose, onSave }: OverrideModalProps) {
  const [method, setMethod] = useState('GET');
  const [pathPattern, setPathPattern] = useState('/api/v1/namespaces/default/pods');
  const [status, setStatus] = useState(200);
  const [description, setDescription] = useState('');
  const [bodyText, setBodyText] = useState(defaultBody);
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setMethod(editing?.method || 'GET');
    setPathPattern(editing?.pathPattern || '/api/v1/namespaces/default/pods');
    setStatus(editing?.status ?? 200);
    setDescription(editing?.description || '');
    setBodyText(editing ? JSON.stringify(editing.body, null, 2) : defaultBody);
    setEnabled(editing?.enabled !== false);
  }, [isOpen, editing]);

  const onSubmit = async () => {
    const parsed = parseJson(bodyText);
    if (!parsed.ok) {
      alert('Response body must be valid JSON');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        method: method.trim(),
        pathPattern: pathPattern.trim(),
        status,
        description: description.trim() || undefined,
        body: parsed.value,
        enabled,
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
      title={editing ? 'Edit override' : 'New endpoint override'}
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
          <TextInput value={method} onChange={(_e, v) => setMethod(v)} />
        </FormGroup>
        <FormGroup label="Path pattern">
          <TextInput
            placeholder="/api/v1/namespaces/*/pods/*"
            value={pathPattern}
            onChange={(_e, v) => setPathPattern(v)}
          />
        </FormGroup>
        <FormGroup label="Status">
          <TextInput type="number" value={String(status)} onChange={(_e, v) => setStatus(parseInt(v, 10) || 200)} />
        </FormGroup>
        <FormGroup label="Description">
          <TextInput value={description} onChange={(_e, v) => setDescription(v)} />
        </FormGroup>
        <FormGroup label="Response body (JSON)">
          <JsonEditor value={bodyText} onChange={setBodyText} height="240px" />
        </FormGroup>
        <Checkbox id="override-enabled" label="Enabled" isChecked={enabled} onChange={(_e, c) => setEnabled(c)} />
      </Form>
    </Modal>
  );
}
