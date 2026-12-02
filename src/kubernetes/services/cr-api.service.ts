import { Injectable } from '@nestjs/common';
import { DataService } from './data.service';
import { WatchService } from './watch.service';
import { CustomResource, CustomResourceDefinition } from '../../types';
import { pluralToKind, deepMerge } from '../../common/path-match';

export interface CrApiResult {
  status: number;
  body: unknown;
}

interface ParsedPath {
  group: string;
  version: string;
  namespace?: string;
  plural: string;
  name?: string;
  subresource?: string;
}

@Injectable()
export class CrApiService {
  constructor(
    private readonly dataService: DataService,
    private readonly watchService: WatchService,
  ) {}

  canHandle(path: string): boolean {
    return this.parsePath(path) !== null;
  }

  handle(method: string, path: string, body?: unknown): CrApiResult | null {
    const parsed = this.parsePath(path);
    if (!parsed) return null;

    const m = method.toUpperCase();
    const kind = this.resolveKind(parsed.group, parsed.plural);
    const apiVersion = parsed.group ? `${parsed.group}/${parsed.version}` : parsed.version;
    const rv = this.watchService.currentResourceVersion();

    // CRD special handling
    if (parsed.group === 'apiextensions.k8s.io' && parsed.plural === 'customresourcedefinitions') {
      return this.handleCRDs(m, parsed, apiVersion, rv, body);
    }

    // Project → Namespace alias: store as Namespace, respond as Project
    const isProject = parsed.group === 'project.openshift.io' && (parsed.plural === 'projects' || parsed.plural === 'projectrequests');
    const storageApiVersion = isProject ? 'v1' : apiVersion;
    const storageKind = isProject ? 'Namespace' : kind;

    switch (m) {
      case 'GET': {
        const result = this.handleGet(parsed, storageApiVersion, storageKind, rv);
        if (isProject) this.projectTransform(result, apiVersion, kind);
        return result;
      }
      case 'POST': {
        const result = this.handleCreate(parsed, storageApiVersion, storageKind, body);
        if (isProject) this.projectTransform(result, apiVersion, kind);
        return result;
      }
      case 'PUT': {
        const result = this.handleUpdate(parsed, storageApiVersion, storageKind, body);
        if (isProject) this.projectTransform(result, apiVersion, kind);
        return result;
      }
      case 'PATCH': {
        const result = this.handlePatch(parsed, storageApiVersion, storageKind, body);
        if (isProject) this.projectTransform(result, apiVersion, kind);
        return result;
      }
      case 'DELETE':
        return this.handleDelete(parsed, storageApiVersion, storageKind);
      default:
        return { status: 405, body: this.statusResponse(405, `Method ${m} not allowed`) };
    }
  }

  private handleGet(parsed: ParsedPath, apiVersion: string, kind: string, rv: string): CrApiResult {
    if (parsed.name) {
      const resource = this.dataService.getCustomResource(apiVersion, kind, parsed.name, parsed.namespace);
      if (!resource) return { status: 404, body: this.statusResponse(404, `${kind} "${parsed.name}" not found`) };
      return { status: 200, body: resource };
    }
    const items = this.dataService.getCustomResources(apiVersion, kind, parsed.namespace);
    return {
      status: 200,
      body: { kind: `${kind}List`, apiVersion, metadata: { resourceVersion: rv }, items },
    };
  }

  private handleCreate(parsed: ParsedPath, apiVersion: string, kind: string, body: unknown): CrApiResult {
    const resource = { ...(body || {}) } as CustomResource;
    resource.apiVersion = apiVersion;
    resource.kind = kind;
    resource.metadata = {
      ...resource.metadata,
      name: resource.metadata?.name ?? `mock-${Date.now()}`,
    } as CustomResource['metadata'];
    if (parsed.namespace) {
      resource.metadata!.namespace = parsed.namespace;
    }
    return { status: 201, body: this.dataService.upsertResource(resource) };
  }

  private handleUpdate(parsed: ParsedPath, apiVersion: string, kind: string, body: unknown): CrApiResult {
    if (!parsed.name) return { status: 400, body: this.statusResponse(400, 'name required for update') };

    if (parsed.subresource === 'status') {
      return this.handleStatusUpdate(parsed, apiVersion, kind, body);
    }

    const resource = { ...(body || {}) } as CustomResource;
    resource.apiVersion = apiVersion;
    resource.kind = kind;
    resource.metadata = {
      ...resource.metadata,
      name: parsed.name,
    } as CustomResource['metadata'];
    if (parsed.namespace) resource.metadata!.namespace = parsed.namespace;
    return { status: 200, body: this.dataService.upsertResource(resource) };
  }

