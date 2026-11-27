import { Controller, Post, Body } from '@nestjs/common';
import { DataService } from '../services/data.service';

@Controller('searchapi')
export class SearchController {
  constructor(private readonly dataService: DataService) {}

  @Post('graphql')
  graphql(@Body() body: { variables?: { input?: SearchInput[] } }) {
    const inputs = body?.variables?.input ?? [];
    const results = inputs.map((input) => {
      const items = this.search(input);
      return { items, count: items.length, related: [] };
    });
    return { data: { searchResult: results } };
  }

  private search(input: SearchInput): Record<string, string>[] {
    const filters = (input.filters ?? []).map((f) => ({
      ...f,
      values: Array.isArray(f.values) ? f.values : [f.values].filter(Boolean),
    }));
    const limit = input.limit ?? 1000;

    const kindFilter = filters.find((f) => f.property === 'kind');
    const nsFilter = filters.find((f) => f.property === 'namespace');
    const nameFilter = filters.find((f) => f.property === 'name');
    const clusterFilter = filters.find((f) => f.property === 'cluster');
    const clusters = clusterFilter?.values ?? ['local-cluster'];

    const allResources = this.dataService.getAllResources();
    const matched: Record<string, string>[] = [];

    for (const r of allResources) {
      if (matched.length >= limit) break;
      const kind = r.kind ?? '';
      const ns = r.metadata?.namespace ?? '';
      const name = r.metadata?.name ?? '';

      if (kindFilter && !kindFilter.values.some((v) => matchWild(kind, v))) continue;
      if (nsFilter && !nsFilter.values.some((v) => matchWild(ns, v))) continue;
      if (nameFilter && !nameFilter.values.some((v) => matchWild(name, v))) continue;

      const labels = r.metadata?.labels as Record<string, string> | undefined;
      const labelStr = labels
        ? Object.entries(labels).map(([k, v]) => `${k}=${v}`).join('; ')
        : '';
      const extra: Record<string, string> = {};
      if ((r as any).provisioner) extra.provisioner = (r as any).provisioner;

      for (const cluster of clusters) {
        if (matched.length >= limit) break;
        matched.push({
          kind,
          name,
          namespace: ns,
          apiversion: r.apiVersion ?? '',
          cluster,
          label: labelStr,
          ...extra,
          _uid: `${cluster}/${r.metadata?.uid ?? name}`,
        });
      }
    }
    return matched;
  }
}

function matchWild(value: string, pattern: string): boolean {
  if (pattern.endsWith('*')) {
    return value.toLowerCase().startsWith(pattern.slice(0, -1).toLowerCase());
  }
  return value.toLowerCase() === pattern.toLowerCase();
}

interface SearchFilter {
  property: string;
  values: string[];
}

interface SearchInput {
  filters?: SearchFilter[];
  limit?: number;
}
