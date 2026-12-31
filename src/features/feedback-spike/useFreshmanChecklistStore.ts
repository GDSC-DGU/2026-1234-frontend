import { create } from 'zustand';
import {
  buildUserScopedStorageKey,
  removeUserScopedStorageKey,
} from './localUserStorage';

export const FRESHMAN_CHECKLIST_STORAGE_KEY =
  'akobot_spike_freshman_checklist_v1';

export const FRESHMAN_CHECKLIST_ITEMS = [
  {
    id: 'ndrims-login',
    title: 'nDRIMS(동국대 학사정보시스템) 로그인 및 학번 확인',
    detail: '수강신청·성적·장학금 모두 nDRIMS에서 진행해요.',
    prompt: '동국대 신입생 학사 일정 공지 알려줘',
  },
  {
    id: 'timetable-basket',
    title: '장바구니(예비수강신청) 과목 담기 & 연강 동선 체크',
    detail: '혜화관 ↔ 신공학관·명진관 이동 시간을 미리 확인해 두면 좋아요.',
    prompt: '혜화관에서 신공학관 가는 길 알려줘',
  },
  {
    id: 'student-id',
    title: '모바일 학생증(동국패스) 발급 및 도서관 이용 등록',
    detail: '중앙도서관 출입·열람실 좌석 배정에 필요해요.',
    prompt: '중앙도서관 위치랑 정보 알려줘',
  },
  {
    id: 'cafeteria-check',
    title: '상록원 학생식당(1~3층) 메뉴·운영시간 미리 보기',
    detail: '공강 시간에 맞춰 층별 식당을 골라 먹을 수 있어요.',
    prompt: '오늘 학생식당 점심 메뉴 알려줘',
  },
] as const;

const VALID_CHECKLIST_IDS = new Set<string>(
  FRESHMAN_CHECKLIST_ITEMS.map((item) => item.id)
);

const DEFAULT_CHECKED_IDS: string[] = ['ndrims-login'];

function loadCheckedIds(userId: number | null): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_CHECKED_IDS];
  try {
    const raw = window.localStorage.getItem(
      buildUserScopedStorageKey(FRESHMAN_CHECKLIST_STORAGE_KEY, userId)
    );
    if (!raw) return [...DEFAULT_CHECKED_IDS];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const seen = new Set<string>();
      const valid: string[] = [];
      for (const id of parsed) {
        const str = String(id);
        if (VALID_CHECKLIST_IDS.has(str) && !seen.has(str)) {
          seen.add(str);
          valid.push(str);
        }
      }
      return valid;
    }
  } catch {
    // ignore storage errors
  }
  return [...DEFAULT_CHECKED_IDS];
}

function persistCheckedIds(userId: number | null, checkedIds: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      buildUserScopedStorageKey(FRESHMAN_CHECKLIST_STORAGE_KEY, userId),
      JSON.stringify(checkedIds)
    );
  } catch {
    // ignore storage errors
  }
}

export function calculateFreshmanProgress(checkedCount: number): number {
  const total: number = FRESHMAN_CHECKLIST_ITEMS.length;
  if (total === 0) return 0;
  return Math.min(100, Math.max(0, Math.round((checkedCount / total) * 100)));
}

interface FreshmanChecklistState {
  ownerUserId: number | null;
  checkedIds: string[];
  toggleCheck: (id: string) => void;
  syncOwnerUser: (userId: number | null) => void;
  clearOwnerStorage: (userId: number) => void;
}

export const useFreshmanChecklistStore = create<FreshmanChecklistState>(
  (set) => ({
    ownerUserId: null,
    checkedIds: loadCheckedIds(null),

    toggleCheck: (id) =>
      set((state) => {
        if (!VALID_CHECKLIST_IDS.has(id)) return state;
        const next = state.checkedIds.includes(id)
          ? state.checkedIds.filter((item) => item !== id)
          : [...state.checkedIds, id];
        persistCheckedIds(state.ownerUserId, next);
        return { checkedIds: next };
      }),

    syncOwnerUser: (userId) =>
      set({
        ownerUserId: userId,
        checkedIds: loadCheckedIds(userId),
      }),

    clearOwnerStorage: (userId) => {
      removeUserScopedStorageKey(FRESHMAN_CHECKLIST_STORAGE_KEY, userId);
    },
  })
);
