import { useMutation, useQuery } from '@tanstack/react-query';
import type { SavedRouteResponse, SaveRouteRequest } from '../types/api';
import { queryClient, queryKeys } from './queryClient';
import {
  deleteSavedRoute,
  fetchSavedRoutes,
  saveRoute,
  startSharingSavedRoute,
  stopSharingSavedRoute,
} from './savedRoutesApi';

export function useSavedRoutesQuery(userId: number | null) {
  return useQuery({
    queryKey: queryKeys.savedRoutes(userId),
    queryFn: async () => {
      const res = await fetchSavedRoutes();
      return res.items;
    },
    enabled: userId !== null,
  });
}

export function useSaveRouteMutation(userId: number | null) {
  return useMutation({
    mutationFn: (body: SaveRouteRequest) => saveRoute(body),
    onSuccess: (saved) => {
      if (userId === null) return;
      queryClient.setQueryData<SavedRouteResponse[]>(
        queryKeys.savedRoutes(userId),
        (prev) =>
          prev ? [saved, ...prev.filter((r) => r.id !== saved.id)] : [saved]
      );
    },
  });
}

export function useDeleteSavedRouteMutation(userId: number | null) {
  return useMutation({
    mutationFn: (routeId: number) => deleteSavedRoute(routeId),
    onSuccess: (_data, routeId) => {
      if (userId === null) return;
      queryClient.setQueryData<SavedRouteResponse[]>(
        queryKeys.savedRoutes(userId),
        (prev) => (prev ? prev.filter((r) => r.id !== routeId) : prev)
      );
    },
  });
}

export function useStartShareSavedRouteMutation(userId: number | null) {
  return useMutation({
    mutationFn: (routeId: number) => startSharingSavedRoute(routeId),
    onSuccess: (updated) => {
      if (userId === null) return;
      queryClient.setQueryData<SavedRouteResponse[]>(
        queryKeys.savedRoutes(userId),
        (prev) =>
          prev
            ? prev.map((r) => (r.id === updated.id ? updated : r))
            : [updated]
      );
    },
  });
}

export function useStopShareSavedRouteMutation(userId: number | null) {
  return useMutation({
    mutationFn: (routeId: number) => stopSharingSavedRoute(routeId),
    onSuccess: (_data, routeId) => {
      if (userId === null) return;
      queryClient.setQueryData<SavedRouteResponse[]>(
        queryKeys.savedRoutes(userId),
        (prev) =>
          prev
            ? prev.map((r) =>
                r.id === routeId ? { ...r, shareToken: null } : r
              )
            : prev
      );
    },
  });
}
