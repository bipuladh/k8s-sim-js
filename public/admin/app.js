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
    alert(
      `Pushed ${rules.length} redirect rule(s) to the extension.\n\nReload your OpenShift/console tab. Response handlers still run on this server once traffic shows as "redirected".`,
    );
  } else {
    alert(result?.error || 'Could not push rules. Is the extension installed?');
  }
}

let trafficEntries = [];
let selectedTrafficId = null;
let editingOverrideId = null;
let editingResponseId = null;
let responseHandlersCache = [];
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
      <span class="meta">${e.intercepted === false ? 'passthrough' : e.rewrittenUrl ? 'redirected' : ''}${isEntryBodyTruncated(e) ? ' · truncated' : ''}</span>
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

function handlerPathFromEntry(e) {
  if (e.rewrittenUrl) {
    try {
      return new URL(e.rewrittenUrl, 'http://localhost').pathname;
    } catch {
      /* fall through */
    }
  }
  return (e.path || '').split('?')[0];
}

function responseJsonForEditor(e) {
  if (!e.responseBody) {
    return '{\n  "items": []\n}';
  }
  if (window.K8sUtils?.isTruncated(e.responseBody)) {
    return e.responseBody;
  }
  try {
    const parsed = JSON.parse(e.responseBody);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return e.responseBody;
  }
}

function isEntryBodyTruncated(e) {
  return Boolean(e?.responseBodyTruncated || window.K8sUtils?.isTruncated(e?.responseBody));
}

function refreshK8sToolsPanel(panel, getTextarea) {
  if (!panel || !window.K8sUtils) return;
  const summaryEl = panel.querySelector('.k8s-tools-summary, .k8s-tools-summary-response');
  const templateSelect = panel.querySelector('#k8sTemplateIndex, .k8s-template-index');
  const textarea = getTextarea();
  if (!textarea || !summaryEl || !templateSelect) return;

  const parsed = K8sUtils.parseJson(textarea.value);
  if (!parsed.ok || !K8sUtils.isList(parsed.value)) {
    panel.classList.add('hidden');
    return;
  }

  panel.classList.remove('hidden');
  const info = K8sUtils.listSummary(parsed.value);
  summaryEl.textContent = `${info.kind} · ${info.itemCount} item(s)${info.itemKinds.length ? ' · ' + info.itemKinds.join(', ') : ''}`;

  templateSelect.innerHTML = parsed.value.items
    .map((it, i) => {
      const label = it?.metadata?.name || it?.kind || `item ${i}`;
      return `<option value="${i}">${escapeHtml(label)}</option>`;
    })
    .join('');
}

function applyK8sMultiply(panel, getTextarea) {
  const parsed = K8sUtils.parseJson(getTextarea().value);
  if (!parsed.ok) {
    alert(`Invalid JSON: ${parsed.error}`);
    return;
  }
  const templateSelect = panel.querySelector('#k8sTemplateIndex, .k8s-template-index');
  const targetCount = panel.querySelector('#k8sTargetCount, .k8s-target-count');
  const stripManaged = panel.querySelector('#k8sStripManagedFields, .k8s-strip-managed');
  const randomizeNames = panel.querySelector('#k8sRandomizeNames, .k8s-randomize-names');

  const result = K8sUtils.multiplyListItems(parsed.value, {
    count: targetCount?.value ?? 10,
    templateIndex: templateSelect?.value ?? 0,
    stripManagedFields: stripManaged?.checked !== false,
    randomizeNames: randomizeNames?.checked !== false,
  });
  if (!result.ok) {
    alert(result.error);
    return;
  }
  getTextarea().value = JSON.stringify(result.value, null, 2);
  document.getElementById('handlerJsonError')?.classList.add('hidden');
  refreshK8sToolsPanel(panel, getTextarea);
}

