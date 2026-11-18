import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminClient } from '@/api/admin-client';
import type { EndpointOverride, MockAdminSettings, RedirectedResponse, RedirectRule } from '@/api/types';

export const adminKeys = {
  all: ['admin'] as const,
  traffic: (limit: number) => [...adminKeys.all, 'traffic', limit] as const,
  trafficEntry: (id: string) => [...adminKeys.all, 'traffic', id] as const,
  settings: () => [...adminKeys.all, 'settings'] as const,
  responses: () => [...adminKeys.all, 'responses'] as const,
  redirectRules: () => [...adminKeys.all, 'redirect-rules'] as const,
  overrides: () => [...adminKeys.all, 'overrides'] as const,
};

export function useTrafficQuery(limit = 200, options?: { refetchInterval?: number | false }) {
  return useQuery({
    queryKey: adminKeys.traffic(limit),
    queryFn: async () => (await adminClient.listTraffic(limit)).entries,
    refetchInterval: options?.refetchInterval,
  });
}

export function useTrafficEntryQuery(id: string | null) {
  return useQuery({
    queryKey: adminKeys.trafficEntry(id ?? ''),
    queryFn: async () => {
      if (!id) return null;
      const data = await adminClient.getTraffic(id);
      if (data && 'error' in data) return null;
      return data;
    },
    enabled: Boolean(id),
  });
}

export function useClearTrafficMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => adminClient.clearTraffic(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...adminKeys.all, 'traffic'] });
    },
  });
}

export function useSettingsQuery() {
  return useQuery({
    queryKey: adminKeys.settings(),
    queryFn: () => adminClient.getSettings(),
  });
}

export function useUpdateSettingsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<MockAdminSettings>) => adminClient.updateSettings(patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.settings() }),
  });
}

export function useResponsesQuery() {
  return useQuery({
    queryKey: adminKeys.responses(),
    queryFn: async () => (await adminClient.listResponses()).responses,
  });
}

export function useCreateResponseMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminClient.createResponse,
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.responses() }),
  });
}

export function useUpdateResponseMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<RedirectedResponse> }) =>
      adminClient.updateResponse(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.responses() }),
  });
}

export function useDeleteResponseMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminClient.deleteResponse(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.responses() }),
  });
}

export function useCaptureResponseMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminClient.captureResponse,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: adminKeys.responses() });
      qc.invalidateQueries({ queryKey: adminKeys.redirectRules() });
    },
  });
}

export function useRedirectRulesQuery() {
  return useQuery({
    queryKey: adminKeys.redirectRules(),
    queryFn: async () => (await adminClient.listRedirectRules()).rules,
  });
}

export function useReplaceRedirectRulesMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rules: RedirectRule[]) => (await adminClient.replaceRedirectRules(rules)).rules,
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.redirectRules() }),
  });
}

export function useOverridesQuery() {
  return useQuery({
    queryKey: adminKeys.overrides(),
    queryFn: async () => (await adminClient.listOverrides()).overrides,
  });
}

export function useCreateOverrideMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminClient.createOverride,
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.overrides() }),
  });
}

export function useUpdateOverrideMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<EndpointOverride> }) =>
      adminClient.updateOverride(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.overrides() }),
  });
}

export function useDeleteOverrideMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminClient.deleteOverride(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.overrides() }),
  });
}



export function useClusterStatusQuery() {
  return useQuery({
    queryKey: [...adminKeys.all, 'cluster-status'],
    queryFn: () => adminClient.getClusterStatus(),
    refetchInterval: 30000,
  });
}

export function useTrafficRoutingQuery() {
  return useQuery({
    queryKey: [...adminKeys.all, 'traffic-routing'],
    queryFn: async () => (await adminClient.listTrafficRouting()).rules,
  });
}

export function useReplaceTrafficRoutingMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rules: import('@/api/types').TrafficRouteRule[]) =>
      adminClient.replaceTrafficRouting(rules),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...adminKeys.all, 'traffic-routing'] }),
  });
}

export function useResetTrafficRoutingMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => adminClient.resetTrafficRouting(),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...adminKeys.all, 'traffic-routing'] }),
  });
}

export function useCrdDiscoverQuery(enabled: boolean) {
  return useQuery({
    queryKey: [...adminKeys.all, 'schemas-discover'],
    queryFn: async () => adminClient.discoverSchemas(),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useSchemaRegistryQuery() {
  return useQuery({
    queryKey: [...adminKeys.all, 'schema-registry'],
    queryFn: async () => (await adminClient.listSchemaRegistry()).entries,
  });
}

export function useImportSchemasMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (crdNames: string[]) => adminClient.importSchemas(crdNames),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...adminKeys.all, 'schema-registry'] });
      qc.invalidateQueries({ queryKey: [...adminKeys.all, 'schemas-discover'] });
    },
  });
}

export function useMockSeedMutation() {
  return useMutation({
    mutationFn: adminClient.mockSeed,
  });
}
