import { create } from 'zustand';

export type MascotId =
  | 'paduck-nyang'
  | 'paduck-sketch-1'
  | 'paduck-sketch-2'
  | 'paduck-sketch-face'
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
  faceSrc?: string;
  guideSrc?: string;
  runSrc?: string;
}

export const MASCOTS: MascotMeta[] = [
  {
    id: 'paduck-nyang',
    name: '파덕냥',
    subtitle: '캠퍼스 동국이 + 고라파덕 (12/23)',
    src: '/spike/paduck-nyang.png',
    faceSrc: '/spike/paduck-nyang-face.png',
    guideSrc: '/spike/paduck-nyang-guide.png',
    runSrc: '/spike/paduck-nyang-welcome.png',
  },
  {
    id: 'paduck-sketch-1',
    name: '파덕냥 손그림 ①',
    subtitle: '고라파덕+냥이 손그림 ① (12/23)',
    src: '/spike/paduck-nyang-sketch-1.png',
    faceSrc: '/spike/paduck-nyang-sketch-face.png',
  },
  {
    id: 'paduck-sketch-2',
    name: '파덕냥 손그림 ②',
    subtitle: '고라파덕+냥이 D 전신 손그림 ② (12/23)',
    src: '/spike/paduck-nyang-sketch-2.png',
    faceSrc: '/spike/paduck-nyang-sketch-face.png',
  },
  {
    id: 'paduck-sketch-face',
    name: '파덕냥 손그림 얼굴',
    subtitle: '고라파덕+냥이 얼굴 손그림 (12/23)',
    src: '/spike/paduck-nyang-sketch-face.png',
  },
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
export const DEFAULT_MASCOT_ID: MascotId = 'paduck-nyang';

const VALID_IDS = new Set<string>(MASCOTS.map((m) => m.id));

export function isValidMascotId(value: unknown): value is MascotId {
  return typeof value === 'string' && VALID_IDS.has(value);
}

function loadInitialMascot(): MascotId {
  if (typeof window === 'undefined') return DEFAULT_MASCOT_ID;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw && isValidMascotId(raw)) {
      return raw;
    }
  } catch {
    // ignore
  }
  return DEFAULT_MASCOT_ID;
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
  isServerSynced: boolean;
  userChangeSeq: number;
  setMascotId: (id: MascotId) => void;
  cycleMascot: () => void;
  enterServerSession: () => void;
  hydrateFromServer: (character: string | null) => void;
  reloadLocal: () => void;
}

export const useMascotStore = create<MascotState>((set) => ({
  mascotId: loadInitialMascot(),
  isServerSynced: false,
  userChangeSeq: 0,

  setMascotId: (mascotId) =>
    set((state) => {
      if (!state.isServerSynced) {
        persistMascot(mascotId);
      }
      return { mascotId, userChangeSeq: state.userChangeSeq + 1 };
    }),

  cycleMascot: () =>
    set((state) => {
      const idx = MASCOTS.findIndex((m) => m.id === state.mascotId);
      const next = MASCOTS[(idx + 1) % MASCOTS.length].id;
      if (!state.isServerSynced) {
        persistMascot(next);
      }
      return { mascotId: next, userChangeSeq: state.userChangeSeq + 1 };
    }),

  enterServerSession: () => set({ isServerSynced: true }),

  hydrateFromServer: (character) =>
    set({
      mascotId: isValidMascotId(character) ? character : DEFAULT_MASCOT_ID,
      isServerSynced: true,
    }),

  reloadLocal: () =>
    set({
      mascotId: loadInitialMascot(),
      isServerSynced: false,
    }),
}));