function applyK8sStrip(panel, getTextarea) {
  const parsed = K8sUtils.parseJson(getTextarea().value);
  if (!parsed.ok) {
    alert(`Invalid JSON: ${parsed.error}`);
    return;
  }
  const result = K8sUtils.applyStripManagedFields(parsed.value);
  if (!result.ok) {
    alert(result.error);
    return;
  }
  getTextarea().value = JSON.stringify(result.value, null, 2);
  refreshK8sToolsPanel(panel, getTextarea);
}

function initK8sToolsPanel(panel, getTextarea) {
  if (!panel) return;
  const textarea = getTextarea();
  const btnMultiply = panel.querySelector('#btnK8sMultiply, .btn-k8s-multiply');
  const btnStrip = panel.querySelector('#btnK8sStripFields, .btn-k8s-strip');

  btnMultiply?.addEventListener('click', () => applyK8sMultiply(panel, getTextarea));
  btnStrip?.addEventListener('click', () => applyK8sStrip(panel, getTextarea));
  textarea?.addEventListener('input', () => refreshK8sToolsPanel(panel, getTextarea));
  refreshK8sToolsPanel(panel, getTextarea);
}

async function fetchFullResponseBody(entry) {
  const url = entry.rewrittenUrl || entry.originalUrl;
  if (!url) {
    alert('No URL available to refetch this response.');
    return;
  }
  const btn = document.getElementById('btnFetchFullBody');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Fetching…';
  }
  try {
    const result = await extensionBridge({
      type: 'proxyFetch',
      url,
      method: entry.method || 'GET',
      headers: { Accept: 'application/json' },
    });
    if (result?.error) {
      alert(`Could not fetch: ${result.error}\n\nReload the console tab if the extension was updated.`);
      return;
    }
    if (!result?.body) {
      alert('Empty response from server.');
      return;
    }
    try {
      const parsed = JSON.parse(result.body);
      document.getElementById('handlerBody').value = JSON.stringify(parsed, null, 2);
    } catch {
      document.getElementById('handlerBody').value = result.body;
    }
    document.getElementById('truncatedBanner')?.classList.add('hidden');
    refreshK8sToolsPanel(document.getElementById('k8sToolsPanel'), () => document.getElementById('handlerBody'));
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Fetch full response';
    }
  }
}

async function showTrafficDetail(id) {
  let e = trafficEntries.find((x) => x.id === id);
  if (!e) return;
  selectedTrafficId = id;

  try {
    const full = await api(`/traffic/${id}`);
    if (full && !full.error) e = full;
  } catch {
    /* use cached list entry */
  }

  const drawer = document.getElementById('detailDrawer');
  const path = handlerPathFromEntry(e);

  const mode =
    e.intercepted === false
      ? ' · <em>passthrough</em>'
      : e.rewrittenUrl
        ? ' · redirected'
        : '';
  document.getElementById('drawerSummary').innerHTML =
    `<span class="method method-${e.method}">${e.method}</span> ` +
    `${e.status} · ${e.durationMs}ms${mode}` +
    `<br/><code>${escapeHtml(e.originalUrl || path)}</code>`;

  document.getElementById('handlerMethod').value = e.method || 'GET';
  document.getElementById('handlerStatus').value = String(e.status ?? 200);
  document.getElementById('handlerPath').value = path;
  document.getElementById('handlerDesc').value = '';
  document.getElementById('handlerBody').value = responseJsonForEditor(e);
  document.getElementById('handlerJsonError').classList.add('hidden');
  document.getElementById('detailContent').textContent = JSON.stringify(e, null, 2);

  const truncated = isEntryBodyTruncated(e);
  const banner = document.getElementById('truncatedBanner');
  if (truncated) {
    banner.classList.remove('hidden');
    document.getElementById('truncatedBannerText').textContent =
      'Response body was truncated when logged. Fetch the full JSON from the mock/origin URL (requires extension), or paste complete JSON below.';
    document.getElementById('btnFetchFullBody').onclick = () => fetchFullResponseBody(e);
  } else {
    banner.classList.add('hidden');
  }

  refreshK8sToolsPanel(document.getElementById('k8sToolsPanel'), () => document.getElementById('handlerBody'));

  drawer.classList.remove('hidden');
  setupTrafficAutoRefresh();
  document.getElementById('handlerBody').focus();
}

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    document.getElementById('detailDrawer').classList.add('hidden');
  }
});

