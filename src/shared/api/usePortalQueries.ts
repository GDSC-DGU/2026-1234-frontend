import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
} from '@tanstack/react-query';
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

export const CONVERSATIONS_PAGE_SIZE = 20;

export interface ConversationsPage {
  items: ConversationSummary[];
  hasMore: boolean;
}

export interface RemovedConversationSnapshot {
  removedItem: ConversationSummary;
  removedIndex: number;
}

export interface RemovedInfiniteConversationSnapshot
  extends RemovedConversationSnapshot {
  pageIndex: number;
}

export function flattenConversationPages(
  pages: ConversationsPage[] | undefined
): ConversationSummary[] {
  if (!pages || pages.length === 0) return [];
  const seen = new Set<number>();
  const result: ConversationSummary[] = [];
  for (const page of pages) {
    for (const item of page.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      result.push(item);
    }
  }
  return result;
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

export function removeConversationFromInfiniteCache(
  data: InfiniteData<ConversationsPage, number>,
  convId: number
): {
  next: InfiniteData<ConversationsPage, number>;
  snapshot?: RemovedInfiniteConversationSnapshot;
} {
  let snapshot: RemovedInfiniteConversationSnapshot | undefined;
  let changed = false;
  const nextPages = data.pages.map((page, pageIndex) => {
    const res = removeConversationFromCache(page.items, convId);
    if (res.snapshot) {
      changed = true;
      if (!snapshot) {
        snapshot = { ...res.snapshot, pageIndex };
      }
      return { ...page, items: res.next };
    }
    return page;
  });
  if (!changed) {
    return { next: data };
  }
  return {
    next: { ...data, pages: nextPages },
    snapshot,
  };
}

export function restoreConversationToInfiniteCache(
  data: InfiniteData<ConversationsPage, number> | undefined,
  snapshot: RemovedInfiniteConversationSnapshot
): InfiniteData<ConversationsPage, number> | undefined {
  if (!data || data.pages.length === 0) return data;
  if (
    data.pages.some((p) =>
      p.items.some((c) => c.id === snapshot.removedItem.id)
    )
  ) {
    return data;
  }
  const targetPageIndex = Math.max(
    0,
    Math.min(snapshot.pageIndex, data.pages.length - 1)
  );
  const nextPages = data.pages.map((page, idx) =>
    idx === targetPageIndex
      ? {
          ...page,
          items: restoreConversationToCache(page.items, snapshot),
        }
      : page
  );
  return { ...data, pages: nextPages };
}

export function prependConversationToInfiniteCache(
  data: InfiniteData<ConversationsPage, number> | undefined,
  created: ConversationSummary
): InfiniteData<ConversationsPage, number> {
  if (!data || data.pages.length === 0) {
    return {
      pages: [{ items: [created], hasMore: false }],
      pageParams: [0],
    };
  }
  const nextPages = data.pages.map((page, idx) => {
    const filtered = page.items.filter((c) => c.id !== created.id);
    if (idx === 0) {
      return { ...page, items: [created, ...filtered] };
    }
    return filtered.length === page.items.length
      ? page
      : { ...page, items: filtered };
  });
  return { ...data, pages: nextPages };
}

interface DeleteConversationContext {
  snapshot?: RemovedInfiniteConversationSnapshot;
  ownerUid: string | null;
  userId: number | null;
}

export function useConversationsQuery(userId: number | null) {
  return useInfiniteQuery<
    ConversationsPage,
    Error,
    InfiniteData<ConversationsPage, number>,
    ReturnType<typeof queryKeys.conversations>,
    number
  >({
    queryKey: queryKeys.conversations(userId),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const res = await fetchConversations({
        limit: CONVERSATIONS_PAGE_SIZE + 1,
        offset: pageParam,
      });
      const hasMore = res.items.length > CONVERSATIONS_PAGE_SIZE;
      const items = hasMore
        ? res.items.slice(0, CONVERSATIONS_PAGE_SIZE)
        : res.items;
      return { items, hasMore };
    },
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage.hasMore) return undefined;
      return allPages.reduce((sum, page) => sum + page.items.length, 0);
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
      let snapshot: RemovedInfiniteConversationSnapshot | undefined;
      queryClient.setQueryData<InfiniteData<ConversationsPage, number>>(
        queryKeys.conversations(userId),
        (prev) => {
          if (!prev) return prev;
          const result = removeConversationFromInfiniteCache(prev, convId);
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
      queryClient.setQueryData<InfiniteData<ConversationsPage, number>>(
        queryKeys.conversations(context.userId),
        (prev) => restoreConversationToInfiniteCache(prev, context.snapshot!)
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
  queryClient.setQueryData<InfiniteData<ConversationsPage, number>>(
    queryKeys.conversations(userId),
    (prev) => prependConversationToInfiniteCache(prev, created)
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
