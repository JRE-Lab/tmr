// src/hooks.ts
// React Query hooks over the typed API client. Keys are centralized so the
// "Run farm" mutation can invalidate overview + leads in one place.

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, ApiError } from "./api";
import type { OutcomeStatus } from "./api";

export const keys = {
  overview: ["overview"] as const,
  leads: ["leads"] as const,
  movers: ["movers"] as const,
  lead: (id: string) => ["lead", id] as const,
};

export function useOverview() {
  return useQuery({ queryKey: keys.overview, queryFn: api.overview });
}

export function useLeads() {
  return useQuery({ queryKey: keys.leads, queryFn: api.leads });
}

export function useMovers() {
  return useQuery({ queryKey: keys.movers, queryFn: api.movers });
}

export function useLead(id: string | null) {
  return useQuery({
    queryKey: id ? keys.lead(id) : ["lead", "none"],
    queryFn: () => api.lead(id as string),
    enabled: !!id,
  });
}

// POST /api/runs — show a running state, then refetch overview + leads.
export function useRunFarm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.run,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.overview });
      qc.invalidateQueries({ queryKey: keys.leads });
      qc.invalidateQueries({ queryKey: keys.movers });
    },
  });
}

// POST /api/leads/:id/outcome — endpoint may not exist yet; tolerate a 404 so
// the button still gives feedback during the validation sprint. We swallow the
// 404 inside the mutationFn (returning a soft-ok) rather than in onError, so the
// mutation resolves successfully and the UI can acknowledge the click.
export function useOutcome(id: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      status,
      note,
    }: {
      status: OutcomeStatus;
      note: string;
    }): Promise<{ ok: boolean }> => {
      if (!id) throw new Error("no lead selected");
      try {
        return await api.outcome(id, status, note);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return { ok: false };
        }
        throw err;
      }
    },
    onSuccess: () => {
      if (id) qc.invalidateQueries({ queryKey: keys.lead(id) });
      qc.invalidateQueries({ queryKey: keys.leads });
    },
  });
}