function validateHandlerJson() {
  const errEl = document.getElementById('handlerJsonError');
  const raw = document.getElementById('handlerBody').value.trim();
  if (!raw) {
    errEl.textContent = 'Response body is empty';
    errEl.classList.remove('hidden');
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    errEl.textContent = `Invalid JSON: ${e.message}`;
    errEl.classList.remove('hidden');
    return null;
  }
}

document.getElementById('btnFormatHandlerJson').addEventListener('click', () => {
  const parsed = validateHandlerJson();
  if (parsed === null && document.getElementById('handlerBody').value.trim()) return;
  if (parsed !== null) {
    document.getElementById('handlerBody').value = JSON.stringify(parsed, null, 2);
    document.getElementById('handlerJsonError').classList.add('hidden');
  }
});

document.getElementById('handlerFromTrafficForm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!selectedTrafficId) return;

  const parsed = validateHandlerJson();
  if (parsed === null) return;

  if (window.K8sUtils?.isTruncated(document.getElementById('handlerBody').value)) {
    if (!confirm('Response JSON still looks truncated. Save anyway?')) return;
  }

  const method = document.getElementById('handlerMethod').value.trim();
  const pathPattern = document.getElementById('handlerPath').value.trim();
  const status = parseInt(document.getElementById('handlerStatus').value, 10);
  const description = document.getElementById('handlerDesc').value.trim();

  if (!pathPattern) {
    alert('Path pattern is required');
    return;
  }

  try {
    const result = await api('/responses/capture', {
      method: 'POST',
      body: JSON.stringify({
        trafficId: selectedTrafficId,
        method,
        pathPattern,
        status,
        body: parsed,
        description: description || undefined,
      }),
    });
    if (result.error) {
      alert(result.error);
      return;
    }
    upsertRedirectRule(suggestRedirectPattern(pathPattern), mockServerOrigin());
    await saveRedirectRulesToServer();
    document.getElementById('detailDrawer').classList.add('hidden');
    setupTrafficAutoRefresh();
    switchTab('routes');
    await loadMockRoutes();
    alert(`Mock route saved (handler + redirect rule) for ${result.method} ${result.pathPattern}`);
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('btnCloseDrawer').addEventListener('click', () => {
  document.getElementById('detailDrawer').classList.add('hidden');
  setupTrafficAutoRefresh();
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
  const drawerOpen = !document.getElementById('detailDrawer').classList.contains('hidden');
  if (document.getElementById('trafficAutoRefresh').checked && !drawerOpen) {
    trafficTimer = setInterval(loadTraffic, 2000);
  }
}
document.getElementById('trafficAutoRefresh').addEventListener('change', setupTrafficAutoRefresh);

function patternToRegex(p) {
  const parts = p.split('*');
  const escaped = parts.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp('^' + escaped.join('.*') + '$');
}

function urlMatchesRedirectPattern(absUrl, pattern) {
  const p = pattern.trim();
  if (!p) return false;
  let pathname = absUrl;
  let pathWithQuery = absUrl;
  try {
    const u = new URL(absUrl);
    pathname = u.pathname;
    pathWithQuery = u.pathname + u.search;
  } catch {
    /* relative */
  }
  const candidates = [absUrl, pathWithQuery, pathname];
  try {
    const re = patternToRegex(p);
    for (const c of candidates) {
      if (re.test(c)) return true;
    }
  } catch {
    /* fall through */
  }
  for (const c of candidates) {
    if (c.includes(p.replace(/\*/g, ''))) return true;
  }
  if (p.startsWith('/') && !p.includes('*')) {
    return pathname === p || pathname.startsWith(p + '/') || pathWithQuery.startsWith(p);
  }
  return false;
}

function suggestRedirectPattern(handlerPath) {
  const path = (handlerPath || '').split('?')[0];
  if (!path) return '*/api/kubernetes/*';
  return `*${path}*`;
}

function mockServerOrigin() {
  return window.location.origin || 'http://localhost:8444';
}

function redirectRulesForHandler(handlerPath) {
  const path = (handlerPath || '').split('?')[0];
  const probeUrls = [
    `http://localhost:9000${path}`,
    `https://localhost:9000${path}`,
    path,
  ];
  return redirectRules.filter((rule) => probeUrls.some((u) => urlMatchesRedirectPattern(u, rule.sourcePattern)));
}

function suggestRedirectPatternForHandler(handlerPath) {
  const matching = redirectRulesForHandler(handlerPath);
  if (matching.length > 0) return matching[0].sourcePattern;
  return suggestRedirectPattern(handlerPath);
}

function upsertRedirectRule(sourcePattern, targetUrl) {
  const target = targetUrl || mockServerOrigin();
  const pattern = sourcePattern.trim();
  if (!pattern) return;
  const idx = redirectRules.findIndex((r) => r.sourcePattern === pattern);
  const rule = {
    id: idx >= 0 ? redirectRules[idx].id : `r-${Date.now()}`,
    sourcePattern: pattern,
    targetUrl: target,
    protocols: ['https'],
  };
  if (idx >= 0) redirectRules[idx] = rule;
  else redirectRules.push(rule);
}

async function saveRedirectRulesToServer() {
  const rules = collectRulesFromTable();
  const data = await api('/redirect-rules', { method: 'PUT', body: JSON.stringify({ rules }) });
  redirectRules = data.rules;
  renderRedirectRules();
}

async function loadResponses() {
  const data = await api('/responses');
  const list = document.getElementById('responsesList');
  const items = data.responses || [];
  responseHandlersCache = items;
  if (items.length === 0) {
    list.innerHTML =
      '<div class="empty">No mock routes yet. Capture from <strong>Traffic</strong>, or click <strong>+ New mock route</strong>.</div>';
    return;
  }
  list.innerHTML = items
    .map((r) => {
      const matching = redirectRulesForHandler(r.pathPattern);
      const redirectStatus =
        matching.length > 0
          ? `<span class="route-status route-status-ok">Redirect: ${escapeHtml(matching.map((m) => m.sourcePattern).join(', '))}</span>`
          : `<span class="route-status route-status-warn">No redirect rule — browser will not reach this handler</span>`;
      return `
    <div class="card" data-handler-id="${r.id}">
      <h3><span class="method method-${r.method}">${r.method}</span> ${escapeHtml(r.pathPattern)}</h3>
      <div class="meta">Status ${r.status} · ${r.source} · ${r.enabled ? 'enabled' : 'disabled'}${r.description ? ' · ' + escapeHtml(r.description) : ''}</div>
      <div class="route-redirect-line">${redirectStatus}</div>
      <div class="card-actions">
        ${matching.length === 0 ? `<button type="button" class="btn btn-add-redirect" data-path="${escapeAttr(r.pathPattern)}">Add redirect rule</button>` : ''}
        <button type="button" class="btn btn-edit-response" data-id="${r.id}">Edit</button>
        <button type="button" class="btn btn-danger btn-delete-response" data-id="${r.id}">Delete</button>
      </div>
    </div>`;
    })
    .join('');
  list.querySelectorAll('.btn-edit-response').forEach((btn) => {
    btn.addEventListener('click', () => openResponseDialog(btn.dataset.id));
  });
  list.querySelectorAll('.btn-delete-response').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this handler?')) return;
      await api(`/responses/${btn.dataset.id}`, { method: 'DELETE' });
      await loadMockRoutes();
    });
  });
  list.querySelectorAll('.btn-add-redirect').forEach((btn) => {
    btn.addEventListener('click', async () => {
      upsertRedirectRule(suggestRedirectPattern(btn.dataset.path), mockServerOrigin());
      renderRedirectRules();
      await saveRedirectRulesToServer();
      await loadResponses();
    });
  });
}

