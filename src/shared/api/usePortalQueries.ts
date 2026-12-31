import { useMutation, useQuery } from '@tanstack/react-query';
import type { ConversationSummary } from '../types/portal';
import { getCurrentFirebaseUser } from './firebaseAuth';
import {
  deleteConversation,
  fetchConversations,
  fetchMySettings,
  fetchTodayCafeteria,
  PortalApiError,
} from './portalApi';
import { queryClient, queryKeys } from './queryClient';

const DELETE_CONVERSATION_MUTATION_KEY = ['deleteConversation'] as const;

export interface RemovedConversationSnapshot {
  removedItem: ConversationSummary;
  removedIndex: number;
}

export function removeConversationFromCache(
  list: ConversationSummary[],
  convId: number
): {
  next: ConversationSummary[];
  snapshot?: RemovedConversationSnapshot;
} {
  const removedIndex = list.findIndex((c) => c.id === convId);
  if (removedIndex === -1) {
    return { next: list };
  }
  return {
    next: [...list.slice(0, removedIndex), ...list.slice(removedIndex + 1)],
    snapshot: {
      removedItem: list[removedIndex],
      removedIndex,
    },
  };
}

export function restoreConversationToCache(
  list: ConversationSummary[],
  snapshot: RemovedConversationSnapshot
): ConversationSummary[] {
  if (list.some((c) => c.id === snapshot.removedItem.id)) {
    return list;
  }
  const insertAt = Math.max(0, Math.min(snapshot.removedIndex, list.length));
  return [
    ...list.slice(0, insertAt),
    snapshot.removedItem,
    ...list.slice(insertAt),
  ];
}

export function restoreConversationIfPresent(
  list: ConversationSummary[] | undefined,
  snapshot: RemovedConversationSnapshot
): ConversationSummary[] | undefined {
  if (!list) return list;
  return restoreConversationToCache(list, snapshot);
}

interface DeleteConversationContext {
  snapshot?: RemovedConversationSnapshot;
  ownerUid: string | null;
}

export function useConversationsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.conversations(),
    queryFn: async () => {
      const res = await fetchConversations();
      return res.items;
    },
    enabled,
  });
}

export function useUserSettingsQuery(userId: number | null) {
  return useQuery({
    queryKey: queryKeys.userSettings(userId),
    queryFn: fetchMySettings,
    enabled: userId !== null,
  });
}

export function useTodayCafeteriaQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.todayCafeteria(),
    queryFn: fetchTodayCafeteria,
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useDeleteConversationMutation() {
  return useMutation({
    mutationKey: DELETE_CONVERSATION_MUTATION_KEY,
    mutationFn: (convId: number) => deleteConversation(convId),
    onMutate: async (convId): Promise<DeleteConversationContext> => {
      const ownerUid = getCurrentFirebaseUser()?.uid ?? null;
      await queryClient.cancelQueries({ queryKey: queryKeys.conversations() });
      if (!ownerUid || getCurrentFirebaseUser()?.uid !== ownerUid) {
        return { ownerUid };
      }
      let snapshot: RemovedConversationSnapshot | undefined;
      queryClient.setQueryData<ConversationSummary[]>(
        queryKeys.conversations(),
        (prev) => {
          if (!prev) return prev;
          const result = removeConversationFromCache(prev, convId);
          snapshot = result.snapshot;
          return result.next;
        }
      );
      return { snapshot, ownerUid };
    },
    onError: (err, _convId, context) => {
      if (
        err instanceof PortalApiError &&
        err.code === 'CONVERSATION_NOT_FOUND'
      ) {
        return;
      }
      if (!context?.snapshot) return;
      if (
        !context.ownerUid ||
        getCurrentFirebaseUser()?.uid !== context.ownerUid
      ) {
        return;
      }
      queryClient.setQueryData<ConversationSummary[]>(
        queryKeys.conversations(),
        (prev) => restoreConversationIfPresent(prev, context.snapshot!)
      );
    },
    onSettled: (_data, _error, _convId, context) => {
      if (
        !context?.ownerUid ||
        getCurrentFirebaseUser()?.uid !== context.ownerUid
      ) {
        return;
      }
      if (
        queryClient.isMutating({
          mutationKey: DELETE_CONVERSATION_MUTATION_KEY,
        }) <= 1
      ) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.conversations(),
        });
      }
    },
  });
}

export function prependConversationCache(created: ConversationSummary): void {
  queryClient.setQueryData<ConversationSummary[]>(
    queryKeys.conversations(),
    (prev) =>
      prev
        ? [created, ...prev.filter((c) => c.id !== created.id)]
        : [created]
  );
}

export function invalidateConversationsCache(): Promise<void> {
  return queryClient.invalidateQueries({
    queryKey: queryKeys.conversations(),
  });
}
