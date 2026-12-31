import React, { useState } from 'react';
import {
  calculateFreshmanProgress,
  FRESHMAN_CHECKLIST_ITEMS,
  useFreshmanChecklistStore,
} from '../../features/feedback-spike/useFreshmanChecklistStore';
import {
  getMascotMeta,
  useMascotStore,
} from '../../features/feedback-spike/useMascotStore';
import { useSavedItemsStore } from '../../features/feedback-spike/useSavedItemsStore';
import { Icon } from '../../shared/ui/Icon';

interface FreshmanGuidePanelProps {
  isChatCollapsed?: boolean;
  onToggleChatCollapsed?: () => void;
  onClose: () => void;
  onSelectPrompt: (prompt: string) => void;
}

type GuideTab = 'checklist' | 'tips' | 'activities';

const TIMETABLE_TIPS = [
  {
    badge: '동선',
    title: '언덕 연강 피하기 (혜화관 · 명진관 ↔ 신공학관)',
    body: '연속 수업 사이는 15분이에요. 건물 간 오르막이 큰 구간은 아코봇 지도에서 계단 피하기·지름길을 미리 확인해 보세요.',
    prompt: '명진관에서 신공학관 가는 편한 길 알려줘',
  },
  {
    badge: '수강신청',
    title: '전공 필수 먼저 담고 교양은 2~3순위 예비안 준비',
    body: '인기 교양은 1분 안에 마감되는 경우가 많아 같은 시간대 대체 과목 학수번호를 메모해 두면 안전해요.',
    prompt: '수강신청 관련 공지 알려줘',
  },
  {
    badge: '공강',
    title: '우주공강보다 1~2시간 점심 공강 확보하기',
    body: '12시~13시 상록원은 붐비므로 11시 반이나 13시 이후 공강을 두면 식사·이동 여유가 생겨요.',
    prompt: '오늘 학생식당 점심 메뉴 알려줘',
  },
];

const ACTIVITIES = [
  {
    id: 'act-gdgoc',
    tag: '교내 동아리',
    dday: '모집 예정',
    title: 'GDGoC 동국대(구 GDSC) 신입 부원 모집',
    summary: '개발·디자인·기획 관심 있는 새내기 환영 · 프로젝트 & 스터디',
    prompt: '동아리 모집 공지 알려줘',
  },
  {
    id: 'act-contest',
    tag: '공모전',
    dday: 'D-18',
    title: '2026 대학생 캠퍼스 AI 아이디어톤',
    summary: '비전공자·신입생 참여 가능 · 팀 매칭 지원 · 방학 집중 트랙',
    prompt: '공모전 관련 공지 알려줘',
  },
  {
    id: 'act-global',
    tag: '교내 프로그램',
    dday: 'D-9',
    title: '동국대 신입생 예비대학 · 버디 멘토링',
    summary: '선배 멘토와 함께하는 캠퍼스 투어·수강신청 Q&A',
    prompt: '신입생 프로그램 공지 알려줘',
  },
];