async function loadMockRoutes() {
  await loadRedirectRules();
  await loadResponses();
}

const responseDialog = document.getElementById('responseDialog');
const responseForm = document.getElementById('responseForm');

function openResponseDialog(id) {
  editingResponseId = id || null;
  document.getElementById('responseDialogTitle').textContent = id ? 'Edit mock route' : 'New mock route';
  const item = id ? responseHandlersCache.find((x) => x.id === id) : null;
  const pathPattern = item?.pathPattern || '/api/kubernetes/apis/group/v1/plural';
  responseForm.method.value = item?.method || 'GET';
  responseForm.pathPattern.value = pathPattern;
  responseForm.status.value = item?.status ?? 200;
  responseForm.description.value = item?.description || '';
  responseForm.body.value = item
    ? JSON.stringify(item.body, null, 2)
    : '{\n  "apiVersion": "v1",\n  "kind": "List",\n  "items": []\n}';
  responseForm.enabled.checked = item?.enabled !== false;
  responseForm.redirectPattern.value = suggestRedirectPatternForHandler(pathPattern);
  responseForm.syncRedirect.checked = true;
  responseForm.pathPattern.oninput = () => {
    responseForm.redirectPattern.value = suggestRedirectPattern(responseForm.pathPattern.value);
  };
  refreshK8sToolsPanel(document.getElementById('k8sToolsPanelResponse'), () => responseForm.body);
  responseDialog.showModal();
}

