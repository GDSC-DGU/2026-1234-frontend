import { create } from 'zustand';

export type MascotId =
  | 'akobot'
  | 'gamduck'
  | 'akonyang'
  | 'akobot-2'
  | 'gamduck-2'
  | 'akonyang-2'
  | 'akobot-3';

export interface MascotMeta {
  id: MascotId;
  name: string;
  subtitle: string;
  src: string;
}

export const MASCOTS: MascotMeta[] = [
  {
    id: 'akobot',
    name: '아코봇 #1',
    subtitle: '코끼리 + 고라파덕 (#1)',
    src: '/spike/akobot.png',
  },
  {
    id: 'gamduck',
    name: '감덕이 #1',
    subtitle: '감자 + 고라파덕 (#1)',
    src: '/spike/gamduck.png',
  },
  {
    id: 'akonyang',
    name: '아코냥 #1',
    subtitle: '동국대 고양이 (#1)',
    src: '/spike/akonyang.png',
  },
  {
    id: 'akobot-2',
    name: '아코봇 #2',
    subtitle: '코끼리 + 고라파덕 (#2)',
    src: '/spike/akobot-2.png',
  },
  {
    id: 'gamduck-2',
    name: '감덕이 #2',
    subtitle: '감자 + 고라파덕 (#2)',
    src: '/spike/gamduck-2.png',
  },
  {
    id: 'akonyang-2',
    name: '아코냥 #2',
    subtitle: '동국대 고양이 (#2)',
    src: '/spike/akonyang-2.png',
  },
  {
    id: 'akobot-3',
    name: '아코봇 #3',
    subtitle: '마스코트 시안 (#3)',
    src: '/spike/akobot-3.png',
  },
];

const STORAGE_KEY = 'akobot_spike_mascot_v1';

const VALID_IDS = new Set<string>(MASCOTS.map((m) => m.id));

function loadInitialMascot(): MascotId {
  if (typeof window === 'undefined') return 'akobot';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw && VALID_IDS.has(raw)) {
      return raw as MascotId;
    }
  } catch {
    // ignore
  }
  return 'akobot';
}

function persistMascot(id: MascotId) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // ignore
  }
}

export function getMascotMeta(id: MascotId): MascotMeta {
  return MASCOTS.find((m) => m.id === id) ?? MASCOTS[0];
}

interface MascotState {
  mascotId: MascotId;
  setMascotId: (id: MascotId) => void;
  cycleMascot: () => void;
}

export const useMascotStore = create<MascotState>((set) => ({
  mascotId: loadInitialMascot(),

  setMascotId: (mascotId) => {
    persistMascot(mascotId);
    set({ mascotId });
  },

  cycleMascot: () =>
    set((state) => {
      const idx = MASCOTS.findIndex((m) => m.id === state.mascotId);
      const next = MASCOTS[(idx + 1) % MASCOTS.length].id;
      persistMascot(next);
      return { mascotId: next };
    }),
}));
