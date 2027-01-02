import type { InfiniteData } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { ConversationSummary } from '../types/portal';
import {
  type ConversationsPage,
  flattenConversationPages,
  prependConversationToInfiniteCache,
  removeConversationFromCache,
  removeConversationFromInfiniteCache,
  restoreConversationIfPresent,
  restoreConversationToCache,
  restoreConversationToInfiniteCache,
} from './usePortalQueries';

function makeConv(id: number, title = `대화 ${id}`): ConversationSummary {
  return {
    id,
    title,
    createdAt: '2026-12-16T00:00:00Z',
    updatedAt: '2026-12-16T00:00:00Z',
  };
}

describe('conversation optimistic delete cache helpers', () => {
  it('대상 대화를 목록에서 제거하고 원래 위치 스냅샷을 반환한다', () => {
    const list = [makeConv(1), makeConv(2), makeConv(3)];

    const result = removeConversationFromCache(list, 2);

    expect(result.next.map((c) => c.id)).toEqual([1, 3]);
    expect(result.snapshot).toEqual({
      removedItem: list[1],
      removedIndex: 1,
    });
  });

  it('존재하지 않는 ID를 제거할 때는 원본 목록을 유지하고 스냅샷을 반환하지 않는다', () => {
    const list = [makeConv(1), makeConv(2)];

    const result = removeConversationFromCache(list, 999);

    expect(result.next).toBe(list);
    expect(result.snapshot).toBeUndefined();
  });

  it('삭제 실패 시 스냅샷을 원래 인덱스 위치에 복원한다', () => {
    const list = [makeConv(1), makeConv(2), makeConv(3)];
    const { next, snapshot } = removeConversationFromCache(list, 2);

    expect(snapshot).toBeDefined();
    const restored = restoreConversationToCache(next, snapshot!);

    expect(restored.map((c) => c.id)).toEqual([1, 2, 3]);
  });

  it('동시 다건 삭제 중 일부만 복원할 때 남은 목록 범위에 맞춰 안전하게 복원한다', () => {
    const list = [makeConv(1), makeConv(2), makeConv(3)];
    const afterFirst = removeConversationFromCache(list, 3);
    const afterSecond = removeConversationFromCache(afterFirst.next, 2);

    // 2번은 삭제 유지, 3번(원래 index 2)만 실패해 복원
    const restored = restoreConversationToCache(
      afterSecond.next,
      afterFirst.snapshot!
    );

    expect(restored.map((c) => c.id)).toEqual([1, 3]);
  });

  it('이미 같은 ID가 목록에 있으면 중복 복원하지 않는다', () => {
    const conv2 = makeConv(2);
    const list = [makeConv(1), conv2];

    const restored = restoreConversationToCache(list, {
      removedItem: conv2,
      removedIndex: 1,
    });

    expect(restored).toBe(list);
  });

  it('로그아웃 등으로 캐시가 비워진 상태(undefined)에서는 복원하지 않는다', () => {
    const conv1 = makeConv(1);

    const restored = restoreConversationIfPresent(undefined, {
      removedItem: conv1,
      removedIndex: 0,
    });

    expect(restored).toBeUndefined();
  });

  it('마지막 1개 대화 삭제 실패 시 빈 배열 캐시에는 정상 복원한다', () => {
    const conv1 = makeConv(1);
    const { next, snapshot } = removeConversationFromCache([conv1], 1);

    expect(next).toEqual([]);
    const restored = restoreConversationIfPresent(next, snapshot!);

    expect(restored).toEqual([conv1]);
  });
});

describe('conversation infinite pagination cache helpers', () => {
  it('여러 페이지의 대화를 중복 ID 없이 순서대로 평탄화한다', () => {
    const pages: ConversationsPage[] = [
      { items: [makeConv(3), makeConv(2)], hasMore: true },
      { items: [makeConv(2), makeConv(1)], hasMore: false },
    ];

    expect(flattenConversationPages(pages).map((c) => c.id)).toEqual([3, 2, 1]);
  });

  it('특정 페이지의 대화를 낙관적 삭제 후 실패 시 원래 페이지·위치로 복원한다', () => {
    const data: InfiniteData<ConversationsPage, number> = {
      pages: [
        { items: [makeConv(4), makeConv(3)], hasMore: true },
        { items: [makeConv(2), makeConv(1)], hasMore: false },
      ],
      pageParams: [0, 2],
    };

    const { next, snapshot } = removeConversationFromInfiniteCache(data, 2);
    expect(snapshot).toEqual({
      removedItem: makeConv(2),
      pageIndex: 1,
      removedIndex: 0,
    });
    expect(flattenConversationPages(next.pages).map((c) => c.id)).toEqual([
      4, 3, 1,
    ]);

    const restored = restoreConversationToInfiniteCache(next, snapshot!);
    expect(flattenConversationPages(restored?.pages).map((c) => c.id)).toEqual([
      4, 3, 2, 1,
    ]);
  });

  it('새 대화를 첫 페이지 맨 앞에 추가하고 기존 페이지의 중복 항목을 제거한다', () => {
    const data: InfiniteData<ConversationsPage, number> = {
      pages: [
        { items: [makeConv(3), makeConv(2)], hasMore: true },
        { items: [makeConv(1)], hasMore: false },
      ],
      pageParams: [0, 2],
    };

    const updated = prependConversationToInfiniteCache(data, makeConv(1, '갱신'));
    expect(updated.pages[0].items.map((c) => c.id)).toEqual([1, 3, 2]);
    expect(updated.pages[1].items).toEqual([]);
  });
});
