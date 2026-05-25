const API = '/api/admin';

async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  if (res.status === 204) return null;
  return res.json();
}

/** Bridge to Chrome extension (content script on this origin). */
function extensionBridge(payload) {
  return new Promise((resolve) => {
    const id = `bridge-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const timeout = setTimeout(() => resolve({ error: 'Extension not responding' }), 3000);

    const handler = (event) => {
      if (event.source !== window || event.data?.type !== 'k8s-mock-admin-bridge-response' || event.data.id !== id) {
        return;
      }
      window.removeEventListener('message', handler);
      clearTimeout(timeout);
      resolve(event.data.result ?? { error: 'No result' });
    };
    window.addEventListener('message', handler);
    window.postMessage({ type: 'k8s-mock-admin-bridge', id, payload }, '*');
  });
}

async function checkExtension() {
  const el = document.getElementById('extensionStatus');
  const result = await extensionBridge({ type: 'ping' });
  if (result?.ok) {
    el.textContent = 'Extension: connected';
    el.className = 'badge badge-ok';
    await api('/extension/heartbeat', { method: 'POST' });
    return true;
  }
  el.textContent = 'Extension: not connected (load extension & reload this tab)';
  el.className = 'badge badge-warn';
  return false;
}

async function pushRulesToExtension(rules) {
  const result = await extensionBridge({ type: 'setRedirectRules', rules });
  if (result?.success) {
    alert(`Pushed ${rules.length} redirect rule(s) to the extension.`);
  } else {
    alert(result?.error || 'Could not push rules. Is the extension installed?');
  }
}

let trafficEntries = [];
let editingOverrideId = null;
let redirectRules = [];

function switchTab(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${name}`));
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => switchTab(tab.dataset.tab));
});

async function loadTraffic() {
  const data = await api('/traffic?limit=200');
  trafficEntries = data.entries || [];
  renderTraffic();
}

function renderTraffic() {
  const filter = (document.getElementById('trafficFilter').value || '').toLowerCase();
  const list = document.getElementById('trafficList');
  const filtered = trafficEntries.filter((e) => {
    if (!filter) return true;
    const hay = `${e.method} ${e.path} ${e.originalUrl || ''} ${e.rewrittenUrl || ''}`.toLowerCase();
    return hay.includes(filter);
  });

  if (filtered.length === 0) {
    list.innerHTML = '<div class="empty">No traffic yet. Use the extension on a page that calls the K8s API, or hit mock endpoints directly.</div>';
    return;
  }

  list.innerHTML = filtered
    .map(
      (e) => `
    <div class="traffic-row" data-id="${e.id}">
      <span class="method method-${e.method}">${e.method}</span>
      <span class="badge ${e.source === 'extension' ? 'source-ext' : 'source-srv'}">${e.source === 'extension' ? 'ext' : 'srv'}</span>
      <div>
        <div class="path">${escapeHtml(e.path || e.originalUrl || '')}</div>
        <div class="meta">${e.status} · ${e.durationMs}ms · ${new Date(e.timestamp).toLocaleTimeString()}</div>
      </div>
      <span class="meta">${e.status >= 400 ? '⚠' : '✓'}</span>
    </div>`,
    )
    .join('');

  list.querySelectorAll('.traffic-row').forEach((row) => {
    row.addEventListener('click', () => showTrafficDetail(row.dataset.id));
  });
}

function showTrafficDetail(id) {
  const e = trafficEntries.find((x) => x.id === id);
  if (!e) return;
  const drawer = document.getElementById('detailDrawer');
  document.getElementById('detailContent').textContent = JSON.stringify(e, null, 2);
  drawer.classList.remove('hidden');
}

document.getElementById('btnCloseDrawer').addEventListener('click', () => {
  document.getElementById('detailDrawer').classList.add('hidden');
});

document.getElementById('trafficFilter').addEventListener('input', renderTraffic);
document.getElementById('btnRefreshTraffic').addEventListener('click', loadTraffic);
document.getElementById('btnClearTraffic').addEventListener('click', async () => {
  if (!confirm('Clear all traffic logs?')) return;
  await api('/traffic', { method: 'DELETE' });
  await loadTraffic();
});

let trafficTimer;
function setupTrafficAutoRefresh() {
  clearInterval(trafficTimer);
  if (document.getElementById('trafficAutoRefresh').checked) {
    trafficTimer = setInterval(loadTraffic, 2000);
  }
}
document.getElementById('trafficAutoRefresh').addEventListener('change', setupTrafficAutoRefresh);

async function loadOverrides() {
  const data = await api('/overrides');
  const list = document.getElementById('overridesList');
  const items = data.overrides || [];
  if (items.length === 0) {
    list.innerHTML = '<div class="empty">No overrides. Add one to return a fixed response for matching paths (supports * wildcards).</div>';
    return;
  }
  list.innerHTML = items
    .map(
      (o) => `
    <div class="card" data-id="${o.id}">
      <h3><span class="method method-${o.method}">${o.method}</span> ${escapeHtml(o.pathPattern)}</h3>
      <div class="meta">Status ${o.status} · ${o.enabled ? 'enabled' : 'disabled'}${o.description ? ' · ' + escapeHtml(o.description) : ''}</div>
      <div class="card-actions">
        <button type="button" class="btn btn-edit" data-id="${o.id}">Edit</button>
        <button type="button" class="btn btn-danger btn-delete-override" data-id="${o.id}">Delete</button>
      </div>
    </div>`,
    )
    .join('');

  list.querySelectorAll('.btn-edit').forEach((btn) => {
    btn.addEventListener('click', () => openOverrideDialog(btn.dataset.id, items));
  });
  list.querySelectorAll('.btn-delete-override').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this override?')) return;
      await api(`/overrides/${btn.dataset.id}`, { method: 'DELETE' });
      await loadOverrides();
    });
  });
}

