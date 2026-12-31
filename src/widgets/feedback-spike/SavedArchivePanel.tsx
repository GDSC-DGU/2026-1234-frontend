import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SAVED_CATEGORY_LABELS,
  type SavedCategory,
  useSavedItemsStore,
} from '../../features/feedback-spike/useSavedItemsStore';
import { formatDurationText } from '../../shared/api/apiClient';
import {
  buildSharedRouteUrl,
  SavedRouteApiError,
} from '../../shared/api/savedRoutesApi';
import {
  useDeleteSavedRouteMutation,
  useSavedRoutesQuery,
  useStartShareSavedRouteMutation,
  useStopShareSavedRouteMutation,
} from '../../shared/api/useSavedRoutesQueries';
import type { SavedRouteResponse } from '../../shared/types/api';
import { Icon } from '../../shared/ui/Icon';

interface SavedArchivePanelProps {
  currentUserId?: number | null;
  isChatCollapsed?: boolean;
  onToggleChatCollapsed?: () => void;
  onClose: () => void;
  onSelectPrompt: (prompt: string) => void;
  onOpenSavedRoute?: (route: SavedRouteResponse) => void;
}

const FILTER_TABS: Array<SavedCategory | 'all'> = [
  'all',
  'shortcut',
  'chat',
  'notice',
  'timetable',
];

const EDITABLE_CATEGORIES: SavedCategory[] = [
  'shortcut',
  'chat',
  'notice',
  'timetable',
];

