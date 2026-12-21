import { create } from 'zustand';

export type MascotId = 'akobot' | 'gamduck' | 'akonyang';

export interface MascotMeta {
  id: MascotId;
  name: string;
  subtitle: string;
  src: string;
}

export const MASCOTS: MascotMeta[] = [
  {
    id: 'akobot',
    name: '아코봇',
    subtitle: '코끼리 + 고라파덕',
    src: '/spike/akobot.png',
  },
  {
    id: 'gamduck',
    name: '감덕이',
    subtitle: '감자 + 고라파덕',
    src: '/spike/gamduck.png',
  },
  {
    id: 'akonyang',
    name: '아코냥',
    subtitle: '동국대 캠퍼스 고양이',
    src: '/spike/akonyang.png',
  },
];

const STORAGE_KEY = 'akobot_spike_mascot_v1';

function loadInitialMascot(): MascotId {
  if (typeof window === 'undefined') return 'akobot';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'akobot' || raw === 'gamduck' || raw === 'akonyang') {
      return raw;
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

