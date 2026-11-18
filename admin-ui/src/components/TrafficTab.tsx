import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button, Checkbox, TextInput, Toolbar, ToolbarContent, ToolbarItem } from '@patternfly/react-core';
import type { TrafficEntry } from '@/api/types';
import { isEntryBodyTruncated } from '@/lib/redirect-utils';
import { useClearTrafficMutation, useTrafficQuery } from '@/hooks/useAdminQueries';
import TrafficDrawer from './TrafficDrawer';

type TrafficTabProps = {
  onNavigateToRoutes: () => void;
};

function filterEntries(entries: TrafficEntry[], filter: string) {
  const f = filter.toLowerCase();
  if (!f) return entries;
  return entries.filter((e) => {
    const hay = `${e.method} ${e.path} ${e.originalUrl || ''} ${e.rewrittenUrl || ''}`.toLowerCase();
    return hay.includes(f);
  });
}

export default function TrafficTab({ onNavigateToRoutes }: TrafficTabProps) {
  const [filter, setFilter] = useState('');
  const deferredFilter = useDeferredValue(filter);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const drawerOpen = selectedId !== null;

  const { data: entries = [], refetch, isFetching } = useTrafficQuery(200, {
    refetchInterval: autoRefresh && !drawerOpen ? 2000 : false,
  });

  const filtered = useMemo(() => filterEntries(entries, deferredFilter), [entries, deferredFilter]);
  const clearTraffic = useClearTrafficMutation();

  const parentRef = useRef<HTMLDivElement | null>(null);
  const virtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 72,
    overscan: 8,
  });

  return (
    <div className="traffic-tab">
      <Toolbar className="traffic-tab__toolbar">
        <ToolbarContent>
          <ToolbarItem>
            <Checkbox
              id="traffic-auto-refresh"
              label="Auto-refresh"
              isChecked={autoRefresh}
              onChange={(_e, checked) => setAutoRefresh(checked)}
            />
          </ToolbarItem>
          <ToolbarItem>
            <Button variant="secondary" onClick={() => refetch()} isLoading={isFetching}>
              Refresh
            </Button>
          </ToolbarItem>
          <ToolbarItem>
            <Button
              variant="danger"
              onClick={async () => {
                if (!window.confirm('Clear all traffic logs?')) return;
                await clearTraffic.mutateAsync();
              }}
            >
              Clear
            </Button>
          </ToolbarItem>
          <ToolbarItem>
            <TextInput
              className="traffic-tab__filter"
              type="search"
              placeholder="Filter path, method, URL…"
              value={filter}
              onChange={(_e, v) => setFilter(v)}
            />
          </ToolbarItem>
        </ToolbarContent>
      </Toolbar>

      <p className="admin-page__hint">Click a row to tweak its response JSON and turn it into a handler.</p>

      {filtered.length === 0 ? (
        <div className="admin-page__empty">
          No traffic yet. Use the extension on a page that calls the K8s API, or hit mock endpoints directly.
        </div>
      ) : (
        <div ref={parentRef} className="traffic-tab__list" style={{ height: '70vh', overflow: 'auto' }}>
          <div className="traffic-tab__virtual" style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map((row) => {
              const e = filtered[row.index]!;
              const metaParts: string[] = [];
              if (e.intercepted === false) metaParts.push('passthrough');
              else if (e.rewrittenUrl) metaParts.push('redirected');
              if (isEntryBodyTruncated(e)) metaParts.push('truncated');
              return (
                <div
                  key={e.id}
                  className="traffic-row"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${row.start}px)`,
                  }}
                  onClick={() => setSelectedId(e.id)}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter') setSelectedId(e.id);
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <span className={`admin-page__method admin-page__method--${e.method}`}>{e.method}</span>
                  <span className={`traffic-row__source traffic-row__source--${e.source === 'extension' ? 'ext' : 'srv'}`}>
                    {e.source === 'extension' ? 'ext' : 'srv'}
                  </span>
                  <div>
                    <div className="traffic-row__path">{e.path || e.originalUrl || ''}</div>
                    <div className="traffic-row__meta">
                      {metaParts.length ? `${metaParts.join(' · ')} · ` : ''}
                      {e.status} · {e.durationMs}ms · {new Date(e.timestamp).toLocaleTimeString()}
                    </div>
                  </div>
                  <span className="traffic-row__meta">{e.status >= 400 ? '⚠' : '✓'}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <TrafficDrawer
        trafficId={selectedId}
        isOpen={drawerOpen}
        onClose={() => setSelectedId(null)}
        onSaved={onNavigateToRoutes}
      />
    </div>
  );
}
