// Redirect rules UI - reads/writes chrome.storage.local
const STORAGE_KEY = 'urlRedirectRules';

function showAlert(message, type = 'success') {
  const el = document.getElementById('alert');
  el.textContent = message;
  el.className = `alert ${type}`;
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, 3000);
}

function generateId() {
  return 'r' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
}

function loadRules() {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEY], (result) => {
      const rules = result[STORAGE_KEY] || [];
      resolve(Array.isArray(rules) ? rules : []);
    });
  });
}

function saveRules(rules) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: rules }, resolve);
  });
}

function renderRules(rules) {
  const tbody = document.getElementById('rulesBody');
  const emptyState = document.getElementById('emptyState');
  tbody.innerHTML = '';
  if (rules.length === 0) {
    emptyState.style.display = 'block';
    return;
  }
  emptyState.style.display = 'none';
  rules.forEach((rule) => {
    const tr = document.createElement('tr');
    const protocolsHtml = rule.protocols && rule.protocols.length
      ? rule.protocols.map((p) => `<span class="protocol-badge ${p}">${p.toUpperCase()}</span>`).join('')
      : '<span class="protocol-badge https">HTTPS</span>';
    tr.innerHTML = `
      <td><code>${escapeHtml(rule.sourcePattern)}</code></td>
      <td><code>${escapeHtml(rule.targetUrl)}</code></td>
      <td><div class="protocols">${protocolsHtml}</div></td>
      <td class="actions-cell">
        <button type="button" class="btn btn-secondary btn-sm btn-edit" data-id="${escapeHtml(rule.id)}">Edit</button>
        <button type="button" class="btn btn-danger btn-sm btn-delete" data-id="${escapeHtml(rule.id)}">Delete</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll('.btn-delete').forEach((btn) => {
    btn.addEventListener('click', () => deleteRule(btn.dataset.id));
  });
  tbody.querySelectorAll('.btn-edit').forEach((btn) => {
    btn.addEventListener('click', () => editRule(btn.dataset.id));
  });
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function getNewRuleFromForm() {
  const source = document.getElementById('newSource').value.trim();
  const target = document.getElementById('newTarget').value.trim();
  const protocols = [];
  if (document.getElementById('newHttps').checked) protocols.push('https');
  if (document.getElementById('newWs').checked) protocols.push('ws');
  if (protocols.length === 0) protocols.push('https');
  return { source, target, protocols };
}

function clearAddForm() {
  document.getElementById('newSource').value = '';
  document.getElementById('newTarget').value = '';
  document.getElementById('newHttps').checked = true;
  document.getElementById('newWs').checked = false;
}

function validateRule(source, target) {
  if (!source) return 'Source pattern is required';
  if (!target) return 'Forward URL is required';
  try {
    new URL(target);
  } catch (e) {
    return 'Forward URL must be valid (e.g. http://localhost:8444)';
  }
  return null;
}

let editingId = null;

function addRule() {
  const { source, target, protocols } = getNewRuleFromForm();
  const err = validateRule(source, target);
  if (err) {
    showAlert(err, 'error');
    return;
  }
  const wasEditing = !!editingId;
  loadRules().then((rules) => {
    const newRule = {
      id: editingId || generateId(),
      sourcePattern: source,
      targetUrl: target.replace(/\/+$/, ''),
      protocols,
    };
    if (editingId) {
      const idx = rules.findIndex((r) => r.id === editingId);
      if (idx !== -1) rules[idx] = newRule;
      editingId = null;
      document.getElementById('addRuleBtn').textContent = 'Add rule';
    } else {
      rules.push(newRule);
    }
    return saveRules(rules).then(() => rules);
  }).then((rules) => {
    renderRules(rules);
    clearAddForm();
    showAlert(wasEditing ? 'Rule updated' : 'Rule added');
  });
}

function editRule(id) {
  loadRules().then((rules) => {
    const rule = rules.find((r) => r.id === id);
    if (!rule) return;
    document.getElementById('newSource').value = rule.sourcePattern;
    document.getElementById('newTarget').value = rule.targetUrl;
    document.getElementById('newHttps').checked = rule.protocols && rule.protocols.includes('https');
    document.getElementById('newWs').checked = rule.protocols && rule.protocols.includes('ws');
    editingId = id;
    document.getElementById('addRuleBtn').textContent = 'Update rule';
  });
}

function deleteRule(id) {
  loadRules().then((rules) => {
    const next = rules.filter((r) => r.id !== id);
    return saveRules(next).then(() => next);
  }).then((rules) => {
    renderRules(rules);
    showAlert('Rule removed');
    if (editingId === id) {
      editingId = null;
      clearAddForm();
      document.getElementById('addRuleBtn').textContent = 'Add rule';
    }
  });
}

// Preset rules for common APIs
const PRESET_RULES = {
  odf: {
    sourcePattern: '*/apis/ocs.openshift.io/*',
    targetUrl: 'http://localhost:8444',
    protocols: ['https'],
    description: 'ODF Storage Cluster API'
  },
  k8sApi: {
    sourcePattern: '*/api*',
    targetUrl: 'http://localhost:8444',
    protocols: ['https'],
    description: 'All Kubernetes APIs (/api and /apis)'
  },
  olm: {
    sourcePattern: '*/apis/operators.coreos.com/*',
    targetUrl: 'http://localhost:8444',
    protocols: ['https'],
    description: 'OLM Operator APIs'
  },
  prometheus: {
    sourcePattern: '*prometheus*',
    targetUrl: 'http://localhost:8444',
    protocols: ['https'],
    description: 'Prometheus and metrics endpoints'
  }
};

function addPresetRule(presetKey) {
  const preset = PRESET_RULES[presetKey];
  if (!preset) return;

  loadRules().then((rules) => {
    // Check if similar rule already exists
    const exists = rules.some(r => r.sourcePattern === preset.sourcePattern);
    if (exists) {
      showAlert(`Rule for "${preset.description}" already exists`, 'error');
      return;
    }

    const newRule = {
      id: generateId(),
      sourcePattern: preset.sourcePattern,
      targetUrl: preset.targetUrl,
      protocols: preset.protocols,
    };
    rules.push(newRule);
    return saveRules(rules).then(() => rules);
  }).then((rules) => {
    if (rules) {
      renderRules(rules);
      showAlert(`Added preset rule: ${preset.description}`);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loadRules().then(renderRules);

  document.getElementById('addRuleBtn').addEventListener('click', addRule);

  // Preset rule buttons
  document.getElementById('addODFRule').addEventListener('click', () => addPresetRule('odf'));
  document.getElementById('addK8sAPIRule').addEventListener('click', () => addPresetRule('k8sApi'));
  document.getElementById('addOLMRule').addEventListener('click', () => addPresetRule('olm'));
  document.getElementById('addPrometheusRule').addEventListener('click', () => addPresetRule('prometheus'));

  document.getElementById('newSource').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addRule(); }
  });
  document.getElementById('newTarget').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addRule(); }
  });
});