  private handlePatch(parsed: ParsedPath, apiVersion: string, kind: string, body: unknown): CrApiResult {
    if (!parsed.name) return { status: 400, body: this.statusResponse(400, 'name required for patch') };

    const existing = this.dataService.getCustomResource(apiVersion, kind, parsed.name, parsed.namespace);
    if (!existing) return { status: 404, body: this.statusResponse(404, `${kind} "${parsed.name}" not found`) };

    let patched: CustomResource;
    if (Array.isArray(body)) {
      patched = applyJsonPatch(existing, body);
    } else {
      patched = deepMerge(existing as unknown as Record<string, unknown>, (body || {}) as Record<string, unknown>) as unknown as CustomResource;
    }

    patched.apiVersion = apiVersion;
    patched.kind = kind;
    return { status: 200, body: this.dataService.upsertResource(patched) };
  }

  private handleDelete(parsed: ParsedPath, apiVersion: string, kind: string): CrApiResult {
    if (!parsed.name) return { status: 400, body: this.statusResponse(400, 'name required for delete') };
    const removed = this.dataService.deleteResource(kind, parsed.name, parsed.namespace, apiVersion);
    if (!removed) return { status: 404, body: this.statusResponse(404, `${kind} "${parsed.name}" not found`) };
    return {
      status: 200,
      body: { kind: 'Status', apiVersion: 'v1', metadata: {}, status: 'Success', code: 200 },
    };
  }

  private handleStatusUpdate(parsed: ParsedPath, apiVersion: string, kind: string, body: unknown): CrApiResult {
    const existing = this.dataService.getCustomResource(apiVersion, kind, parsed.name!, parsed.namespace);
    if (!existing) return { status: 404, body: this.statusResponse(404, `${kind} "${parsed.name}" not found`) };
    const update = (body || {}) as CustomResource;
    existing.status = update.status ?? existing.status;
    return { status: 200, body: this.dataService.upsertResource(existing) };
  }

  private handleCRDs(m: string, parsed: ParsedPath, apiVersion: string, rv: string, body?: unknown): CrApiResult {
    if (m === 'GET' && parsed.name) {
      const crd = this.dataService.getAllCRDs().find((c) => c.metadata?.name === parsed.name);
      if (!crd) return { status: 404, body: this.statusResponse(404, `CRD "${parsed.name}" not found`) };
      return { status: 200, body: crd };
    }
    if (m === 'GET') {
      return {
        status: 200,
        body: { kind: 'CustomResourceDefinitionList', apiVersion, metadata: { resourceVersion: rv }, items: this.dataService.getAllCRDs() },
      };
    }
    if ((m === 'POST' || m === 'PUT') && body && typeof body === 'object') {
      const crd = body as CustomResourceDefinition;
      this.dataService.registerCRD(crd);
      return { status: m === 'POST' ? 201 : 200, body: crd };
    }
    return { status: 405, body: this.statusResponse(405, 'Method not allowed for CRDs') };
  }

  private resolveKind(group: string, plural: string): string {
    if (!group) {
      return pluralToKind(plural);
    }
    const crd = this.dataService
      .getAllCRDs()
      .find((c) => c.spec.group === group && c.spec.names.plural === plural);
    return crd?.spec.names.kind ?? pluralToKind(plural);
  }

  private projectTransform(result: CrApiResult, apiVersion: string, kind: string) {
    const body = result.body as any;
    if (!body) return;
    if (body.items) {
      body.apiVersion = apiVersion;
      body.kind = `${kind}List`;
      for (const item of body.items) {
        item.apiVersion = apiVersion;
        item.kind = kind;
        item.status = { phase: 'Active' };
      }
    } else if (body.apiVersion) {
      body.apiVersion = apiVersion;
      body.kind = kind;
      body.status = body.status || { phase: 'Active' };
    }
  }

  private statusResponse(code: number, message: string) {
    return {
      kind: 'Status', apiVersion: 'v1', metadata: {},
      status: code < 400 ? 'Success' : 'Failure',
      message, reason: code === 404 ? 'NotFound' : code === 400 ? 'BadRequest' : 'Unknown',
      code,
    };
  }

