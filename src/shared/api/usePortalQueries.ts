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
  userId: number | null;
}

export function useConversationsQuery(userId: number | null) {
  return useQuery({
    queryKey: queryKeys.conversations(userId),
    queryFn: async () => {
      const res = await fetchConversations();
      return res.items;
    },
    enabled: userId !== null,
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

export function useDeleteConversationMutation(userId: number | null) {
  return useMutation({
    mutationKey: DELETE_CONVERSATION_MUTATION_KEY,
    mutationFn: (convId: number) => deleteConversation(convId),
    onMutate: async (convId): Promise<DeleteConversationContext> => {
      const ownerUid = getCurrentFirebaseUser()?.uid ?? null;
      await queryClient.cancelQueries({
        queryKey: queryKeys.conversations(userId),
      });
      if (
        userId === null ||
        !ownerUid ||
        getCurrentFirebaseUser()?.uid !== ownerUid
      ) {
        return { ownerUid, userId };
      }
      let snapshot: RemovedConversationSnapshot | undefined;
      queryClient.setQueryData<ConversationSummary[]>(
        queryKeys.conversations(userId),
        (prev) => {
          if (!prev) return prev;
          const result = removeConversationFromCache(prev, convId);
          snapshot = result.snapshot;
          return result.next;
        }
      );
      return { snapshot, ownerUid, userId };
    },
    onError: (err, _convId, context) => {
      if (
        err instanceof PortalApiError &&
        err.code === 'CONVERSATION_NOT_FOUND'
      ) {
        return;
      }
      if (!context?.snapshot || context.userId === null) return;
      if (
        !context.ownerUid ||
        getCurrentFirebaseUser()?.uid !== context.ownerUid
      ) {
        return;
      }
      queryClient.setQueryData<ConversationSummary[]>(
        queryKeys.conversations(context.userId),
        (prev) => restoreConversationIfPresent(prev, context.snapshot!)
      );
    },
    onSettled: (_data, _error, _convId, context) => {
      if (
        !context?.ownerUid ||
        context.userId === null ||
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
          queryKey: queryKeys.conversations(context.userId),
        });
      }
    },
  });
}

export function prependConversationCache(
  userId: number | null,
  created: ConversationSummary
): void {
  if (userId === null) return;
  queryClient.setQueryData<ConversationSummary[]>(
    queryKeys.conversations(userId),
    (prev) =>
      prev
        ? [created, ...prev.filter((c) => c.id !== created.id)]
        : [created]
  );
}

export function invalidateConversationsCache(
  userId?: number | null
): Promise<void> {
  return queryClient.invalidateQueries({
    queryKey:
      userId !== undefined ? queryKeys.conversations(userId) : ['conversations'],
  });
}
