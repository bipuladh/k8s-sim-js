export const TRUNCATED_MARK = '… [truncated]';

export function isTruncated(text: string | undefined): boolean {
  return typeof text === 'string' && text.includes(TRUNCATED_MARK);
}

export function parseJson(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const raw = (text || '').trim();
  if (!raw) return { ok: false, error: 'Empty JSON' };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export function isList(obj: unknown): obj is { items: unknown[]; kind?: string; apiVersion?: string; metadata?: unknown } {
  return Boolean(obj && typeof obj === 'object' && Array.isArray((obj as { items?: unknown[] }).items));
}

export function listSummary(obj: { items: unknown[]; kind?: string; apiVersion?: string }) {
  if (!isList(obj)) return null;
  const items = obj.items as Array<{ kind?: string }>;
  const kinds = [...new Set(items.map((it) => it?.kind).filter(Boolean))] as string[];
  return {
    kind: obj.kind || 'List',
    apiVersion: obj.apiVersion,
    itemCount: items.length,
    itemKinds: kinds,
  };
}

function randomHex(len: number): string {
  let s = '';
  for (let i = 0; i < len; i += 1) {
    s += Math.floor(Math.random() * 16).toString(16);
  }
  return s;
}

function randomUid(): string {
  const variant = Math.floor(8 + Math.random() * 4).toString(16);
  return `${randomHex(8)}-${randomHex(4)}-4${randomHex(3)}-${variant}${randomHex(3)}-${randomHex(12)}`;
}

function randomResourceVersion(): string {
  return String(Math.floor(Math.random() * 900000) + 100000);
}

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function stripManagedFieldsOnResource(resource: Record<string, unknown>): Record<string, unknown> {
  const copy = deepClone(resource);
  const metadata = copy.metadata as Record<string, unknown> | undefined;
  if (metadata?.managedFields) delete metadata.managedFields;
  return copy;
}

export function stripManagedFieldsOnList(list: { items: unknown[] }) {
  if (!isList(list)) return list;
  const copy = deepClone(list);
  copy.items = copy.items.map((it) => stripManagedFieldsOnResource(it as Record<string, unknown>));
  return copy;
}

function cloneListItem(
  template: Record<string, unknown>,
  options: {
    index: number;
    baseName: string;
    stripManagedFields?: boolean;
    randomizeNames?: boolean;
  },
) {
  const { index, baseName, stripManagedFields = true, randomizeNames = true } = options;
  let item = deepClone(template);
  if (stripManagedFields) item = stripManagedFieldsOnResource(item);

  if (!item.metadata) item.metadata = {};
  const metadata = item.metadata as Record<string, unknown>;

  let name = baseName;
  if (index > 0) {
    name = randomizeNames ? `${baseName}-mock-${index}-${randomHex(4)}` : `${baseName}-copy-${index}`;
  }
  metadata.name = name;
  metadata.uid = randomUid();
  metadata.resourceVersion = randomResourceVersion();

  if (metadata.creationTimestamp) {
    metadata.creationTimestamp = new Date().toISOString();
  }

  return item;
}

export function multiplyListItems(
  body: { items: unknown[]; kind?: string; metadata?: Record<string, unknown> },
  options: {
    count?: number | string;
    templateIndex?: number | string;
    baseName?: string;
    stripManagedFields?: boolean;
    randomizeNames?: boolean;
  },
): { ok: true; value: unknown; itemCount: number } | { ok: false; error: string } {
  if (!isList(body)) {
    return { ok: false, error: 'JSON is not a Kubernetes List (missing items array)' };
  }
  const count = Math.max(0, Math.min(500, parseInt(String(options.count), 10) || 0));
  const templateIndex = Math.max(0, parseInt(String(options.templateIndex), 10) || 0);
  const items = body.items as Record<string, unknown>[];
  if (items.length === 0) {
    return { ok: false, error: 'List has no items to use as a template' };
  }
  if (templateIndex >= items.length) {
    return { ok: false, error: `Template index ${templateIndex} out of range` };
  }

  const template = items[templateIndex]!;
  const baseName =
    options.baseName ||
    (template.metadata as { name?: string } | undefined)?.name ||
    (template.kind ? String(template.kind).toLowerCase() : 'item');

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

export function applyStripManagedFields(body: unknown) {
  if (!isList(body)) return { ok: false as const, error: 'Not a Kubernetes List' };
  return { ok: true as const, value: stripManagedFieldsOnList(body) };
}
