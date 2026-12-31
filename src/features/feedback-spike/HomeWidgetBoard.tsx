import React, { useState } from 'react';
import { PortalApiError } from '../../shared/api/portalApi';
import { formatDurationText } from '../../shared/api/apiClient';
import { useTodayCafeteriaQuery } from '../../shared/api/usePortalQueries';
import { useSavedRoutesQuery } from '../../shared/api/useSavedRoutesQueries';
import { useTimetableQuery } from '../../shared/api/useTimetableQueries';
import { getKstDay } from '../../shared/lib/kstDate';
import { toSafeExternalUrl } from '../../shared/lib/safeUrl';
import type { SavedRouteResponse } from '../../shared/types/api';
import type { Day } from '../../shared/types/timetable';
import { Icon, type IconName } from '../../shared/ui/Icon';
import {
  formatShortDate,
  summarizeCafeteriaMenu,
} from './cafeteriaSummary';
import { MascotProfileSelector } from './MascotProfileSelector';
import {
  calculateFreshmanProgress,
  useFreshmanChecklistStore,
} from './useFreshmanChecklistStore';
import {
  HOME_WIDGET_META,
  type HomeWidgetId,
  useHomeWidgetsStore,
} from './useHomeWidgetsStore';
import { getMascotMeta, useMascotStore } from './useMascotStore';
import {
  SAVED_CATEGORY_LABELS,
  useSavedItemsStore,
} from './useSavedItemsStore';

interface HomeWidgetBoardProps {
  currentUserId: number | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  authError: string | null;
  isInputBusy: boolean;
  composerPlaceholder: string;
  suggestions: Array<{ label: string; icon: IconName }>;
  onSendMessage: (text: string) => void;
  onOpenSavedRoute?: (route: SavedRouteResponse) => void;
  onSignIn: () => void;
}

const DAY_LABELS: Record<Day, string> = {
  MON: '월',
  TUE: '화',
  WED: '수',
  THU: '목',
  FRI: '금',
  SAT: '토',
  SUN: '일',
};

