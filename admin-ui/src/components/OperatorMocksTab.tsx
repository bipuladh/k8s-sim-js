import { useMemo, useState } from 'react';
import {
  Button,
  FormSelect,
  FormSelectOption,
  Spinner,
  TextInput,
} from '@patternfly/react-core';
import type { CrdDiscoverItem } from '@/api/types';
import {
  useClusterStatusQuery,
  useCrdDiscoverQuery,
  useImportSchemasMutation,
  useMockSeedMutation,
  useReplaceTrafficRoutingMutation,
  useSchemaRegistryQuery,
  useTrafficRoutingQuery,
} from '@/hooks/useAdminQueries';
import { describeOperatorRoutes } from '@/lib/operator-route-utils';
import { mockServerOrigin, upsertRedirectRule } from '@/lib/redirect-utils';

type OperatorMocksTabProps = {
  onNavigateToRoutes?: () => void;
  onNavigateToRouting?: () => void;
};

type RowDraft = { count: number };

export default function OperatorMocksTab({
  onNavigateToRoutes,
  onNavigateToRouting,
}: OperatorMocksTabProps) {
  const [crdsLoaded, setCrdsLoaded] = useState(false);
  const [groupFilter, setGroupFilter] = useState('');
  const [versionFilter, setVersionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [rowDrafts, setRowDrafts] = useState<Record<string, RowDraft>>({});
  const [seedNs, setSeedNs] = useState('default');

  const { data: cluster } = useClusterStatusQuery();
  const {
    data: discover,
    refetch: refetchDiscover,
    isFetching,
    isError,
    error,
  } = useCrdDiscoverQuery(crdsLoaded && Boolean(cluster?.connected));
  const { data: registry = [], refetch: refetchRegistry } = useSchemaRegistryQuery();
  const importSchemas = useImportSchemasMutation();
  const mockSeed = useMockSeedMutation();
  const { data: routingRules = [] } = useTrafficRoutingQuery();
  const replaceRouting = useReplaceTrafficRoutingMutation();

  const allItems = discover?.items ?? [];

  const groups = useMemo(() => {
    const set = new Set(allItems.map((i) => i.group));
    return [...set].sort();
  }, [allItems]);

  const versionsForGroup = useMemo(() => {
    const set = new Set(
      allItems
        .filter((i) => !groupFilter || i.group === groupFilter)
        .map((i) => i.storageVersion),
    );
    return [...set].sort();
  }, [allItems, groupFilter]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (groupFilter && item.group !== groupFilter) return false;
      if (versionFilter && item.storageVersion !== versionFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.kind} ${item.group} ${item.plural}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, groupFilter, versionFilter, search]);

  const getRowCount = (name: string) => rowDrafts[name]?.count ?? 3;

  const setRowCount = (name: string, count: number) => {
    setRowDrafts((prev) => ({ ...prev, [name]: { count: Math.max(1, count) } }));
  };

  const toggle = (name: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const loadCrds = () => {
    setCrdsLoaded(true);
    void refetchDiscover();
  };

  const onImportSelected = async () => {
    if (!selected.size) return;
    await importSchemas.mutateAsync([...selected]);
    await refetchRegistry();
    setSelected(new Set());
    alert(`Imported ${selected.size} CRD(s). Configure seeding below or use Import & seed.`);
  };

  const importAndSeed = async (items: CrdDiscoverItem[]) => {
    for (const item of items) {
      await importSchemas.mutateAsync([item.name]);
      const count = getRowCount(item.name);
      await mockSeed.mutateAsync({
        group: item.group,
        version: item.storageVersion,
        kind: item.kind,
        namespace: seedNs,
        count,
        namePrefix: `mock-${item.plural}-`,
      });
    }
    await refetchRegistry();
  };

  const onImportAndSeedSelected = async () => {
    const items = filteredItems.filter((i) => selected.has(i.name));
    if (!items.length) return;
    try {
      await importAndSeed(items);
      alert(`Imported and seeded ${items.length} kind(s) in namespace ${seedNs}.`);
      setSelected(new Set());
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      alert(`Copied ${label}`);
    } catch {
      prompt(`Copy ${label}:`, text);
    }
  };

  const ensureRoutingRule = async (item: CrdDiscoverItem | (typeof registry)[0]) => {
    const { routingPattern } = describeOperatorRoutes(item);
    const exists = routingRules.some(
      (r) => r.enabled && r.destination === 'cr-store' && r.pathPattern === routingPattern,
    );
    if (exists) return;
    await replaceRouting.mutateAsync([
      ...routingRules,
      {
        id: `route-${item.group}-${item.kind}-${Date.now()}`,
        pathPattern: routingPattern,
        method: '*',
        destination: 'cr-store',
        priority: 60,
        enabled: true,
        description: `CR store: ${item.kind}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
  };

  const addRedirectHint = (item: CrdDiscoverItem | (typeof registry)[0]) => {
    const { redirectPattern, listPath } = describeOperatorRoutes(item);
    sessionStorage.setItem(
      'k8s-mock-pending-redirect',
      JSON.stringify({ redirectPattern, listPath, label: item.kind }),
    );
    onNavigateToRoutes?.();
  };

  const renderRouteHints = (item: CrdDiscoverItem | (typeof registry)[0]) => {
    const { listPath, redirectPattern, routingPattern } = describeOperatorRoutes(item);
    return (
      <div className="operator-mocks-tab__mono">
        <div>List: {listPath}</div>
        <div>Extension redirect: {redirectPattern}</div>
        <div>API routing: {routingPattern} → cr-store</div>
      </div>
    );
  };

  return (
    <div className="operator-mocks-tab">
      <div
        className={
          cluster?.connected
            ? 'operator-mocks-tab__banner operator-mocks-tab__banner--ok'
            : 'operator-mocks-tab__banner operator-mocks-tab__banner--err'
        }
      >
        {cluster?.connected ? (
          <span>
            Cluster connected — <strong>{cluster.user}</strong> @ {cluster.server}
          </span>
        ) : (
          <span>
            Cluster not connected. Run <code>oc login</code> on this machine, then restart the mock
            server. {cluster?.error}
          </span>
        )}
      </div>

      <section className="operator-mocks-tab__card">
        <h2 className="operator-mocks-tab__heading">1. Discover CRDs</h2>
        <p className="operator-mocks-tab__hint">
          Load CRDs once from the cluster, then filter by API group and version. Seeded mocks are
          served from the in-memory store when API routing points matching paths to{' '}
          <strong>cr-store</strong>.
        </p>

        <div className="operator-mocks-tab__actions">
          <Button
            variant="primary"
            onClick={loadCrds}
            isDisabled={!cluster?.connected}
            isLoading={isFetching && crdsLoaded}
          >
            {crdsLoaded ? 'Reload CRDs from cluster' : 'Load CRDs from cluster'}
          </Button>
        </div>

        {isError && (
          <p className="operator-mocks-tab__warn">
            Failed to load CRDs: {error instanceof Error ? error.message : String(error)}
          </p>
        )}

        {crdsLoaded && !isFetching && allItems.length > 0 && (
          <>
            <div className="operator-mocks-tab__filters">
              <label className="operator-mocks-tab__filter-label">
                API group
                <FormSelect
                  value={groupFilter}
                  onChange={(_e, v) => {
                    setGroupFilter(v);
                    setVersionFilter('');
                  }}
                  aria-label="API group"
                >
                  <FormSelectOption value="" label="All groups" />
                  {groups.map((g) => (
                    <FormSelectOption key={g} value={g} label={g} />
                  ))}
                </FormSelect>
              </label>
              <label className="operator-mocks-tab__filter-label">
                API version
                <FormSelect
                  value={versionFilter}
                  onChange={(_e, v) => setVersionFilter(v)}
                  aria-label="API version"
                  isDisabled={!groupFilter}
                >
                  <FormSelectOption value="" label="All versions" />
                  {versionsForGroup.map((v) => (
                    <FormSelectOption key={v} value={v} label={v} />
                  ))}
                </FormSelect>
              </label>
              <label className="operator-mocks-tab__filter-label">
                Search kinds
                <TextInput
                  value={search}
                  onChange={(_e, v) => setSearch(v)}
                  placeholder="Kind or CRD name…"
                  aria-label="Search"
                />
              </label>
              <label className="operator-mocks-tab__filter-label">
                Seed namespace
                <TextInput
                  value={seedNs}
                  onChange={(_e, v) => setSeedNs(v)}
                  aria-label="Namespace"
                />
              </label>
            </div>

            <p className="operator-mocks-tab__hint">
              {filteredItems.length} kind(s) shown · {selected.size} selected
            </p>

            <div className="operator-mocks-tab__table-wrap">
              <table className="operator-mocks-tab__table">
                <thead>
                  <tr>
                    <th />
                    <th>Kind</th>
                    <th>API group</th>
                    <th>Version</th>
                    <th>Plural</th>
                    <th>Mocks</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => (
                    <tr key={item.name}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selected.has(item.name)}
                          disabled={item.imported}
                          onChange={() => toggle(item.name)}
                          aria-label={`Select ${item.kind}`}
                        />
                      </td>
                      <td>
                        <strong>{item.kind}</strong>
                        {!item.hasSchema && (
                          <span className="operator-mocks-tab__warn"> (no schema)</span>
                        )}
                      </td>
                      <td>{item.group}</td>
                      <td>{item.storageVersion}</td>
                      <td>{item.plural}</td>
                      <td>
                        <TextInput
                          className="operator-mocks-tab__count-input"
                          type="number"
                          min={1}
                          value={getRowCount(item.name)}
                          onChange={(_e, v) => setRowCount(item.name, Number(v) || 1)}
                          aria-label={`Mock count for ${item.kind}`}
                          isDisabled={item.imported}
                        />
                      </td>
                      <td>{item.imported ? <span className="operator-mocks-tab__badge">imported</span> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="operator-mocks-tab__actions">
              <Button
                variant="secondary"
                onClick={onImportSelected}
                isDisabled={!selected.size}
                isLoading={importSchemas.isPending}
              >
                Import selected
              </Button>
              <Button
                variant="primary"
                onClick={onImportAndSeedSelected}
                isDisabled={!selected.size}
                isLoading={importSchemas.isPending || mockSeed.isPending}
              >
                Import &amp; seed selected
              </Button>
            </div>
          </>
        )}

        {crdsLoaded && isFetching && (
          <div className="operator-mocks-tab__empty">
            <Spinner size="md" /> Loading CRDs from cluster (this can take a minute on large clusters)…
          </div>
        )}

        {crdsLoaded && !isFetching && allItems.length === 0 && !isError && (
          <p className="operator-mocks-tab__empty">No CRDs returned from the cluster.</p>
        )}
      </section>

      <section className="operator-mocks-tab__card">
        <h2 className="operator-mocks-tab__heading">2. Imported kinds &amp; mock routes</h2>
        <p className="operator-mocks-tab__hint">
          Use these paths on the <strong>Mock routes</strong> tab (extension redirect) and{' '}
          <strong>API routing</strong> tab (cr-store). Copy patterns or open those tabs to configure.
        </p>

        {registry.length === 0 ? (
          <p className="operator-mocks-tab__empty">Import CRDs above to see route hints and seed again.</p>
        ) : (
          registry.map((entry) => {
            const routes = describeOperatorRoutes(entry);
            return (
              <div key={entry.name} className="operator-mocks-tab__imported-row">
                <div className="operator-mocks-tab__imported-meta">
                  <div className="operator-mocks-tab__imported-title">
                    {entry.kind}{' '}
                    <span className="operator-mocks-tab__mono">
                      {entry.group}/{entry.version}
                    </span>
                  </div>
                  {renderRouteHints(entry)}
                </div>
                <div className="operator-mocks-tab__imported-controls">
                  <TextInput
                    className="operator-mocks-tab__count-input"
                    type="number"
                    min={1}
                    defaultValue={3}
                    aria-label="Count"
                    id={`seed-count-${entry.name}`}
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      const el = document.getElementById(
                        `seed-count-${entry.name}`,
                      ) as HTMLInputElement | null;
                      const count = Number(el?.value) || 3;
                      await mockSeed.mutateAsync({
                        group: entry.group,
                        version: entry.version,
                        kind: entry.kind,
                        namespace: seedNs,
                        count,
                        namePrefix: `mock-${entry.plural}-`,
                      });
                      alert(`Seeded ${count} ${entry.kind}(s) in ${seedNs}`);
                    }}
                  >
                    Seed
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => copyText(routes.redirectPattern, 'redirect pattern')}
                  >
                    Copy redirect
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => copyText(routes.routingPattern, 'routing pattern')}
                  >
                    Copy routing
                  </Button>
                  <Button variant="link" size="sm" onClick={() => addRedirectHint(entry)}>
                    Mock routes →
                  </Button>
                  <Button
                    variant="link"
                    size="sm"
                    onClick={async () => {
                      await ensureRoutingRule(entry);
                      onNavigateToRouting?.();
                    }}
                  >
                    API routing →
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
