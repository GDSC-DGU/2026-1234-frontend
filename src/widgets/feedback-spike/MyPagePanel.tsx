import React, { useEffect, useState } from 'react';
import {
  SAVED_CATEGORY_LABELS,
  useSavedItemsStore,
} from '../../features/feedback-spike/useSavedItemsStore';
import {
  getMascotMeta,
  MASCOTS,
  useMascotStore,
} from '../../features/feedback-spike/useMascotStore';
import { useTimetableQuery } from '../../shared/api/useTimetableQueries';
import type { NavSectionKey } from '../../shared/types/ui';
import { Icon } from '../../shared/ui/Icon';

interface MyPagePanelProps {
  isAuthenticated: boolean;
  displayName: string;
  isChatCollapsed?: boolean;
  onToggleChatCollapsed?: () => void;
  onClose: () => void;
  onNavigateSection: (section: NavSectionKey) => void;
  onSelectPrompt: (prompt: string) => void;
}

type HomeThemeKey = 'paper' | 'orange' | 'sand' | 'ink';

interface MyHomeProfile {
  statusMessage: string;
  theme: HomeThemeKey;
}

const HOME_PROFILE_KEY = 'akobot_spike_my_home_v1';

const HOME_THEMES: Array<{
  key: HomeThemeKey;
  label: string;
  cardClass: string;
  subTextClass: string;
  swatchClass: string;
}> = [
  {
    key: 'paper',
    label: '화이트',
    cardClass: 'bg-sidebar text-ink',
    subTextClass: 'text-muted',
    swatchClass: 'bg-paper ring-1 ring-line',
  },
  {
    key: 'orange',
    label: '동국 오렌지',
    cardClass: 'bg-orange-soft text-ink',
    subTextClass: 'text-[#8c4319]',
    swatchClass: 'bg-orange',
  },
  {
    key: 'sand',
    label: '웜 그레이',
    cardClass: 'bg-[#f0f0ee] text-ink',
    subTextClass: 'text-[#555]',
    swatchClass: 'bg-[#d6d6d2]',
  },
  {
    key: 'ink',
    label: '다크',
    cardClass: 'bg-ink text-paper',
    subTextClass: 'text-[#b5b5b5]',
    swatchClass: 'bg-ink',
  },
];

function loadHomeProfile(): MyHomeProfile {
  if (typeof window === 'undefined') {
    return {
      statusMessage: '오늘도 남산 언덕길 정복 중',
      theme: 'orange',
    };
  }
  try {
    const raw = window.localStorage.getItem(HOME_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MyHomeProfile>;
      return {
        statusMessage:
          typeof parsed.statusMessage === 'string'
            ? parsed.statusMessage
            : '오늘도 남산 언덕길 정복 중',
        theme:
          parsed.theme === 'paper' ||
          parsed.theme === 'orange' ||
          parsed.theme === 'sand' ||
          parsed.theme === 'ink'
            ? parsed.theme
            : 'orange',
      };
    }
  } catch {
    // ignore
  }
  return {
    statusMessage: '오늘도 남산 언덕길 정복 중',
    theme: 'orange',
  };
}