export const HomeWidgetBoard: React.FC<HomeWidgetBoardProps> = ({
  currentUserId,
  isAuthenticated,
  authLoading,
  authError,
  isInputBusy,
  composerPlaceholder,
  suggestions,
  onSendMessage,
  onOpenSavedRoute,
  onSignIn,
}) => {
  const [editing, setEditing] = useState(false);
  const [searchValue, setSearchValue] = useState('');

  const order = useHomeWidgetsStore((s) => s.order);
  const enabled = useHomeWidgetsStore((s) => s.enabled);
  const toggleWidget = useHomeWidgetsStore((s) => s.toggleWidget);
  const moveWidget = useHomeWidgetsStore((s) => s.moveWidget);
  const resetWidgets = useHomeWidgetsStore((s) => s.resetWidgets);

  const savedItems = useSavedItemsStore((s) => s.items);
  const freshmanCheckedIds = useFreshmanChecklistStore((s) => s.checkedIds);
  const mascotId = useMascotStore((s) => s.mascotId);
  const mascot = getMascotMeta(mascotId);

  const visibleWidgets = order.filter((id) => enabled.includes(id));
  const isTimetableVisible = visibleWidgets.includes('timetable');
  const isArchiveVisible = visibleWidgets.includes('archive');
  const isCafeteriaVisible = visibleWidgets.includes('cafeteria');

  const timetableQuery = useTimetableQuery(
    currentUserId,
    isAuthenticated && isTimetableVisible
  );
  const savedRoutesQuery = useSavedRoutesQuery(
    isAuthenticated && isArchiveVisible ? currentUserId : null
  );
  const cafeteriaQuery = useTodayCafeteriaQuery(isCafeteriaVisible);
  const courses = timetableQuery.data?.courses ?? [];
  const todayDay = getKstDay();
  const todayCourses = courses
    .filter((c) => c.day === todayDay)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const freshmanProgress = calculateFreshmanProgress(freshmanCheckedIds.length);

  const handleSearchSubmit = () => {
    const trimmed = searchValue.trim();
    if (!trimmed || isInputBusy) return;
    setSearchValue('');
    onSendMessage(trimmed);
  };

  const renderWidget = (id: HomeWidgetId) => {
    switch (id) {
      case 'search':
        return (
          <section
            key={id}
            aria-label="대화 검색창 위젯"
            className="rounded-2xl bg-sidebar p-4 sm:col-span-2"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-bold text-ink">아코봇에게 물어보기</span>
              <span className="text-[11px] text-muted">길안내 · 학식 · 공지</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-paper px-3 py-2 shadow-xs">
              <input
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    handleSearchSubmit();
                  }
                }}
                placeholder={composerPlaceholder}
                aria-label="위젯 검색창 메시지 입력"
                maxLength={2000}
                disabled={isInputBusy}
                className="min-w-0 flex-1 border-0 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
              />
              <button
                type="button"
                onClick={handleSearchSubmit}
                disabled={isInputBusy || !searchValue.trim()}
                aria-label="메시지 보내기"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border-0 bg-orange text-paper transition-opacity disabled:opacity-40"
              >
                <Icon name="send" size={16} />
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {suggestions.slice(0, 3).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={isInputBusy}
                  onClick={() => onSendMessage(item.label)}
                  className="inline-flex items-center gap-1 rounded-full border-0 bg-paper px-2.5 py-1 text-[11px] font-medium text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
                >
                  <Icon name={item.icon} size={13} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </section>
        );

      case 'timetable': {
        const timetableBadge = !isAuthenticated
          ? { text: '로그인 필요', className: 'bg-orange-soft text-orange' }
          : timetableQuery.isLoading && !timetableQuery.data
            ? { text: '불러오는 중', className: 'bg-paper text-muted' }
            : timetableQuery.isError && !timetableQuery.data
              ? { text: '조회 실패', className: 'bg-paper text-[#c2410c]' }
              : {
                  text: `${courses.length}과목`,
                  className: 'bg-orange-soft text-orange',
                };
        return (
          <section
            key={id}
            aria-label="내 시간표 위젯"
            className="flex flex-col justify-between rounded-2xl bg-sidebar p-4"
          >
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-ink">
                  {todayDay ? `오늘(${DAY_LABELS[todayDay]}) 시간표` : '내 시간표'}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${timetableBadge.className}`}
                >
                  {timetableBadge.text}
                </span>
              </div>

              {!isAuthenticated ? (
                <div className="rounded-xl bg-paper p-3 text-left">
                  <p className="m-0 text-xs text-muted">
                    Google 로그인 후 시간표를 등록하면 다음 수업 길안내까지 바로 연결돼요.
                  </p>
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={onSignIn}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg border-0 bg-orange px-2.5 py-1 text-[11px] font-semibold text-paper"
                  >
                    <span>{authLoading ? '확인 중...' : 'Google 로그인'}</span>
                    <Icon name="arrow" size={12} />
                  </button>
                  {authError && (
                    <p className="mt-1.5 mb-0 text-[11px] text-[#c2410c]">
                      {authError}
                    </p>
                  )}
                </div>
              ) : timetableQuery.isLoading && !timetableQuery.data ? (
                <p className="m-0 rounded-xl bg-paper px-3 py-3 text-xs text-muted">
                  오늘 시간표를 불러오는 중...
                </p>
              ) : timetableQuery.isError && !timetableQuery.data ? (
                <div className="rounded-xl bg-paper p-3 text-left">
                  <p className="m-0 text-xs text-[#c2410c]">
                    시간표를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.
                  </p>
                  <button
                    type="button"
                    disabled={timetableQuery.isFetching}
                    onClick={() => void timetableQuery.refetch()}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-orange-soft hover:text-orange disabled:opacity-50"
                  >
                    {timetableQuery.isFetching ? '불러오는 중...' : '다시 시도'}
                  </button>
                </div>
              ) : todayCourses.length === 0 ? (
                <p className="m-0 rounded-xl bg-paper px-3 py-3 text-xs text-muted">
                  오늘은 예정된 수업이 없어요.
                </p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {todayCourses.slice(0, 3).map((course, idx) => {
                    const placeLabel =
                      course.location?.buildingName ??
                      course.buildingName ??
                      course.room ??
                      '';
                    return (
                      <li
                        key={course.id ?? `${course.name}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2"
                      >
                        <div className="min-w-0">
                          <strong className="block truncate text-xs font-semibold text-ink">
                            {course.name}
                          </strong>
                          <span className="text-[11px] text-muted">
                            {course.startTime}~{course.endTime}
                            {placeLabel ? ` · ${placeLabel}` : ''}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <button
              type="button"
              disabled={isInputBusy}
              onClick={() => onSendMessage('다음 수업 어디야?')}
              className="mt-3 inline-flex w-fit items-center gap-1 rounded-lg border-0 bg-paper px-2.5 py-1.5 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
            >
              <span>다음 수업 길안내</span>
              <Icon name="arrow" size={12} />
            </button>
          </section>
        );
      }

      case 'archive': {
        const serverRoutes = isAuthenticated
          ? (savedRoutesQuery.data ?? [])
          : [];
        const isServerRoutesLoading =
          isAuthenticated &&
          savedRoutesQuery.isLoading &&
          !savedRoutesQuery.data;
        const isServerRoutesError =
          isAuthenticated &&
          savedRoutesQuery.isError &&
          !savedRoutesQuery.data;
        const visibleLocalSaved = isAuthenticated
          ? savedItems.filter((it) => it.category !== 'shortcut')
          : savedItems;
        const totalSavedCount = serverRoutes.length + visibleLocalSaved.length;
        const archiveCountLabel = isServerRoutesLoading
          ? '불러오는 중'
          : isServerRoutesError
            ? visibleLocalSaved.length > 0
              ? `${visibleLocalSaved.length}개+`
              : '조회 실패'
            : `${totalSavedCount}개`;
        const combinedPreview: Array<
          | { kind: 'serverRoute'; key: string; route: SavedRouteResponse }
          | {
              kind: 'local';
              key: string;
              categoryLabel: string;
              title: string;
              prompt?: string;
            }
        > = [
          ...serverRoutes.map((route) => ({
            kind: 'serverRoute' as const,
            key: `srv-route-${route.id}`,
            route,
          })),
          ...visibleLocalSaved.map((item) => ({
            kind: 'local' as const,
            key: item.id,
            categoryLabel: SAVED_CATEGORY_LABELS[item.category],
            title: item.title,
            prompt: item.prompt,
          })),
        ].slice(0, 3);

        return (
          <section
            key={id}
            aria-label="저장함 위젯"
            className="flex flex-col justify-between rounded-2xl bg-sidebar p-4"
          >
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-ink">저장함 바로가기</span>
                <span
                  className={`text-[11px] font-semibold ${
                    isServerRoutesError ? 'text-[#c2410c]' : 'text-muted'
                  }`}
                >
                  {archiveCountLabel}
                </span>
              </div>
              {isServerRoutesError && (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2 text-left">
                  <p className="m-0 text-[11px] text-[#c2410c]">
                    저장한 경로를 불러오지 못했어요.
                  </p>
                  <button
                    type="button"
                    disabled={savedRoutesQuery.isFetching}
                    onClick={() => void savedRoutesQuery.refetch()}
                    className="shrink-0 rounded-lg border-0 bg-sidebar px-2 py-1 text-[10px] font-semibold text-ink hover:bg-orange-soft hover:text-orange disabled:opacity-50"
                  >
                    {savedRoutesQuery.isFetching ? '확인 중...' : '다시 시도'}
                  </button>
                </div>
              )}
              {isServerRoutesLoading && combinedPreview.length === 0 ? (
                <p className="m-0 rounded-xl bg-paper px-3 py-3 text-xs text-muted">
                  저장한 경로를 불러오는 중...
                </p>
              ) : combinedPreview.length === 0 && !isServerRoutesError ? (
                <p className="m-0 rounded-xl bg-paper px-3 py-3 text-xs text-muted">
                  저장된 지름길이나 대화가 아직 없어요.
                </p>
              ) : combinedPreview.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {combinedPreview.map((entry) =>
                    entry.kind === 'serverRoute' ? (
                      <li key={entry.key}>
                        <button
                          type="button"
                          disabled={isInputBusy || !onOpenSavedRoute}
                          onClick={() => onOpenSavedRoute?.(entry.route)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border-0 bg-paper px-3 py-2 text-left transition-colors hover:bg-orange-soft"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-1.5">
                            <span className="shrink-0 rounded bg-orange-soft px-1.5 py-0.5 text-[10px] font-semibold text-orange">
                              경로
                            </span>
                            <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink">
                              {entry.route.title}
                            </span>
                            <span className="shrink-0 text-[10px] text-muted">
                              {formatDurationText(entry.route.totalSeconds)}
                            </span>
                          </div>
                          <span className="shrink-0 text-muted">
                            <Icon name="arrow" size={13} />
                          </span>
                        </button>
                      </li>
                    ) : (
                      <li key={entry.key}>
                        <button
                          type="button"
                          disabled={isInputBusy || !entry.prompt}
                          onClick={() =>
                            entry.prompt && onSendMessage(entry.prompt)
                          }
                          className="flex w-full items-center justify-between gap-2 rounded-xl border-0 bg-paper px-3 py-2 text-left transition-colors hover:bg-orange-soft"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-1.5">
                            <span className="shrink-0 rounded bg-orange-soft px-1.5 py-0.5 text-[10px] font-semibold text-orange">
                              {entry.categoryLabel}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink">
                              {entry.title}
                            </span>
                          </div>
                          <span className="shrink-0 text-muted">
                            <Icon name="arrow" size={13} />
                          </span>
                        </button>
                      </li>
                    )
                  )}
                </ul>
              ) : null}
            </div>
          </section>
        );
      }

      case 'cafeteria': {
        const data = cafeteriaQuery.data;
        const safeUrl = toSafeExternalUrl(data?.url);
        const orderedCafeterias = data
          ? [...data.cafeterias].sort((a, b) => {
              const aOpen = !a.closed && a.meals.length > 0 ? 0 : 1;
              const bOpen = !b.closed && b.meals.length > 0 ? 0 : 1;
              return aOpen - bOpen;
            })
          : [];
        const hasOpenCafeteria = orderedCafeterias.some(
          (c) => !c.closed && c.meals.length > 0
        );
        const cafeteriaErrorMessage =
          cafeteriaQuery.error instanceof PortalApiError
            ? cafeteriaQuery.error.message
            : '학식 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';

        return (
          <section
            key={id}
            aria-label="오늘의 학식 위젯"
            className="flex flex-col justify-between rounded-2xl bg-sidebar p-4"
          >
            <div>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-ink">오늘의 학식</span>
                {data && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      data.stale
                        ? 'bg-orange-soft text-orange'
                        : 'bg-paper text-muted'
                    }`}
                  >
                    {data.stale
                      ? `이전 메뉴 (${formatShortDate(data.date)})`
                      : formatShortDate(data.date)}
                  </span>
                )}
              </div>

              {cafeteriaQuery.isLoading && !data ? (
                <p className="m-0 rounded-xl bg-paper px-3 py-3 text-xs text-muted">
                  오늘의 상록원 메뉴를 불러오는 중...
                </p>
              ) : cafeteriaQuery.isError && !data ? (
                <div className="rounded-xl bg-paper p-3 text-left">
                  <p className="m-0 text-xs text-[#c2410c]">
                    {cafeteriaErrorMessage}
                  </p>
                  <button
                    type="button"
                    disabled={cafeteriaQuery.isFetching}
                    onClick={() => void cafeteriaQuery.refetch()}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-orange-soft hover:text-orange disabled:opacity-50"
                  >
                    {cafeteriaQuery.isFetching ? '불러오는 중...' : '다시 시도'}
                  </button>
                </div>
              ) : !hasOpenCafeteria && data?.note ? (
                <p className="m-0 rounded-xl bg-paper px-3 py-3 text-xs text-muted">
                  {data.note}
                </p>
              ) : orderedCafeterias.length === 0 ? (
                <p className="m-0 rounded-xl bg-paper px-3 py-3 text-xs text-muted">
                  오늘 등록된 학식 메뉴가 없어요.
                </p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {orderedCafeterias.slice(0, 3).map((entry) => {
                    const { summary, mealLabel } = summarizeCafeteriaMenu(entry);
                    return (
                      <li
                        key={entry.name}
                        className="flex items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2"
                      >
                        <div className="min-w-0">
                          <span className="block truncate text-[10px] font-semibold text-orange">
                            {entry.name}
                          </span>
                          <span className="block truncate text-xs font-medium text-ink">
                            {summary}
                          </span>
                        </div>
                        <span className="shrink-0 rounded bg-sidebar px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                          {mealLabel}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isInputBusy}
                onClick={() => onSendMessage('오늘 학생식당 점심 메뉴 알려줘')}
                className="inline-flex w-fit items-center gap-1 rounded-lg border-0 bg-paper px-2.5 py-1.5 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
              >
                <span>전체 학식 물어보기</span>
                <Icon name="arrow" size={12} />
              </button>
              {safeUrl && (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-paper px-2.5 py-1.5 text-[11px] font-semibold text-muted no-underline transition-colors hover:bg-orange-soft hover:text-orange"
                >
                  <span>생협 원문</span>
                  <Icon name="external" size={11} />
                </a>
              )}
            </div>
          </section>
        );
      }

      case 'freshman':
        return (
          <section
            key={id}
            aria-label="신입생 가이드 위젯"
            className="flex flex-col justify-between rounded-2xl bg-sidebar p-4"
          >
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-ink">신입생 입학 준비</span>
                <span className="font-display text-xs font-bold text-orange">
                  {freshmanProgress}%
                </span>
              </div>
              <div className="relative mt-9 mb-2 h-2 w-full rounded-full bg-[#e6e6e3]">
                <div
                  className="h-full rounded-full bg-orange transition-all duration-300"
                  style={{ width: `${freshmanProgress}%` }}
                />
                <img
                  src={mascot.runSrc ?? mascot.src}
                  alt={mascot.name}
                  className="pointer-events-none absolute -top-8 z-10 h-8 w-8 -translate-x-1/2 object-contain transition-all duration-300"
                  style={{
                    left: `${Math.min(94, Math.max(8, freshmanProgress))}%`,
                  }}
                />
              </div>
              <p className="mt-2 mb-0 text-xs text-muted">
                수강신청·동국패스·연강 동선 체크리스트를 관리해요.
              </p>
            </div>
            <button
              type="button"
              disabled={isInputBusy}
              onClick={() => onSendMessage('동국대 신입생 학사 일정 공지 알려줘')}
              className="mt-3 inline-flex w-fit items-center gap-1 rounded-lg border-0 bg-paper px-2.5 py-1.5 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
            >
              <span>신입생 공지 물어보기</span>
              <Icon name="arrow" size={12} />
            </button>
          </section>
        );
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[740px] flex-col items-center px-4 pt-2 pb-6">
      <div className="flex w-full items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-ink">내 캠퍼스 홈 위젯</span>
        </div>
        <button
          type="button"
          onClick={() => setEditing((prev) => !prev)}
          className={`inline-flex items-center gap-1 rounded-lg border-0 px-2.5 py-1 text-xs font-semibold transition-colors ${
            editing
              ? 'bg-orange text-paper'
              : 'bg-sidebar text-[#444] hover:bg-[#f0f0ee]'
          }`}
        >
          <Icon name="edit" size={13} />
          <span>{editing ? '편집 완료' : '위젯 편집'}</span>
        </button>
      </div>

      <MascotProfileSelector />

      {editing && (
        <div className="mb-4 w-full rounded-2xl bg-sidebar p-3.5 ring-1 ring-line">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-ink">
              표시할 위젯 및 순서 설정
            </span>
            <button
              type="button"
              onClick={resetWidgets}
              className="border-0 bg-transparent p-0 text-[11px] font-semibold text-muted hover:text-orange"
            >
              기본값 복원
            </button>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {order.map((id, idx) => {
              const meta = HOME_WIDGET_META[id];
              const checked = enabled.includes(id);
              return (
                <li
                  key={id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleWidget(id)}
                      className="h-4 w-4 accent-[#ef6c26]"
                    />
                    <span className="text-xs font-semibold text-ink">
                      {meta.label}
                    </span>
                    <span className="hidden truncate text-[11px] text-muted sm:inline">
                      {meta.description}
                    </span>
                  </label>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveWidget(id, 'up')}
                      aria-label={`${meta.label} 위로 이동`}
                      className="grid h-6 w-6 place-items-center rounded-md border-0 bg-sidebar text-xs text-ink disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === order.length - 1}
                      onClick={() => moveWidget(id, 'down')}
                      aria-label={`${meta.label} 아래로 이동`}
                      className="grid h-6 w-6 place-items-center rounded-md border-0 bg-sidebar text-xs text-ink disabled:opacity-30"
                    >
                      ↓
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        {visibleWidgets.map((id) => renderWidget(id))}
      </div>
    </div>
  );
};
