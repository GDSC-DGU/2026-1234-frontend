import { create } from 'zustand';
import {
  buildUserScopedStorageKey,
  removeUserScopedStorageKey,
} from './localUserStorage';

export type SavedCategory = 'shortcut' | 'chat' | 'notice' | 'timetable';

export interface SavedItem {
  id: string;
  category: SavedCategory;
  title: string;
  summary: string;
  prompt?: string;
  createdAt: string;
}

export const SAVED_CATEGORY_LABELS: Record<SavedCategory | 'all', string> = {
  all: '전체',
  shortcut: '지름길',
  chat: '대화',
  notice: '공지',
  timetable: '시간표',
};

const STORAGE_KEY = 'akobot_spike_saved_items_v1';

const DEFAULT_SAMPLE_ITEMS: SavedItem[] = [
  {
    id: 'sample-shortcut-1',
    category: 'shortcut',
    title: '후문 → 상록원 (혜화관 엘리베이터 지름길)',
    summary: '약 6분 · 계단 회피 실내 연결 경로',
    prompt: '후문에서 상록원 가는 길 알려줘',
    createdAt: '2026-12-21',
  },
  {
    id: 'sample-chat-1',
    category: 'chat',
    title: '상록원 학생식당 점심 메뉴 요약',
    summary: '상록원 1~3층 학식 운영시간 및 오늘 추천 메뉴 정리',
    prompt: '오늘 학생식당 점심 메뉴 알려줘',
    createdAt: '2026-12-21',
  },
  {
    id: 'sample-notice-1',
    category: 'notice',
    title: '2026-1학기 수강신청 및 장바구니 일정',
    summary: '신입생 수강신청 기간·학번별 유의사항 공지 북마크',
    prompt: '수강신청 관련 공지 알려줘',
    createdAt: '2026-12-21',
  },
];

function loadInitialItems(userId: number | null): SavedItem[] {
  if (typeof window === 'undefined') return DEFAULT_SAMPLE_ITEMS;
  try {
    const raw = window.localStorage.getItem(
      buildUserScopedStorageKey(STORAGE_KEY, userId)
    );
    if (!raw) return DEFAULT_SAMPLE_ITEMS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as SavedItem[];
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SAMPLE_ITEMS;
}

function persistItems(userId: number | null, items: SavedItem[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      buildUserScopedStorageKey(STORAGE_KEY, userId),
      JSON.stringify(items)
    );
  } catch {
    // ignore storage errors
  }
}

interface SavedItemsState {
  ownerUserId: number | null;
  items: SavedItem[];
  saveItem: (item: Omit<SavedItem, 'id' | 'createdAt'>) => void;
  removeItem: (id: string) => void;
  updateCategory: (id: string, category: SavedCategory) => void;
  resetSampleItems: () => void;
  syncOwnerUser: (userId: number | null) => void;
  clearOwnerStorage: (userId: number) => void;
}

export const useSavedItemsStore = create<SavedItemsState>((set) => ({
  ownerUserId: null,
  items: loadInitialItems(null),

  saveItem: (input) =>
    set((state) => {
      const exists = state.items.some(
        (it) => it.title === input.title && it.category === input.category
      );
      if (exists) return state;
      const next: SavedItem[] = [
        {
          ...input,
          id: `saved-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString().slice(0, 10),
        },
        ...state.items,
      ];
      persistItems(state.ownerUserId, next);
      return { items: next };
    }),

  removeItem: (id) =>
    set((state) => {
      const next = state.items.filter((it) => it.id !== id);
      persistItems(state.ownerUserId, next);
      return { items: next };
    }),

  updateCategory: (id, category) =>
    set((state) => {
      const next = state.items.map((it) =>
        it.id === id ? { ...it, category } : it
      );
      persistItems(state.ownerUserId, next);
      return { items: next };
    }),

  resetSampleItems: () =>
    set((state) => {
      persistItems(state.ownerUserId, DEFAULT_SAMPLE_ITEMS);
      return { items: DEFAULT_SAMPLE_ITEMS };
    }),

  syncOwnerUser: (userId) =>
    set({
      ownerUserId: userId,
      items: loadInitialItems(userId),
    }),

  clearOwnerStorage: (userId) => {
    removeUserScopedStorageKey(STORAGE_KEY, userId);
  },
}));
