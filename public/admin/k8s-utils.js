/**
 * Utilities for editing Kubernetes List JSON in the admin UI.
 */
(function (global) {
  const TRUNCATED_MARK = '… [truncated]';

  function isTruncated(text) {
    return typeof text === 'string' && text.includes(TRUNCATED_MARK);
  }

  function parseJson(text) {
    const raw = (text || '').trim();
    if (!raw) return { ok: false, error: 'Empty JSON' };
    try {
      return { ok: true, value: JSON.parse(raw) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  function isList(obj) {
    return Boolean(obj && typeof obj === 'object' && Array.isArray(obj.items));
  }

  function listSummary(obj) {
    if (!isList(obj)) return null;
    const items = obj.items;
    const kinds = [...new Set(items.map((it) => it?.kind).filter(Boolean))];
    return {
      kind: obj.kind || 'List',
      apiVersion: obj.apiVersion,
      itemCount: items.length,
      itemKinds: kinds,
    };
  }

  function randomHex(len) {
    let s = '';
    for (let i = 0; i < len; i += 1) {
      s += Math.floor(Math.random() * 16).toString(16);
    }
    return s;
  }

  function randomUid() {
    return `${randomHex(8)}-${randomHex(4)}-4${randomHex(3)}-${((8 + Math.random() * 4) | 0).toString(16)}${randomHex(3)}-${randomHex(12)}`;
  }

  function randomResourceVersion() {
    return String(Math.floor(Math.random() * 900000) + 100000);
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function stripManagedFieldsOnResource(resource) {
    if (!resource || typeof resource !== 'object') return resource;
    const copy = deepClone(resource);
    if (copy.metadata?.managedFields) delete copy.metadata.managedFields;
    return copy;
  }

  function stripManagedFieldsOnList(list) {
    if (!isList(list)) return list;
    const copy = deepClone(list);
    copy.items = copy.items.map(stripManagedFieldsOnResource);
    return copy;
  }

  /**
   * Clone one list item with fresh identity fields.
   */
  function cloneListItem(template, options) {
    const { index, baseName, stripManagedFields = true, randomizeNames = true } = options;
    let item = deepClone(template);
    if (stripManagedFields) item = stripManagedFieldsOnResource(item);

    if (!item.metadata) item.metadata = {};

    let name = baseName;
    if (index > 0) {
      name = randomizeNames
        ? `${baseName}-mock-${index}-${randomHex(4)}`
        : `${baseName}-copy-${index}`;
    }
    item.metadata.name = name;
    item.metadata.uid = randomUid();
    item.metadata.resourceVersion = randomResourceVersion();

    if (item.metadata.creationTimestamp) {
      item.metadata.creationTimestamp = new Date().toISOString();
    }

    return item;
  }

  /**
   * Build a list body with `count` items cloned from templateIndex.
   */
  function multiplyListItems(body, options) {
    if (!isList(body)) {
      return { ok: false, error: 'JSON is not a Kubernetes List (missing items array)' };
    }
    const count = Math.max(0, Math.min(500, parseInt(String(options.count), 10) || 0));
    const templateIndex = Math.max(0, parseInt(String(options.templateIndex), 10) || 0);
    const items = body.items;
    if (items.length === 0) {
      return { ok: false, error: 'List has no items to use as a template' };
    }
    if (templateIndex >= items.length) {
      return { ok: false, error: `Template index ${templateIndex} out of range` };
    }

    const template = items[templateIndex];
    const baseName =
      options.baseName ||
      template?.metadata?.name ||
      (template?.kind ? template.kind.toLowerCase() : 'item');

    const newItems = [];
    for (let i = 0; i < count; i += 1) {
      newItems.push(
        cloneListItem(template, {
          index: i,
          baseName,
          stripManagedFields: options.stripManagedFields !== false,
          randomizeNames: options.randomizeNames !== false,
        }),
      );
    }

    const result = deepClone(body);
    result.items = newItems;
    if (result.metadata && typeof result.metadata === 'object') {
      result.metadata.resourceVersion = randomResourceVersion();
      if ('continue' in result.metadata) result.metadata.continue = '';
    }
    return { ok: true, value: result, itemCount: newItems.length };
  }

  function applyStripManagedFields(body) {
    if (!isList(body)) return { ok: false, error: 'Not a Kubernetes List' };
    return { ok: true, value: stripManagedFieldsOnList(body) };
  }

  global.K8sUtils = {
    TRUNCATED_MARK,
    isTruncated,
    parseJson,
    isList,
    listSummary,
    multiplyListItems,
    applyStripManagedFields,
    stripManagedFieldsOnList,
  };
})(window);
