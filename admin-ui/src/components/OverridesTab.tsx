import { useState } from 'react';
import { Button, Toolbar, ToolbarContent, ToolbarItem } from '@patternfly/react-core';
import type { EndpointOverride } from '@/api/types';
import {
  useCreateOverrideMutation,
  useDeleteOverrideMutation,
  useOverridesQuery,
  useUpdateOverrideMutation,
} from '@/hooks/useAdminQueries';
import OverrideModal from './OverrideModal';

export default function OverridesTab() {
  const { data: overrides = [] } = useOverridesQuery();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EndpointOverride | null>(null);

  const createOverride = useCreateOverrideMutation();
  const updateOverride = useUpdateOverrideMutation();
  const deleteOverride = useDeleteOverrideMutation();

  const onSave = async (payload: {
    method: string;
    pathPattern: string;
    status: number;
    description?: string;
    body: unknown;
    enabled: boolean;
  }) => {
    if (editing) {
      await updateOverride.mutateAsync({ id: editing.id, body: payload });
    } else {
      await createOverride.mutateAsync(payload);
    }
  };

  return (
    <div className="overrides-tab">
      <Toolbar className="overrides-tab__toolbar">
        <ToolbarContent>
          <ToolbarItem>
            <Button
              variant="primary"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              + New override
            </Button>
          </ToolbarItem>
        </ToolbarContent>
      </Toolbar>

      {overrides.length === 0 ? (
        <div className="admin-page__empty">
          No overrides. Add one to return a fixed response for matching paths (supports * wildcards).
        </div>
      ) : (
        overrides.map((o) => (
          <div key={o.id} className="overrides-tab__card">
            <h3>
              <span className={`admin-page__method admin-page__method--${o.method}`}>{o.method}</span> {o.pathPattern}
            </h3>
            <div className="overrides-tab__meta">
              Status {o.status} · {o.enabled ? 'enabled' : 'disabled'}
              {o.description ? ` · ${o.description}` : ''}
            </div>
            <div className="overrides-tab__card-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  setEditing(o);
                  setModalOpen(true);
                }}
              >
                Edit
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  if (!window.confirm('Delete this override?')) return;
                  await deleteOverride.mutateAsync(o.id);
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        ))
      )}

      <OverrideModal isOpen={modalOpen} editing={editing} onClose={() => setModalOpen(false)} onSave={onSave} />
    </div>
  );
}
