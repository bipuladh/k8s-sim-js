import { useEffect, useState } from 'react';
import {
  Button,
  FormSelect,
  FormSelectOption,
  NumberInput,
  TextInput,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
} from '@patternfly/react-core';
import type { MockRouteDestination, TrafficRouteRule } from '@/api/types';
import {
  useReplaceTrafficRoutingMutation,
  useResetTrafficRoutingMutation,
  useTrafficRoutingQuery,
} from '@/hooks/useAdminQueries';

const DESTINATIONS: { value: MockRouteDestination; label: string }[] = [
  { value: 'handler', label: 'Saved handler (JSON)' },
  { value: 'cr-store', label: 'In-memory CR store' },
  { value: 'not-found', label: '404 Not found' },
];

export default function TrafficRoutingTab() {
  const { data: serverRules = [] } = useTrafficRoutingQuery();
  const [rules, setRules] = useState<TrafficRouteRule[]>([]);
  const replace = useReplaceTrafficRoutingMutation();
  const reset = useResetTrafficRoutingMutation();

  useEffect(() => {
    setRules(serverRules);
  }, [serverRules]);

  const updateRule = (index: number, patch: Partial<TrafficRouteRule>) => {
    setRules((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const addRule = () => {
    const now = new Date().toISOString();
    setRules((prev) => [
      ...prev,
      {
        id: `route-${Date.now()}`,
        pathPattern: '/api/kubernetes/*',
        method: '*',
        destination: 'handler',
        priority: 10,
        enabled: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);
  };

  const removeRule = (index: number) => {
    setRules((prev) => prev.filter((_, i) => i !== index));
  };

  const onSave = async () => {
    await replace.mutateAsync(rules);
    alert('Routing rules saved');
  };

  const onReset = async () => {
    if (!confirm('Reset to default routing rules?')) return;
    const saved = await reset.mutateAsync();
    setRules(saved.rules);
  };

  return (
    <div className="traffic-routing-tab">
      <p className="traffic-routing-tab__intro">
        Choose where redirected API traffic is resolved. Higher priority rules match first. Use{' '}
        <strong>In-memory CR store</strong> for imported operator CRs; use <strong>Saved handler</strong>{' '}
        for captured or hand-written JSON.
      </p>

      <Toolbar className="traffic-routing-tab__toolbar">
        <ToolbarContent>
          <ToolbarItem>
            <Button variant="primary" onClick={onSave} isLoading={replace.isPending}>
              Save rules
            </Button>
          </ToolbarItem>
          <ToolbarItem>
            <Button variant="secondary" onClick={addRule}>
              Add rule
            </Button>
          </ToolbarItem>
          <ToolbarItem>
            <Button variant="link" onClick={onReset}>
              Reset defaults
            </Button>
          </ToolbarItem>
        </ToolbarContent>
      </Toolbar>

      <div className="traffic-routing-tab__list">
        {rules.map((rule, index) => (
          <div key={rule.id} className="traffic-routing-tab__row">
            <label className="traffic-routing-tab__check">
              <input
                type="checkbox"
                checked={rule.enabled}
                onChange={(e) => updateRule(index, { enabled: e.target.checked })}
              />
              On
            </label>
            <NumberInput
              value={rule.priority}
              onMinus={() => updateRule(index, { priority: rule.priority - 1 })}
              onPlus={() => updateRule(index, { priority: rule.priority + 1 })}
              onChange={(e) => updateRule(index, { priority: Number(e.currentTarget.value) || 0 })}
              inputName={`priority-${rule.id}`}
              inputAriaLabel="Priority"
            />
            <FormSelect
              value={rule.method}
              onChange={(_e, v) => updateRule(index, { method: v })}
              aria-label="Method"
            >
              {['*', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                <FormSelectOption key={m} value={m} label={m} />
              ))}
            </FormSelect>
            <TextInput
              value={rule.pathPattern}
              onChange={(_e, v) => updateRule(index, { pathPattern: v })}
              aria-label="Path pattern"
              placeholder="/api/kubernetes/apis/*"
            />
            <FormSelect
              value={rule.destination}
              onChange={(_e, v) => updateRule(index, { destination: v as MockRouteDestination })}
              aria-label="Destination"
            >
              {DESTINATIONS.map((d) => (
                <FormSelectOption key={d.value} value={d.value} label={d.label} />
              ))}
            </FormSelect>
            <TextInput
              value={rule.description ?? ''}
              onChange={(_e, v) => updateRule(index, { description: v })}
              aria-label="Description"
              placeholder="Description"
            />
            <Button variant="danger" onClick={() => removeRule(index)}>
              Remove
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
