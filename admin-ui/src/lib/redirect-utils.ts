import type { RedirectRule, TrafficEntry } from '@/api/types';
import { isTruncated } from '@/lib/k8s-utils';

function patternToRegex(p: string): RegExp {
  const parts = p.split('*');
  const escaped = parts.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${escaped.join('.*')}$`);
}

export function urlMatchesRedirectPattern(absUrl: string, pattern: string): boolean {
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
    if (candidates.some((c) => re.test(c))) return true;
  } catch {
    /* fall through */
  }
  const needle = p.replace(/\*/g, '');
  if (candidates.some((c) => c.includes(needle))) return true;
  if (p.startsWith('/') && !p.includes('*')) {
    return pathname === p || pathname.startsWith(`${p}/`) || pathWithQuery.startsWith(p);
  }
  return false;
}

export function suggestRedirectPattern(handlerPath: string): string {
  const path = (handlerPath || '').split('?')[0];
  if (!path) return '*/api/kubernetes/*';
  return `*${path}*`;
}

export function mockServerOrigin(): string {
  return window.location.origin || 'http://localhost:8444';
}

export function redirectRulesForHandler(handlerPath: string, redirectRules: RedirectRule[]): RedirectRule[] {
  const path = (handlerPath || '').split('?')[0] || '/';
  const probeUrls = [`http://localhost:9000${path}`, `https://localhost:9000${path}`, path];
  return redirectRules.filter((rule) => probeUrls.some((u) => urlMatchesRedirectPattern(u, rule.sourcePattern)));
}

export function suggestRedirectPatternForHandler(handlerPath: string, redirectRules: RedirectRule[]): string {
  const matching = redirectRulesForHandler(handlerPath, redirectRules);
  if (matching.length > 0) return matching[0]!.sourcePattern;
  return suggestRedirectPattern(handlerPath);
}

export function upsertRedirectRule(
  rules: RedirectRule[],
  sourcePattern: string,
  targetUrl?: string,
): RedirectRule[] {
  const target = targetUrl || mockServerOrigin();
  const pattern = sourcePattern.trim();
  if (!pattern) return rules;
  const idx = rules.findIndex((r) => r.sourcePattern === pattern);
  const rule: RedirectRule = {
    id: idx >= 0 ? rules[idx]!.id : `r-${Date.now()}`,
    sourcePattern: pattern,
    targetUrl: target,
    protocols: ['https'],
  };
  if (idx >= 0) {
    const next = [...rules];
    next[idx] = rule;
    return next;
  }
  return [...rules, rule];
}

export function handlerPathFromEntry(e: TrafficEntry): string {
  if (e.rewrittenUrl) {
    try {
      return new URL(e.rewrittenUrl, 'http://localhost').pathname;
    } catch {
      /* fall through */
    }
  }
  const p = (e.path || '').split('?')[0];
  return p || '/';
}

export function responseJsonForEditor(e: TrafficEntry): string {
  if (!e.responseBody) {
    return '{\n  "items": []\n}';
  }
  if (isTruncated(e.responseBody)) {
    return e.responseBody;
  }
  try {
    const parsed = JSON.parse(e.responseBody);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return e.responseBody;
  }
}

export function isEntryBodyTruncated(e: TrafficEntry | undefined): boolean {
  if (!e) return false;
  return Boolean(e.responseBodyTruncated || isTruncated(e.responseBody));
}
