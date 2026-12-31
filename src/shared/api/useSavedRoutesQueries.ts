import { useMutation, useQuery } from '@tanstack/react-query';
import type { SavedRouteResponse, SaveRouteRequest } from '../types/api';
import { getCurrentFirebaseUser } from './firebaseAuth';
import { queryClient, queryKeys } from './queryClient';
import {
  deleteSavedRoute,
  fetchSavedRoutes,
  SavedRouteApiError,
  saveRoute,
  startSharingSavedRoute,
  stopSharingSavedRoute,
} from './savedRoutesApi';

function isSameActiveOwner(ownerUid: string | null): boolean {
  return Boolean(ownerUid && getCurrentFirebaseUser()?.uid === ownerUid);
}

function removeSavedRouteFromCache(
  userId: number | null,
  routeId: number
): void {
  if (userId === null) return;
  queryClient.setQueryData<SavedRouteResponse[]>(
    queryKeys.savedRoutes(userId),
    (prev) => (prev ? prev.filter((r) => r.id !== routeId) : prev)
  );
}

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

interface SavedRouteMutationContext {
  ownerUid: string | null;
  ownerUserId: number | null;
}

export function useSaveRouteMutation(userId: number | null) {
  return useMutation({
    mutationFn: (body: SaveRouteRequest) => saveRoute(body),
    onMutate: (): SavedRouteMutationContext => ({
      ownerUid: getCurrentFirebaseUser()?.uid ?? null,
      ownerUserId: userId,
    }),
    onSuccess: (saved, _body, context) => {
      if (
        !context ||
        context.ownerUserId === null ||
        !isSameActiveOwner(context.ownerUid)
      ) {
        return;
      }
      queryClient.setQueryData<SavedRouteResponse[]>(
        queryKeys.savedRoutes(context.ownerUserId),
        (prev) =>
          prev ? [saved, ...prev.filter((r) => r.id !== saved.id)] : [saved]
      );
    },
  });
}

export function useDeleteSavedRouteMutation(userId: number | null) {
  return useMutation({
    mutationFn: (routeId: number) => deleteSavedRoute(routeId),
    onMutate: (): SavedRouteMutationContext => ({
      ownerUid: getCurrentFirebaseUser()?.uid ?? null,
      ownerUserId: userId,
    }),
    onSuccess: (_data, routeId, context) => {
      if (
        !context ||
        context.ownerUserId === null ||
        !isSameActiveOwner(context.ownerUid)
      ) {
        return;
      }
      removeSavedRouteFromCache(context.ownerUserId, routeId);
    },
    onError: (err, routeId, context) => {
      if (
        err instanceof SavedRouteApiError &&
        err.code === 'SAVED_ROUTE_NOT_FOUND' &&
        context &&
        context.ownerUserId !== null &&
        isSameActiveOwner(context.ownerUid)
      ) {
        removeSavedRouteFromCache(context.ownerUserId, routeId);
      }
    },
  });
}

export function useStartShareSavedRouteMutation(userId: number | null) {
  return useMutation({
    mutationFn: (routeId: number) => startSharingSavedRoute(routeId),
    onMutate: (): SavedRouteMutationContext => ({
      ownerUid: getCurrentFirebaseUser()?.uid ?? null,
      ownerUserId: userId,
    }),
    onSuccess: (updated, _routeId, context) => {
      if (
        !context ||
        context.ownerUserId === null ||
        !isSameActiveOwner(context.ownerUid)
      ) {
        return;
      }
      queryClient.setQueryData<SavedRouteResponse[]>(
        queryKeys.savedRoutes(context.ownerUserId),
        (prev) =>
          prev
            ? prev.map((r) => (r.id === updated.id ? updated : r))
            : [updated]
      );
    },
    onError: (err, routeId, context) => {
      if (
        err instanceof SavedRouteApiError &&
        err.code === 'SAVED_ROUTE_NOT_FOUND' &&
        context &&
        context.ownerUserId !== null &&
        isSameActiveOwner(context.ownerUid)
      ) {
        removeSavedRouteFromCache(context.ownerUserId, routeId);
      }
    },
  });
}

export function useStopShareSavedRouteMutation(userId: number | null) {
  return useMutation({
    mutationFn: (routeId: number) => stopSharingSavedRoute(routeId),
    onMutate: (): SavedRouteMutationContext => ({
      ownerUid: getCurrentFirebaseUser()?.uid ?? null,
      ownerUserId: userId,
    }),
    onSuccess: (_data, routeId, context) => {
      if (
        !context ||
        context.ownerUserId === null ||
        !isSameActiveOwner(context.ownerUid)
      ) {
        return;
      }
      queryClient.setQueryData<SavedRouteResponse[]>(
        queryKeys.savedRoutes(context.ownerUserId),
        (prev) =>
          prev
            ? prev.map((r) =>
                r.id === routeId ? { ...r, shareToken: null } : r
              )
            : prev
      );
    },
    onError: (err, routeId, context) => {
      if (
        err instanceof SavedRouteApiError &&
        err.code === 'SAVED_ROUTE_NOT_FOUND' &&
        context &&
        context.ownerUserId !== null &&
        isSameActiveOwner(context.ownerUid)
      ) {
        removeSavedRouteFromCache(context.ownerUserId, routeId);
      }
    },
  });
}