export const MyPagePanel: React.FC<MyPagePanelProps> = ({
  isAuthenticated,
  displayName,
  isChatCollapsed = false,
  onToggleChatCollapsed,
  onClose,
  onNavigateSection,
  onSelectPrompt,
}) => {
  const [profile, setProfile] = useState<MyHomeProfile>(loadHomeProfile);
  const [editingStatus, setEditingStatus] = useState(false);
  const [draftStatus, setDraftStatus] = useState(profile.statusMessage);

  const savedItems = useSavedItemsStore((s) => s.items);
  const mascotId = useMascotStore((s) => s.mascotId);
  const setMascotId = useMascotStore((s) => s.setMascotId);
  const cycleMascot = useMascotStore((s) => s.cycleMascot);
  const mascot = getMascotMeta(mascotId);
  const timetableQuery = useTimetableQuery(isAuthenticated);
  const courseCount = isAuthenticated
    ? (timetableQuery.data?.courses.length ?? 0)
    : 0;

  useEffect(() => {
    try {
      window.localStorage.setItem(HOME_PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);

  const activeTheme =
    HOME_THEMES.find((t) => t.key === profile.theme) ?? HOME_THEMES[0];

  const shortcutItems = savedItems.filter((it) => it.category === 'shortcut');
  const otherSavedItems = savedItems.filter((it) => it.category !== 'shortcut');

  const handleSaveStatus = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftStatus.trim();
    setProfile((prev) => ({
      ...prev,
      statusMessage: trimmed || '오늘도 남산 언덕길 정복 중',
    }));
    setEditingStatus(false);
  };

  return (
    <aside className="artifact" aria-label="마이페이지 허브">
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
          <div className="flex items-center gap-2">
            <h2 className="m-0 text-base font-bold tracking-[-0.4px] text-ink">
              마이페이지
            </h2>
            <span className="rounded-full bg-sidebar px-2 py-0.5 text-[10px] font-semibold text-muted">
              시안 · 로컬 저장
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="마이페이지 닫기"
          className="grid h-8 w-8 place-items-center rounded-full border-0 bg-transparent text-[#555] transition-colors hover:bg-[#f0f0ee] hover:text-ink"
        >
          <Icon name="close" size={18} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto bg-paper px-5 py-4">
        {/* 내 미니 홈피 카드 */}
        <section
          aria-label="내 미니 홈피"
          className={`rounded-2xl p-4 transition-colors ${activeTheme.cardClass}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={cycleMascot}
                title="클릭해서 캐릭터 바꾸기"
                aria-label={`현재 캐릭터 ${mascot.name}, 클릭해서 다음 캐릭터로 전환`}
                className="grid h-[72px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-2xl border-0 bg-paper p-1.5 shadow-xs transition-transform hover:scale-105"
              >
                <img
                  src={mascot.src}
                  alt={mascot.name}
                  className="h-full w-full object-contain"
                />
              </button>
              <div className="min-w-0">
                <strong className="block text-sm font-bold">
                  {displayName}의 캠퍼스 홈
                </strong>
                {editingStatus ? (
                  <form
                    onSubmit={handleSaveStatus}
                    className="mt-1 flex items-center gap-1.5"
                  >
                    <input
                      value={draftStatus}
                      onChange={(e) => setDraftStatus(e.target.value)}
                      maxLength={40}
                      className="h-7 w-44 rounded-md border-0 bg-paper px-2 text-xs text-ink outline-none"
                    />
                    <button
                      type="submit"
                      className="h-7 rounded-md border-0 bg-orange px-2.5 text-[11px] font-semibold text-paper"
                    >
                      저장
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftStatus(profile.statusMessage);
                      setEditingStatus(true);
                    }}
                    className={`mt-0.5 inline-flex items-center gap-1 border-0 bg-transparent p-0 text-left text-xs ${activeTheme.subTextClass}`}
                  >
                    <span>{profile.statusMessage}</span>
                    <Icon name="edit" size={11} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5" aria-label="홈피 테마 선택">
              {HOME_THEMES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  title={`${t.label} 테마`}
                  aria-label={`${t.label} 테마`}
                  onClick={() =>
                    setProfile((prev) => ({ ...prev, theme: t.key }))
                  }
                  className={`h-5 w-5 rounded-full border-0 transition-transform ${t.swatchClass} ${
                    profile.theme === t.key
                      ? 'scale-110 ring-2 ring-[#ef6c26] ring-offset-1'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {MASCOTS.map((item) => {
              const selected = item.id === mascotId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMascotId(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border-0 px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    selected
                      ? 'bg-orange text-paper'
                      : 'bg-paper/85 text-ink hover:bg-paper'
                  }`}
                >
                  <img
                    src={item.src}
                    alt=""
                    className="h-4 w-4 object-contain"
                  />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onNavigateSection('timetable')}
              className="flex flex-col items-start rounded-xl border-0 bg-paper/90 px-3 py-2.5 text-left text-ink transition-colors hover:bg-paper"
            >
              <span className="text-[10px] font-semibold text-muted">
                내 시간표
              </span>
              <strong className="mt-0.5 font-display text-sm font-bold">
                {isAuthenticated ? `${courseCount}과목` : '로그인 필요'}
              </strong>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('archive')}
              className="flex flex-col items-start rounded-xl border-0 bg-paper/90 px-3 py-2.5 text-left text-ink transition-colors hover:bg-paper"
            >
              <span className="text-[10px] font-semibold text-muted">
                저장한 경로
              </span>
              <strong className="mt-0.5 font-display text-sm font-bold text-orange">
                {shortcutItems.length}개
              </strong>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('archive')}
              className="flex flex-col items-start rounded-xl border-0 bg-paper/90 px-3 py-2.5 text-left text-ink transition-colors hover:bg-paper"
            >
              <span className="text-[10px] font-semibold text-muted">
                공지 · 대화
              </span>
              <strong className="mt-0.5 font-display text-sm font-bold">
                {otherSavedItems.length}개
              </strong>
            </button>
          </div>
        </section>

        {/* 저장해둔 경로 모음 */}
        <section className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="m-0 text-xs font-bold tracking-[0.2px] text-ink">
              저장해둔 지름길 · 경로
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('archive')}
              className="border-0 bg-transparent p-0 text-[11px] font-semibold text-muted hover:text-orange"
            >
              전체 보기
            </button>
          </div>
          {shortcutItems.length === 0 ? (
            <p className="m-0 rounded-xl bg-sidebar px-3.5 py-3 text-xs text-muted">
              지도에서 경로를 띄운 뒤 &ldquo;경로 저장&rdquo;을 누르면 이곳에
              모아둘 수 있어요.
            </p>
          ) : (
            <ul className="m-0 list-none p-0">
              {shortcutItems.slice(0, 3).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 border-b border-line py-2.5 last:border-b-0"
                >
                  <div className="min-w-0">
                    <strong className="block truncate text-xs font-semibold text-ink">
                      {item.title}
                    </strong>
                    <span className="text-[11px] text-muted">
                      {item.summary}
                    </span>
                  </div>
                  {item.prompt && (
                    <button
                      type="button"
                      onClick={() => onSelectPrompt(item.prompt!)}
                      className="shrink-0 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-[#444] hover:bg-orange-soft hover:text-orange"
                    >
                      열기
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 저장해둔 공지 · 대화 */}
        <section className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="m-0 text-xs font-bold tracking-[0.2px] text-ink">
              저장해둔 공지 · 대화
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('archive')}
              className="border-0 bg-transparent p-0 text-[11px] font-semibold text-muted hover:text-orange"
            >
              카테고리 관리
            </button>
          </div>
          {otherSavedItems.length === 0 ? (
            <p className="m-0 rounded-xl bg-sidebar px-3.5 py-3 text-xs text-muted">
              저장된 공지나 대화가 아직 없어요.
            </p>
          ) : (
            <ul className="m-0 list-none p-0">
              {otherSavedItems.slice(0, 4).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 border-b border-line py-2.5 last:border-b-0"
                >
                  <div className="min-w-0">
                    <span className="mr-1.5 rounded bg-orange-soft px-1.5 py-0.5 text-[10px] font-semibold text-orange">
                      {SAVED_CATEGORY_LABELS[item.category]}
                    </span>
                    <strong className="text-xs font-semibold text-ink">
                      {item.title}
                    </strong>
                  </div>
                  {item.prompt && (
                    <button
                      type="button"
                      onClick={() => onSelectPrompt(item.prompt!)}
                      className="shrink-0 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-[#444] hover:bg-orange-soft hover:text-orange"
                    >
                      보기
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
};