export const FreshmanGuidePanel: React.FC<FreshmanGuidePanelProps> = ({
  isChatCollapsed = false,
  onToggleChatCollapsed,
  onClose,
  onSelectPrompt,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTab>('checklist');

  const checkedIds = useFreshmanChecklistStore((s) => s.checkedIds);
  const toggleCheck = useFreshmanChecklistStore((s) => s.toggleCheck);
  const savedItems = useSavedItemsStore((s) => s.items);
  const saveItem = useSavedItemsStore((s) => s.saveItem);
  const mascotId = useMascotStore((s) => s.mascotId);
  const mascot = getMascotMeta(mascotId);

  const progressPercent = calculateFreshmanProgress(checkedIds.length);

  return (
    <aside className="artifact" aria-label="신입생 가이드">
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
              신입생 가이드
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="신입생 가이드 닫기"
          className="grid h-8 w-8 place-items-center rounded-full border-0 bg-transparent text-[#555] transition-colors hover:bg-[#f0f0ee] hover:text-ink"
        >
          <Icon name="close" size={18} />
        </button>
      </header>

      <div className="flex shrink-0 items-center gap-1.5 border-b border-line bg-paper px-5 py-3">
        {(
          [
            ['checklist', '개강 전 할 일'],
            ['tips', '시간표 꿀팁'],
            ['activities', '공모전 · 대외활동'],
          ] as Array<[GuideTab, string]>
        ).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`rounded-lg border-0 px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === tab
                ? 'bg-orange-soft text-orange'
                : 'bg-sidebar text-[#555] hover:bg-[#f0f0ee] hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto bg-paper px-5 py-4">
        {activeTab === 'checklist' && (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl bg-sidebar p-4">
              <div className="flex items-center justify-between text-xs">
                <strong className="font-semibold text-ink">
                  새내기 입학 준비 진행률
                </strong>
                <span className="font-display font-bold text-orange">
                  {checkedIds.length}/{FRESHMAN_CHECKLIST_ITEMS.length} ({progressPercent}
                  %)
                </span>
              </div>
              <div className="relative mt-11 mb-1 h-2.5 w-full rounded-full bg-[#e6e6e3]">
                <div
                  className="h-full rounded-full bg-orange transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
                <div
                  className="pointer-events-none absolute -top-11 z-10 transition-all duration-300"
                  style={{
                    left: `${Math.min(94, Math.max(7, progressPercent))}%`,
                  }}
                >
                  <img
                    src={mascot.runSrc ?? mascot.src}
                    alt={`${mascot.name} 진행률 캐릭터`}
                    className={`h-11 w-11 object-contain drop-shadow-xs ${
                      progressPercent < 100
                        ? 'akobot-mascot-run'
                        : '-translate-x-1/2'
                    }`}
                  />
                </div>
              </div>
              {progressPercent === 100 && (
                <p className="mt-2 mb-0 text-[11px] font-semibold text-orange">
                  입학 준비 완료! 동국대 캠퍼스 생활을 시작해 보세요.
                </p>
              )}
            </div>

            <ul className="m-0 list-none p-0">
              {FRESHMAN_CHECKLIST_ITEMS.map((item) => {
                const done = checkedIds.includes(item.id);
                return (
                  <li
                    key={item.id}
                    className="flex items-start gap-3 border-b border-line py-3.5 last:border-b-0"
                  >
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggleCheck(item.id)}
                      aria-label={item.title}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#ef6c26]"
                    />
                    <div className="min-w-0 flex-1">
                      <strong
                        className={`block text-[13px] font-semibold ${
                          done ? 'text-muted line-through' : 'text-ink'
                        }`}
                      >
                        {item.title}
                      </strong>
                      <p className="mt-1 mb-2 text-xs leading-relaxed text-[#555]">
                        {item.detail}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectPrompt(item.prompt)}
                        className="inline-flex items-center gap-1 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
                      >
                        <span>아코봇에게 물어보기</span>
                        <Icon name="arrow" size={12} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {activeTab === 'tips' && (
          <div className="flex flex-col">
            {TIMETABLE_TIPS.map((tip) => (
              <div
                key={tip.title}
                className="flex flex-col gap-2 border-b border-line py-4 first:pt-1 last:border-b-0"
              >
                <span className="w-fit rounded-md bg-orange-soft px-2 py-0.5 text-[11px] font-semibold text-orange">
                  {tip.badge}
                </span>
                <strong className="text-[13.5px] font-bold text-ink">
                  {tip.title}
                </strong>
                <p className="m-0 text-xs leading-relaxed text-[#555]">
                  {tip.body}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectPrompt(tip.prompt)}
                  className="mt-1 inline-flex w-fit items-center gap-1 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
                >
                  <span>관련 질문 보내기</span>
                  <Icon name="arrow" size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'activities' && (
          <div className="flex flex-col">
            {ACTIVITIES.map((act) => {
              const isSaved = savedItems.some(
                (it) => it.category === 'notice' && it.title === act.title
              );
              return (
                <div
                  key={act.id}
                  className="flex flex-col gap-2 border-b border-line py-4 first:pt-1 last:border-b-0"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-sidebar px-2 py-0.5 text-[11px] font-semibold text-[#444]">
                      {act.tag}
                    </span>
                    <span className="font-display text-[11px] font-bold text-orange">
                      {act.dday}
                    </span>
                  </div>
                  <strong className="text-[13.5px] font-bold text-ink">
                    {act.title}
                  </strong>
                  <p className="m-0 text-xs leading-relaxed text-[#555]">
                    {act.summary}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectPrompt(act.prompt)}
                      className="inline-flex items-center gap-1 rounded-lg border-0 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-[#444] transition-colors hover:bg-orange-soft hover:text-orange"
                    >
                      <span>관련 공지 검색</span>
                      <Icon name="arrow" size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        saveItem({
                          category: 'notice',
                          title: act.title,
                          summary: act.summary,
                          prompt: act.prompt,
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border-0 px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        isSaved
                          ? 'bg-orange-soft text-orange'
                          : 'bg-sidebar text-[#444] hover:bg-[#f0f0ee]'
                      }`}
                    >
                      <span>{isSaved ? '저장됨' : '저장함 담기'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