const overrideDialog = document.getElementById('overrideDialog');
const overrideForm = document.getElementById('overrideForm');

function openOverrideDialog(id, items) {
  editingOverrideId = id || null;
  document.getElementById('overrideDialogTitle').textContent = id ? 'Edit override' : 'New endpoint override';
  const item = id ? items.find((x) => x.id === id) : null;
  overrideForm.method.value = item?.method || 'GET';
  overrideForm.pathPattern.value = item?.pathPattern || '/api/v1/namespaces/default/pods';
  overrideForm.status.value = item?.status ?? 200;
  overrideForm.description.value = item?.description || '';
  overrideForm.body.value = item ? JSON.stringify(item.body, null, 2) : '{\n  "kind": "PodList",\n  "apiVersion": "v1",\n  "items": []\n}';
  overrideForm.enabled.checked = item?.enabled !== false;
  overrideDialog.showModal();
}

document.getElementById('btnNewOverride').addEventListener('click', () => openOverrideDialog(null, []));
document.getElementById('btnCancelOverride').addEventListener('click', () => overrideDialog.close());

overrideForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  let body;
  try {
    body = JSON.parse(overrideForm.body.value);
  } catch {
    alert('Response body must be valid JSON');
    return;
  }
  const payload = {
    method: overrideForm.method.value.trim(),
    pathPattern: overrideForm.pathPattern.value.trim(),
    status: parseInt(overrideForm.status.value, 10),
    description: overrideForm.description.value.trim() || undefined,
    body,
    enabled: overrideForm.enabled.checked,
  };
  if (editingOverrideId) {
    await api(`/overrides/${editingOverrideId}`, { method: 'PUT', body: JSON.stringify(payload) });
  } else {
    await api('/overrides', { method: 'POST', body: JSON.stringify(payload) });
  }
  overrideDialog.close();
  await loadOverrides();
});

async function loadRedirectRules() {
  const data = await api('/redirect-rules');
  redirectRules = data.rules || [];
  renderRedirectRules();
}

function renderRedirectRules() {
  const tbody = document.getElementById('rulesBody');
  tbody.innerHTML = redirectRules
    .map(
      (r, i) => `
    <tr data-index="${i}">
      <td><input class="input rule-source" value="${escapeAttr(r.sourcePattern)}" /></td>
      <td><input class="input rule-target" value="${escapeAttr(r.targetUrl)}" /></td>
      <td><input class="input rule-protocols" value="${escapeAttr((r.protocols || ['https']).join(','))}" placeholder="https,ws" /></td>
      <td><button type="button" class="btn btn-danger btn-remove-rule" data-index="${i}">Remove</button></td>
    </tr>`,
    )
    .join('');

  tbody.querySelectorAll('.btn-remove-rule').forEach((btn) => {
    btn.addEventListener('click', () => {
      redirectRules.splice(parseInt(btn.dataset.index, 10), 1);
      renderRedirectRules();
    });
  });
}

function collectRulesFromTable() {
  const rows = document.querySelectorAll('#rulesBody tr');
  return Array.from(rows).map((row, i) => {
    const existing = redirectRules[i] || {};
    const protocols = row.querySelector('.rule-protocols').value
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p === 'https' || p === 'ws');
    return {
      id: existing.id || `r-${Date.now()}-${i}`,
      sourcePattern: row.querySelector('.rule-source').value.trim(),
      targetUrl: row.querySelector('.rule-target').value.trim(),
      protocols: protocols.length ? protocols : ['https'],
    };
  });
}

document.getElementById('btnNewRule').addEventListener('click', () => {
  redirectRules.push({
    id: `r-${Date.now()}`,
    sourcePattern: '*/apis/*',
    targetUrl: window.location.origin,
    protocols: ['https'],
  });
  renderRedirectRules();
});

document.getElementById('btnSaveRules').addEventListener('click', async () => {
  const rules = collectRulesFromTable();
  const data = await api('/redirect-rules', { method: 'PUT', body: JSON.stringify({ rules }) });
  redirectRules = data.rules;
  renderRedirectRules();
  alert('Redirect rules saved on server.');
});

document.getElementById('btnSyncExtension').addEventListener('click', async () => {
  const data = await api('/redirect-rules');
  await pushRulesToExtension(data.rules || []);
});

document.getElementById('btnSyncExtensionRules').addEventListener('click', async () => {
  const rules = collectRulesFromTable();
  await api('/redirect-rules', { method: 'PUT', body: JSON.stringify({ rules }) });
  await pushRulesToExtension(rules);
});

document.getElementById('btnOcSync').addEventListener('click', async () => {
  const ns = prompt('Namespace to sync (default: default)', 'default');
  if (ns === null) return;
  try {
    const result = await api('/oc/sync', { method: 'POST', body: JSON.stringify({ namespace: ns || 'default' }) });
    alert(result.message + (result.errors?.length ? '\n\nErrors:\n' + result.errors.join('\n') : ''));
  } catch (e) {
    alert('oc sync failed: ' + e.message);
  }
});

function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}
function escapeAttr(s) {
  return String(s).replace(/"/g, '&quot;');
}

async function init() {
  switchTab('traffic');
  await checkExtension();
  setInterval(checkExtension, 10000);
  await loadTraffic();
  await loadOverrides();
  await loadRedirectRules();
  setupTrafficAutoRefresh();
}

init();
