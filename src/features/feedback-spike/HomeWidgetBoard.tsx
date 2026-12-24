import React, { useState } from 'react';
import { useTimetableQuery } from '../../shared/api/useTimetableQueries';
import type { Day } from '../../shared/types/timetable';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { MascotProfileSelector } from './MascotProfileSelector';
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
  isAuthenticated: boolean;
  authLoading: boolean;
  authError: string | null;
  isInputBusy: boolean;
  composerPlaceholder: string;
  suggestions: Array<{ label: string; icon: IconName }>;
  onSendMessage: (text: string) => void;
  onSignIn: () => void;
}

const WEEKDAY_MAP: Partial<Record<number, Day>> = {
  0: 'SUN',
  1: 'MON',
  2: 'TUE',
  3: 'WED',
  4: 'THU',
  5: 'FRI',
  6: 'SAT',
};

const DAY_LABELS: Record<Day, string> = {
  MON: '월',
  TUE: '화',
  WED: '수',
  THU: '목',
  FRI: '금',
  SAT: '토',
  SUN: '일',
};

const SAMPLE_CAFETERIA_MENUS = [
  { floor: '상록원 1층', menu: '치즈돈까스 · 우동 세트', price: '6,000원' },
  { floor: '상록원 2층', menu: '제육덮밥 · 미역국', price: '5,500원' },
  { floor: '상록원 3층', menu: '소고기쌀국수 · 짜조', price: '6,500원' },
];

const CHECKLIST_STORAGE_KEY = 'akobot_spike_freshman_checklist_v1';
const CHECKLIST_TOTAL = 4;

function readFreshmanProgress(): number {
  if (typeof window === 'undefined') return 25;
  try {
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return 25;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Math.min(100, Math.round((parsed.length / CHECKLIST_TOTAL) * 100));
    }
  } catch {
    // ignore
  }
  return 25;
}

export const HomeWidgetBoard: React.FC<HomeWidgetBoardProps> = ({
  isAuthenticated,
  authLoading,
  authError,
  isInputBusy,
  composerPlaceholder,
  suggestions,
  onSendMessage,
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
  const mascotId = useMascotStore((s) => s.mascotId);
  const mascot = getMascotMeta(mascotId);

  const timetableQuery = useTimetableQuery(isAuthenticated);
  const courses = timetableQuery.data?.courses ?? [];
  const todayDay = WEEKDAY_MAP[new Date().getDay()];
  const todayCourses = todayDay
    ? courses
        .filter((c) => c.day === todayDay)
        .sort((a, b) => a.startTime.localeCompare(b.startTime))
    : [];

  const freshmanProgress = readFreshmanProgress();
  const visibleWidgets = order.filter((id) => enabled.includes(id));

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

      case 'timetable':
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
                <span className="rounded-full bg-orange-soft px-2 py-0.5 text-[10px] font-semibold text-orange">
                  {isAuthenticated ? `${courses.length}과목` : '로그인 필요'}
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

      case 'archive':
        return (
          <section
            key={id}
            aria-label="저장함 위젯"
            className="flex flex-col justify-between rounded-2xl bg-sidebar p-4"
          >
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-ink">저장함 바로가기</span>
                <span className="text-[11px] font-semibold text-muted">
                  {savedItems.length}개
                </span>
              </div>
              {savedItems.length === 0 ? (
                <p className="m-0 rounded-xl bg-paper px-3 py-3 text-xs text-muted">
                  저장된 지름길이나 대화가 아직 없어요.
                </p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {savedItems.slice(0, 3).map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        disabled={isInputBusy || !item.prompt}
                        onClick={() => item.prompt && onSendMessage(item.prompt)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border-0 bg-paper px-3 py-2 text-left transition-colors hover:bg-orange-soft"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <span className="shrink-0 rounded bg-orange-soft px-1.5 py-0.5 text-[10px] font-semibold text-orange">
                            {SAVED_CATEGORY_LABELS[item.category]}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink">
                            {item.title}
                          </span>
                        </div>
                        <span className="shrink-0 text-muted">
                          <Icon name="arrow" size={13} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        );

      case 'cafeteria':
        return (
          <section
            key={id}
            aria-label="오늘의 학식 위젯"
            className="flex flex-col justify-between rounded-2xl bg-sidebar p-4"
          >
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-ink">오늘의 학식</span>
                <span className="rounded-full bg-paper px-2 py-0.5 text-[10px] font-semibold text-muted">
                  샘플
                </span>
              </div>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {SAMPLE_CAFETERIA_MENUS.map((item) => (
                  <li
                    key={item.floor}
                    className="flex items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold text-orange">
                        {item.floor}
                      </span>
                      <span className="block truncate text-xs font-medium text-ink">
                        {item.menu}
                      </span>
                    </div>
                    <span className="shrink-0 font-display text-[11px] font-semibold text-muted">
                      {item.price}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              disabled={isInputBusy}
              onClick={() => onSendMessage('오늘 학생식당 점심 메뉴 알려줘')}
              className="mt-3 inline-flex w-fit items-center gap-1 rounded-lg border-0 bg-paper px-2.5 py-1.5 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
            >
              <span>실시간 학식 물어보기</span>
              <Icon name="arrow" size={12} />
            </button>
          </section>
        );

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
          <span className="rounded-full bg-orange-soft px-2 py-0.5 text-[10px] font-semibold text-orange">
            커스텀 시안
          </span>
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
