import type { PromptSuggestionItem } from '../../widgets/chat-panel/ChatPanel';
import type { PortalNoticeItem } from '../../widgets/portal-artifact/PortalArtifactPanel';

export const MOBILE_VIEWPORT_QUERY = '(max-width: 760px)';

export function isMobileViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(MOBILE_VIEWPORT_QUERY).matches;
}

export const USAGE_GUIDE_PROMPT = '아코봇 사용법 알려줘';

export const LIVE_SUGGESTIONS: PromptSuggestionItem[] = [
  { label: USAGE_GUIDE_PROMPT, icon: 'sparkles' },
  { label: '다음 수업 가는 길 알려줘', icon: 'calendar' },
  { label: '혜화관에서 신공학관 3층까지 길 알려줘', icon: 'map' },
  { label: '오늘 학생식당 점심 메뉴 알려줘', icon: 'bookmark' },
  { label: '이번 주 주요 학사 일정 확인하기', icon: 'notice' },
];

export const MOCK_SUGGESTIONS: PromptSuggestionItem[] = [
  { label: '팔정도에서 신공학관 4142호까지 길 알려줘', icon: 'map' },
  { label: '명진관 편의시설이랑 운영시간 알려줘', icon: 'bookmark' },
  { label: '이번 주 주요 학사 일정 확인하기', icon: 'notice' },
];

export const PORTAL_NOTICE_ITEMS: PortalNoticeItem[] = [
  {
    category: '길안내',
    title: '캠퍼스 2D 실내 길안내 및 층 단면도 보기',
    meta: '혜화관 → 신공학관 3층 경로 바로 보기',
    followUpPrompt: '혜화관에서 신공학관 3층까지 길 알려줘',
  },
  {
    category: '학식',
    title: '오늘의 상록원 학생식당(1~3층) 메뉴 조회',
    meta: '로그인 시 실시간 식단 확인 · 상록원 점심 메뉴 물어보기',
    followUpPrompt: '오늘 학생식당 점심 메뉴 알려줘',
  },
  {
    category: '공지',
    title: '학사·장학·일반 공지 검색 및 본문 요약',
    meta: '로그인 시 최신 학교 공지 조회 · 학사 일정 물어보기',
    followUpPrompt: '이번 주 주요 학사 일정 확인하기',
  },
];