  private parsePath(path: string): ParsedPath | null {
    const pathOnly = path.split('?')[0];

    // Extension APIs: /api/kubernetes/apis/{group}/{version}/...
    const apisPrefix = '/api/kubernetes/apis/';
    if (pathOnly.startsWith(apisPrefix)) {
      return this.parseSegments(pathOnly.slice(apisPrefix.length), true);
    }

    // Core API: /api/kubernetes/api/v1/...
    const corePrefix = '/api/kubernetes/api/v1/';
    if (pathOnly.startsWith(corePrefix)) {
      const rest = pathOnly.slice(corePrefix.length);
      const parsed = this.parseSegments(`core/v1/${rest}`, false);
      if (parsed) parsed.group = '';
      return parsed;
    }

    return null;
  }

  private parseSegments(rest: string, hasGroup: boolean): ParsedPath | null {
    const parts = rest.split('/').filter(Boolean);
    if (!hasGroup) {
      // Already prefixed with core/v1, so parts = [core, v1, ...rest]
    }

    // Namespaced with subresource: group/version/namespaces/ns/plural/name/subresource
    if (parts.length >= 7 && parts[2] === 'namespaces') {
      return { group: parts[0], version: parts[1], namespace: parts[3], plural: parts[4], name: parts[5], subresource: parts[6] };
    }
    // Namespaced get/put/patch/delete: group/version/namespaces/ns/plural/name
    if (parts.length === 6 && parts[2] === 'namespaces') {
      return { group: parts[0], version: parts[1], namespace: parts[3], plural: parts[4], name: parts[5] };
    }
    // Namespaced list/post: group/version/namespaces/ns/plural
    if (parts.length === 5 && parts[2] === 'namespaces') {
      return { group: parts[0], version: parts[1], namespace: parts[3], plural: parts[4] };
    }
    // Cluster-scoped with subresource: group/version/plural/name/subresource
    if (parts.length === 5 && parts[2] !== 'namespaces') {
      return { group: parts[0], version: parts[1], plural: parts[2], name: parts[3], subresource: parts[4] };
    }
    // Cluster-scoped get: group/version/plural/name
    if (parts.length === 4) {
      return { group: parts[0], version: parts[1], plural: parts[2], name: parts[3] };
    }
    // Cluster-scoped list: group/version/plural
    if (parts.length === 3) {
      return { group: parts[0], version: parts[1], plural: parts[2] };
    }

    return null;
  }
}

// --- JSON Patch (RFC 6902) ---

interface JsonPatchOp {
  op: string;
  path: string;
  value?: unknown;
  from?: string;
}

function applyJsonPatch(doc: CustomResource, ops: JsonPatchOp[]): CustomResource {
  let result = JSON.parse(JSON.stringify(doc));
  for (const op of ops) {
    const tokens = parsePointer(op.path);
    switch (op.op) {
      case 'add':
      case 'replace':
        setAtPath(result, tokens, op.value);
        break;
      case 'remove':
        removeAtPath(result, tokens);
        break;
      case 'move': {
        const val = getAtPath(result, parsePointer(op.from!));
        removeAtPath(result, parsePointer(op.from!));
        setAtPath(result, tokens, val);
        break;
      }
      case 'copy': {
        const val = getAtPath(result, parsePointer(op.from!));
        setAtPath(result, tokens, JSON.parse(JSON.stringify(val)));
        break;
      }
      case 'test':
        // no-op for mock — always passes
        break;
    }
  }
  return result;
}

function parsePointer(pointer: string): string[] {
  if (!pointer || pointer === '/') return [];
  return pointer.slice(1).split('/').map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~'));
}

function getAtPath(obj: unknown, tokens: string[]): unknown {
  let cur = obj;
  for (const t of tokens) {
    if (cur == null) return undefined;
    cur = (cur as Record<string, unknown>)[t];
  }
  return cur;
}

function setAtPath(obj: unknown, tokens: string[], value: unknown): void {
  if (tokens.length === 0) return;
  let cur = obj as Record<string, unknown>;
  for (let i = 0; i < tokens.length - 1; i++) {
    if (cur[tokens[i]] == null) cur[tokens[i]] = {};
    cur = cur[tokens[i]] as Record<string, unknown>;
  }
  const last = tokens[tokens.length - 1];
  if (last === '-' && Array.isArray(cur)) {
    cur.push(value);
  } else {
    cur[last] = value;
  }
}

function removeAtPath(obj: unknown, tokens: string[]): void {
  if (tokens.length === 0) return;
  let cur = obj as Record<string, unknown>;
  for (let i = 0; i < tokens.length - 1; i++) {
    if (cur[tokens[i]] == null) return;
    cur = cur[tokens[i]] as Record<string, unknown>;
  }
  const last = tokens[tokens.length - 1];
  if (Array.isArray(cur)) {
    cur.splice(Number(last), 1);
  } else {
    delete cur[last];
  }
}