document.getElementById('btnFormatResponseJson').addEventListener('click', () => {
  try {
    const parsed = JSON.parse(responseForm.body.value);
    responseForm.body.value = JSON.stringify(parsed, null, 2);
  } catch (e) {
    alert(`Invalid JSON: ${e.message}`);
  }
});

document.getElementById('btnCancelResponse').addEventListener('click', () => responseDialog.close());

responseForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  let body;
  try {
    body = JSON.parse(responseForm.body.value);
  } catch (e) {
    alert(`Response body must be valid JSON: ${e.message}`);
    return;
  }
  const payload = {
    method: responseForm.method.value.trim(),
    pathPattern: responseForm.pathPattern.value.trim(),
    status: parseInt(responseForm.status.value, 10),
    description: responseForm.description.value.trim() || undefined,
    body,
    enabled: responseForm.enabled.checked,
  };
  if (editingResponseId) {
    await api(`/responses/${editingResponseId}`, { method: 'PUT', body: JSON.stringify(payload) });
  } else {
    await api('/responses', { method: 'POST', body: JSON.stringify(payload) });
  }

  if (responseForm.syncRedirect.checked) {
    upsertRedirectRule(responseForm.redirectPattern.value, mockServerOrigin());
    renderRedirectRules();
    await saveRedirectRulesToServer();
  }

  responseDialog.close();
  await loadMockRoutes();
});

document.getElementById('btnNewResponse').addEventListener('click', () => openResponseDialog(null));
document.getElementById('btnRefreshRoutes').addEventListener('click', loadMockRoutes);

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
  return redirectRules;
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
    sourcePattern: '*/api/kubernetes/*',
    targetUrl: mockServerOrigin(),
    protocols: ['https'],
  });
  renderRedirectRules();
});

document.getElementById('btnSaveRules').addEventListener('click', async () => {
  await saveRedirectRulesToServer();
  await loadResponses();
  alert('Redirect rules saved.');
});

document.getElementById('btnSyncExtension').addEventListener('click', async () => {
  await saveRedirectRulesToServer();
  await pushRulesToExtension(redirectRules);
});

document.getElementById('btnSyncExtensionRules').addEventListener('click', async () => {
  await saveRedirectRulesToServer();
  await pushRulesToExtension(redirectRules);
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
  initK8sToolsPanel(document.getElementById('k8sToolsPanel'), () => document.getElementById('handlerBody'));
  if (responseForm?.body) {
    initK8sToolsPanel(document.getElementById('k8sToolsPanelResponse'), () => responseForm.body);
  }
  await checkExtension();
  setInterval(checkExtension, 10000);
  await loadTraffic();
  await loadMockRoutes();
  await loadOverrides();
  setupTrafficAutoRefresh();
}

init();
