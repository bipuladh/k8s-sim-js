import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Drawer,
  DrawerActions,
  DrawerCloseButton,
  DrawerContent,
  DrawerContentBody,
  DrawerHead,
  DrawerPanelContent,
  Form,
  FormGroup,
  TextInput,
} from '@patternfly/react-core';
import { proxyFetchViaExtension } from '@/bridge/extension';
import { isTruncated, parseJson } from '@/lib/k8s-utils';
import {
  handlerPathFromEntry,
  isEntryBodyTruncated,
  mockServerOrigin,
  responseJsonForEditor,
  suggestRedirectPattern,
  upsertRedirectRule,
} from '@/lib/redirect-utils';
import {
  useCaptureResponseMutation,
  useRedirectRulesQuery,
  useReplaceRedirectRulesMutation,
  useTrafficEntryQuery,
} from '@/hooks/useAdminQueries';
import JsonEditor from './JsonEditor';
import K8sToolsPanel from './K8sToolsPanel';

type TrafficDrawerProps = {
  trafficId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
};

export default function TrafficDrawer({ trafficId, isOpen, onClose, onSaved }: TrafficDrawerProps) {
  const { data: entry } = useTrafficEntryQuery(trafficId);
  const capture = useCaptureResponseMutation();
  const { data: rules = [] } = useRedirectRulesQuery();
  const replaceRules = useReplaceRedirectRulesMutation();

  const [method, setMethod] = useState('GET');
  const [status, setStatus] = useState('200');
  const [pathPattern, setPathPattern] = useState('');
  const [description, setDescription] = useState('');
  const [bodyText, setBodyText] = useState('{}');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);

  useEffect(() => {
    if (!entry) return;
    setMethod(entry.method || 'GET');
    setStatus(String(entry.status ?? 200));
    setPathPattern(handlerPathFromEntry(entry));
    setDescription('');
    setBodyText(responseJsonForEditor(entry));
    setJsonError(null);
  }, [entry]);

  const truncated = entry ? isEntryBodyTruncated(entry) : false;

  const modeLabel = useMemo(() => {
    if (!entry) return '';
    if (entry.intercepted === false) return 'passthrough';
    if (entry.rewrittenUrl) return 'redirected';
    return '';
  }, [entry]);

  const validateJson = (): unknown | null => {
    const raw = bodyText.trim();
    if (!raw) {
      setJsonError('Response body is empty');
      return null;
    }
    const parsed = parseJson(raw);
    if (!parsed.ok) {
      setJsonError(`Invalid JSON: ${parsed.error}`);
      return null;
    }
    setJsonError(null);
    return parsed.value;
  };

  const onFormat = () => {
    const parsed = validateJson();
    if (parsed !== null) {
      setBodyText(JSON.stringify(parsed, null, 2));
    }
  };

  const onFetchFull = async () => {
    if (!entry) return;
    const url = entry.rewrittenUrl || entry.originalUrl;
    if (!url) {
      alert('No URL available to refetch this response.');
      return;
    }
    setFetching(true);
    try {
      const result = await proxyFetchViaExtension(url, entry.method || 'GET');
      if (result.error) {
        alert(`Could not fetch: ${result.error}\n\nReload the console tab if the extension was updated.`);
        return;
      }
      if (!result.body) {
        alert('Empty response from server.');
        return;
      }
      try {
        const parsed = JSON.parse(String(result.body));
        setBodyText(JSON.stringify(parsed, null, 2));
      } catch {
        setBodyText(String(result.body));
      }
    } finally {
      setFetching(false);
    }
  };

  const onSubmit = async () => {
    if (!trafficId) return;
    const parsed = validateJson();
    if (parsed === null) return;
    if (isTruncated(bodyText) && !window.confirm('Response JSON still looks truncated. Save anyway?')) return;
    if (!pathPattern.trim()) {
      alert('Path pattern is required');
      return;
    }
    try {
      const result = await capture.mutateAsync({
        trafficId,
        method: method.trim(),
        pathPattern: pathPattern.trim(),
        status: parseInt(status, 10),
        body: parsed,
        description: description.trim() || undefined,
      });
      if (result.error) {
        alert(result.error);
        return;
      }
      const nextRules = upsertRedirectRule(rules, suggestRedirectPattern(pathPattern), mockServerOrigin());
      await replaceRules.mutateAsync(nextRules);
      onClose();
      onSaved();
      alert(`Mock route saved (handler + redirect rule) for ${result.method} ${result.pathPattern}`);
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const panel = (
    <DrawerPanelContent>
      <DrawerHead>
        <span>Turn traffic into a handler</span>
        <DrawerActions>
          <DrawerCloseButton onClick={onClose} />
        </DrawerActions>
      </DrawerHead>
      <DrawerContentBody>
        {entry && (
          <>
            <p className="admin-page__hint">
              <span className={`admin-page__method admin-page__method--${entry.method}`}>{entry.method}</span>{' '}
              {entry.status} · {entry.durationMs}ms{modeLabel ? ` · ${modeLabel}` : ''}
              <br />
              <code className="admin-page__mono">{entry.originalUrl || pathPattern}</code>
            </p>

            {truncated && (
              <div className="admin-page__banner admin-page__banner--warn">
                <span>
                  Response body was truncated when logged. Fetch the full JSON from the mock/origin URL (requires
                  extension), or paste complete JSON below.
                </span>
                <Button variant="secondary" isLoading={fetching} onClick={onFetchFull}>
                  Fetch full response
                </Button>
              </div>
            )}

            <Form>
              <FormGroup label="Method">
                <TextInput readOnly value={method} />
              </FormGroup>
              <FormGroup label="Status">
                <TextInput type="number" value={status} onChange={(_e, v) => setStatus(v)} />
              </FormGroup>
              <FormGroup label="Path pattern (mock server)">
                <TextInput value={pathPattern} onChange={(_e, v) => setPathPattern(v)} />
              </FormGroup>
              <FormGroup label="Note">
                <TextInput
                  placeholder="e.g. DR policies — empty list for demo"
                  value={description}
                  onChange={(_e, v) => setDescription(v)}
                />
              </FormGroup>
              <FormGroup label="Response JSON">
                <K8sToolsPanel jsonText={bodyText} onJsonChange={setBodyText} />
                <JsonEditor value={bodyText} onChange={setBodyText} height="320px" />
                {jsonError && <p className="admin-page__badge admin-page__badge--warn">{jsonError}</p>}
                <Button variant="link" onClick={onFormat}>
                  Format JSON
                </Button>
              </FormGroup>
              <Button variant="primary" onClick={onSubmit} isLoading={capture.isPending}>
                Save mock route
              </Button>
            </Form>

            <details className="admin-page__hint" style={{ marginTop: '1rem' }}>
              <summary>Raw entry JSON</summary>
              <pre className="admin-page__raw-pre">{JSON.stringify(entry, null, 2)}</pre>
            </details>
          </>
        )}
      </DrawerContentBody>
    </DrawerPanelContent>
  );

  return (
    <div className="admin-page__drawer">
      <Drawer isExpanded={isOpen} isInline={false}>
        <DrawerContent panelContent={panel} />
      </Drawer>
    </div>
  );
}