export const SavedArchivePanel: React.FC<SavedArchivePanelProps> = ({
  currentUserId = null,
  isChatCollapsed = false,
  onToggleChatCollapsed,
  onClose,
  onSelectPrompt,
  onOpenSavedRoute,
}) => {
  const items = useSavedItemsStore((s) => s.items);
  const saveItem = useSavedItemsStore((s) => s.saveItem);
  const removeItem = useSavedItemsStore((s) => s.removeItem);
  const updateCategory = useSavedItemsStore((s) => s.updateCategory);

  const isAuthenticated = currentUserId !== null;
  const savedRoutesQuery = useSavedRoutesQuery(currentUserId);
  const deleteRouteMutation = useDeleteSavedRouteMutation(currentUserId);
  const startShareMutation = useStartShareSavedRouteMutation(currentUserId);
  const stopShareMutation = useStopShareSavedRouteMutation(currentUserId);

  const [activeTab, setActiveTab] = useState<SavedCategory | 'all'>('all');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSummary, setDraftSummary] = useState('');
  const [draftCategory, setDraftCategory] = useState<SavedCategory>(
    isAuthenticated ? 'chat' : 'shortcut'
  );
  const [copiedRouteId, setCopiedRouteId] = useState<number | null>(null);
  const [manualShareLink, setManualShareLink] = useState<{
    routeId: number;
    url: string;
  } | null>(null);
  const [routeActionError, setRouteActionError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const editableCategories = useMemo<SavedCategory[]>(
    () =>
      isAuthenticated
        ? EDITABLE_CATEGORIES.filter((cat) => cat !== 'shortcut')
        : EDITABLE_CATEGORIES,
    [isAuthenticated]
  );

  useEffect(() => {
    setRouteActionError(null);
    setCopiedRouteId(null);
    setManualShareLink(null);
    if (isAuthenticated) {
      setDraftCategory((prev) => (prev === 'shortcut' ? 'chat' : prev));
    }
  }, [currentUserId, isAuthenticated]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const serverRoutes = useMemo(
    () => (isAuthenticated ? (savedRoutesQuery.data ?? []) : []),
    [isAuthenticated, savedRoutesQuery.data]
  );

  // 로그인 상태에서는 경로(shortcut) 카테고리를 서버 저장 경로(/api/v1/saved-routes)로 대체한다
  const localVisibleItems = useMemo(
    () =>
      isAuthenticated
        ? items.filter((it) => it.category !== 'shortcut')
        : items,
    [isAuthenticated, items]
  );

  const filteredItems = useMemo(
    () =>
      activeTab === 'all'
        ? localVisibleItems
        : activeTab === 'shortcut' && isAuthenticated
        ? []
        : localVisibleItems.filter((it) => it.category === activeTab),
    [activeTab, isAuthenticated, localVisibleItems]
  );

  const showServerRoutesSection =
    isAuthenticated && (activeTab === 'all' || activeTab === 'shortcut');

  const handleCopyShareLink = async (route: SavedRouteResponse) => {
    setRouteActionError(null);
    let shareUrl: string;
    try {
      const target = route.shareToken
        ? route
        : await startShareMutation.mutateAsync(route.id);
      if (!target.shareToken) return;
      shareUrl = buildSharedRouteUrl(target.shareToken);
    } catch (err) {
      setRouteActionError(
        err instanceof SavedRouteApiError
          ? err.message
          : '공유 링크를 생성하지 못했어요.'
      );
      return;
    }

    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setManualShareLink((prev) => (prev?.routeId === route.id ? null : prev));
      setCopiedRouteId(route.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedRouteId(null);
        copyTimerRef.current = null;
      }, 2200);
    } else {
      setCopiedRouteId(null);
      setManualShareLink({ routeId: route.id, url: shareUrl });
    }
  };

  const handleStopShare = async (routeId: number) => {
    setRouteActionError(null);
    try {
      await stopShareMutation.mutateAsync(routeId);
      if (copiedRouteId === routeId) setCopiedRouteId(null);
      setManualShareLink((prev) => (prev?.routeId === routeId ? null : prev));
    } catch (err) {
      setRouteActionError(
        err instanceof SavedRouteApiError
          ? err.message
          : '공유를 끄지 못했어요.'
      );
    }
  };

  const handleDeleteServerRoute = async (routeId: number) => {
    setRouteActionError(null);
    try {
      await deleteRouteMutation.mutateAsync(routeId);
      setManualShareLink((prev) => (prev?.routeId === routeId ? null : prev));
    } catch (err) {
      setRouteActionError(
        err instanceof SavedRouteApiError
          ? err.message
          : '저장한 경로를 삭제하지 못했어요.'
      );
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    if (!title) return;
    const safeCategory: SavedCategory =
      isAuthenticated && draftCategory === 'shortcut' ? 'chat' : draftCategory;
    saveItem({
      category: safeCategory,
      title,
      summary: draftSummary.trim() || '직접 추가한 저장 항목',
      prompt: title,
    });
    setDraftTitle('');
    setDraftSummary('');
    setIsAddOpen(false);
  };

  return (
    <aside className="artifact" aria-label="내 저장함 및 카테고리 분류">
      <header className="flex min-h-[60px] shrink-0 items-center justify-between gap-3 border-b border-line bg-paper px-5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {onToggleChatCollapsed && (
            <button
              type="button"
              onClick={onToggleChatCollapsed}
              aria-pressed={isChatCollapsed}
              aria-label={isChatCollapsed ? '대화창 펼치기' : '대화창 접기'}
              title={isChatCollapsed ? '대화창 펼치기' : '대화창 접기'}
              className={`hidden h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border-0 text-xs font-semibold transition-colors min-[761px]:inline-flex ${
                isChatCollapsed
                  ? 'bg-orange-soft px-2.5 text-orange hover:bg-[#ffe6d6]'
                  : 'w-8 bg-sidebar text-[#555] hover:bg-[#f0f0ee] hover:text-ink'
              }`}
            >
              <Icon name="panelLeft" size={16} />
              {isChatCollapsed && <span>대화 열기</span>}
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="m-0 truncate text-base font-bold tracking-[-0.4px] text-ink">
                저장함
              </h2>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsAddOpen((prev) => !prev)}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border-0 px-2.5 text-xs font-semibold transition-colors ${
              isAddOpen
                ? 'bg-orange-soft text-orange'
                : 'bg-sidebar text-[#444] hover:bg-[#f0f0ee] hover:text-ink'
            }`}
          >
            <Icon name="plus" size={14} />
            <span>직접 추가</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="저장함 닫기"
            className="grid h-8 w-8 place-items-center rounded-full border-0 bg-transparent text-[#555] transition-colors hover:bg-[#f0f0ee] hover:text-ink"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      </header>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line bg-paper px-5 py-3">
        {FILTER_TABS.map((tab) => {
          const count =
            tab === 'all'
              ? serverRoutes.length + localVisibleItems.length
              : tab === 'shortcut' && isAuthenticated
              ? serverRoutes.length
              : localVisibleItems.filter((it) => it.category === tab).length;
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`inline-flex items-center gap-1.5 rounded-lg border-0 px-3 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-orange-soft text-orange'
                  : 'bg-sidebar text-[#555] hover:bg-[#f0f0ee] hover:text-ink'
              }`}
            >
              <span>{SAVED_CATEGORY_LABELS[tab]}</span>
              <span className="font-display text-[11px] opacity-75">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {isAddOpen && (
        <form
          onSubmit={handleAddSubmit}
          className="flex shrink-0 flex-col gap-2.5 border-b border-line bg-sidebar px-5 py-3.5"
        >
          <div className="flex flex-wrap gap-1.5">
            {editableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setDraftCategory(cat)}
                className={`rounded-md border-0 px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  draftCategory === cat
                    ? 'bg-ink text-paper'
                    : 'bg-paper text-[#555] hover:bg-[#f0f0ee]'
                }`}
              >
                {SAVED_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
          <input
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="저장할 제목 (예: 학림관 → 명진관 지름길)"
            className="h-9 rounded-lg border-0 bg-paper px-3 text-xs text-ink outline-none placeholder:text-[#999]"
          />
          <input
            value={draftSummary}
            onChange={(e) => setDraftSummary(e.target.value)}
            placeholder="메모 (선택)"
            className="h-9 rounded-lg border-0 bg-paper px-3 text-xs text-ink outline-none placeholder:text-[#999]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="rounded-lg border-0 bg-paper px-3 py-1.5 text-xs font-medium text-[#555] hover:bg-[#f0f0ee]"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-lg border-0 bg-ink px-3.5 py-1.5 text-xs font-semibold text-paper hover:bg-[#333]"
            >
              저장
            </button>
          </div>
        </form>
      )}

      <div className="flex-1 overflow-y-auto bg-paper px-5 py-2">
        {showServerRoutesSection && (
          <section aria-label="서버 저장 경로" className="mb-2">
            {routeActionError && (
              <p
                role="alert"
                className="mt-2 mb-2 rounded-lg bg-[#fef2f2] px-3 py-2 text-xs text-[#b91c1c]"
              >
                {routeActionError}
              </p>
            )}
            {savedRoutesQuery.isLoading && !savedRoutesQuery.data ? (
              <p className="py-6 text-center text-xs text-muted">
                저장한 경로를 불러오는 중...
              </p>
            ) : savedRoutesQuery.isError && !savedRoutesQuery.data ? (
              <div className="my-3 rounded-xl bg-sidebar p-3.5 text-center">
                <p className="m-0 text-xs text-[#c2410c]">
                  저장한 경로를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.
                </p>
                <button
                  type="button"
                  disabled={savedRoutesQuery.isFetching}
                  onClick={() => void savedRoutesQuery.refetch()}
                  className="mt-2 rounded-lg border-0 bg-paper px-3 py-1 text-xs font-semibold text-ink hover:bg-orange-soft hover:text-orange disabled:opacity-50"
                >
                  {savedRoutesQuery.isFetching ? '불러오는 중...' : '다시 시도'}
                </button>
              </div>
            ) : serverRoutes.length > 0 ? (
              <ul className="m-0 list-none p-0">
                {serverRoutes.map((route) => {
                  const isCopied = copiedRouteId === route.id;
                  const optionBadges: string[] = [];
                  if (route.options.mode === 'EASIEST') {
                    optionBadges.push('편한 길');
                  }
                  if (route.options.avoidRoad) optionBadges.push('차도 회피');
                  if (route.options.avoidStairs) optionBadges.push('계단 회피');
                  return (
                    <li
                      key={`srv-route-${route.id}`}
                      className="flex flex-col gap-2 border-b border-line py-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-orange-soft px-2 py-0.5 text-[11px] font-semibold text-orange">
                              저장 경로
                            </span>
                            <span className="font-display text-[11px] font-semibold text-muted">
                              {formatDurationText(route.totalSeconds)}
                            </span>
                            {optionBadges.map((badge) => (
                              <span
                                key={badge}
                                className="rounded-md bg-sidebar px-1.5 py-0.5 text-[10px] font-medium text-[#555]"
                              >
                                {badge}
                              </span>
                            ))}
                            {route.shareToken && (
                              <span className="rounded-md bg-[#ecfdf5] px-1.5 py-0.5 text-[10px] font-semibold text-[#047857]">
                                공유 중
                              </span>
                            )}
                          </div>
                          <strong className="block text-[13px] font-semibold text-ink">
                            {route.title}
                          </strong>
                          <p className="mt-0.5 mb-0 text-xs text-muted">
                            {route.from.name} → {route.to.name}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={deleteRouteMutation.isPending}
                          onClick={() => void handleDeleteServerRoute(route.id)}
                          aria-label="저장한 경로 삭제"
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-0 bg-transparent text-[#888] transition-colors hover:bg-[#f0f0ee] hover:text-ink disabled:opacity-40"
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {onOpenSavedRoute && (
                          <button
                            type="button"
                            onClick={() => onOpenSavedRoute(route)}
                            className="inline-flex items-center gap-1 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
                          >
                            <span>지도에서 보기</span>
                            <Icon name="arrow" size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={startShareMutation.isPending}
                          onClick={() => void handleCopyShareLink(route)}
                          className={`inline-flex items-center gap-1 rounded-lg border-0 px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            isCopied
                              ? 'bg-orange-soft text-orange'
                              : 'bg-sidebar text-[#444] hover:bg-orange-soft hover:text-orange'
                          }`}
                        >
                          <span>
                            {isCopied
                              ? '링크 복사됨'
                              : route.shareToken
                              ? '공유 링크 복사'
                              : '공유 링크 만들기'}
                          </span>
                        </button>
                        {route.shareToken && (
                          <button
                            type="button"
                            disabled={stopShareMutation.isPending}
                            onClick={() => void handleStopShare(route.id)}
                            className="inline-flex items-center gap-1 rounded-lg border-0 bg-transparent px-2 py-1 text-[11px] font-medium text-muted transition-colors hover:bg-sidebar hover:text-ink disabled:opacity-50"
                          >
                            공유 끄기
                          </button>
                        )}
                      </div>
                      {manualShareLink?.routeId === route.id && (
                        <div className="mt-1 flex items-center gap-2 rounded-lg bg-sidebar px-2.5 py-1.5">
                          <input
                            type="text"
                            readOnly
                            value={manualShareLink.url}
                            onFocus={(e) => e.currentTarget.select()}
                            aria-label="공유 링크 주소"
                            className="min-w-0 flex-1 border-0 bg-transparent text-[11px] text-ink outline-none"
                          />
                          <span className="shrink-0 text-[10px] text-muted">
                            직접 복사
                          </span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>
        )}

        {filteredItems.length === 0 &&
        (!showServerRoutesSection ||
          (serverRoutes.length === 0 &&
            !savedRoutesQuery.isLoading &&
            !savedRoutesQuery.isError)) ? (
          <div className="py-14 text-center text-xs text-muted">
            <p className="m-0 font-medium text-[#555]">
              이 카테고리에 저장된 항목이 없어요.
            </p>
            <p className="mt-1.5 text-[11px]">
              채팅 답변이나 지도 경로에서 저장 버튼을 눌러 모아둘 수 있어요.
            </p>
          </div>
        ) : (
          <ul className="m-0 list-none p-0">
            {filteredItems.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 border-b border-line py-3.5 last:border-b-0"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2">
                      <select
                        aria-label="카테고리 변경"
                        value={item.category}
                        onChange={(e) =>
                          updateCategory(
                            item.id,
                            e.target.value as SavedCategory
                          )
                        }
                        className="rounded-md border-0 bg-orange-soft px-2 py-0.5 text-[11px] font-semibold text-orange outline-none"
                      >
                        {editableCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {SAVED_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                      <span className="font-display text-[11px] text-muted">
                        {item.createdAt}
                      </span>
                    </div>
                    <strong className="block text-[13px] font-semibold text-ink">
                      {item.title}
                    </strong>
                    <p className="mt-1 mb-0 text-xs leading-relaxed text-[#555]">
                      {item.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label="저장 항목 삭제"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-0 bg-transparent text-[#888] transition-colors hover:bg-[#f0f0ee] hover:text-ink"
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>

                {item.prompt && (
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => onSelectPrompt(item.prompt!)}
                      className="inline-flex items-center gap-1 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
                    >
                      <span>채팅에서 다시 보기</span>
                      <Icon name="arrow" size={13} />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
};
