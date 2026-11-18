import { useEffect, useMemo, useState } from 'react';
import { Button, FormSelect, FormSelectOption, TextInput } from '@patternfly/react-core';
import {
  applyStripManagedFields,
  isList,
  listSummary,
  multiplyListItems,
  parseJson,
} from '@/lib/k8s-utils';

type K8sList = { items: unknown[]; kind?: string; apiVersion?: string; metadata?: unknown };

type K8sToolsPanelProps = {
  jsonText: string;
  onJsonChange: (next: string) => void;
  className?: string;
};

export default function K8sToolsPanel({ jsonText, onJsonChange, className }: K8sToolsPanelProps) {
  const [templateIndex, setTemplateIndex] = useState(0);
  const [targetCount, setTargetCount] = useState(10);
  const [stripManaged, setStripManaged] = useState(true);
  const [randomizeNames, setRandomizeNames] = useState(true);

  const parsed = useMemo(() => parseJson(jsonText), [jsonText]);
  const listValue = parsed.ok && isList(parsed.value) ? (parsed.value as K8sList) : null;
  const visible = Boolean(listValue);
  const summary = listValue ? listSummary(listValue) : null;
  const items = listValue?.items ?? [];

  useEffect(() => {
    if (templateIndex >= items.length && items.length > 0) {
      setTemplateIndex(0);
    }
  }, [items.length, templateIndex]);

  if (!visible || !summary) {
    return null;
  }

  const onMultiply = () => {
    if (!parsed.ok) return;
    const result = multiplyListItems(listValue as Parameters<typeof multiplyListItems>[0], {
      count: targetCount,
      templateIndex,
      stripManagedFields: stripManaged,
      randomizeNames,
    });
    if (!result.ok) {
      alert(result.error);
      return;
    }
    onJsonChange(JSON.stringify(result.value, null, 2));
  };

  const onStrip = () => {
    if (!parsed.ok) return;
    const result = applyStripManagedFields(parsed.value);
    if (!result.ok) {
      alert(result.error);
      return;
    }
    onJsonChange(JSON.stringify(result.value, null, 2));
  };

  return (
    <div className={className ?? 'admin-page__k8s-tools'}>
      <p className="admin-page__k8s-tools-title">Kubernetes list tools</p>
      <p className="admin-page__k8s-tools-summary">
        {summary.kind} · {summary.itemCount} item(s)
        {summary.itemKinds.length ? ` · ${summary.itemKinds.join(', ')}` : ''}
      </p>
      <div className="admin-page__k8s-tools-row">
        <FormSelect
          aria-label="Template item"
          value={String(templateIndex)}
          onChange={(_e, v) => setTemplateIndex(parseInt(v, 10))}
        >
          {items.map((it: unknown, i: number) => {
            const label =
              (it as { metadata?: { name?: string }; kind?: string })?.metadata?.name ||
              (it as { kind?: string })?.kind ||
              `item ${i}`;
            return (
              <FormSelectOption key={String(label)} value={String(i)} label={String(label)} />
            );
          })}
        </FormSelect>
        <TextInput
          aria-label="Target count"
          type="number"
          value={String(targetCount)}
          onChange={(_e, v) => setTargetCount(parseInt(v, 10) || 0)}
          style={{ maxWidth: '5rem' }}
        />
        <label className="admin-page__hint">
          <input type="checkbox" checked={stripManaged} onChange={(e) => setStripManaged(e.target.checked)} /> Strip
          managedFields
        </label>
        <label className="admin-page__hint">
          <input type="checkbox" checked={randomizeNames} onChange={(e) => setRandomizeNames(e.target.checked)} />{' '}
          Randomize names
        </label>
      </div>
      <div className="admin-page__k8s-tools-row">
        <Button variant="secondary" onClick={onMultiply}>
          Multiply items
        </Button>
        <Button variant="secondary" onClick={onStrip}>
          Strip managedFields on all
        </Button>
      </div>
    </div>
  );
}
