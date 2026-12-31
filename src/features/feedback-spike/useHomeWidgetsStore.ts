import { create } from 'zustand';

export type HomeLayoutMode = 'classic' | 'widgets';

export type HomeWidgetId =
  | 'search'
  | 'timetable'
  | 'archive'
  | 'cafeteria'
  | 'freshman';

export interface HomeWidgetMeta {
  id: HomeWidgetId;
  label: string;
  description: string;
  fullWidth?: boolean;
}

export const HOME_WIDGET_META: Record<HomeWidgetId, HomeWidgetMeta> = {
  search: {
    id: 'search',
    label: '대화 검색창',
    description: '캠퍼스 길안내·학식·공지 빠른 질문 입력',
    fullWidth: true,
  },
  timetable: {
    id: 'timetable',
    label: '내 시간표',
    description: '오늘 수업 일정 및 다음 수업 길안내',
  },
  archive: {
    id: 'archive',
    label: '저장함',
    description: '저장한 지름길·공지·대화 바로 열기',
  },
  cafeteria: {
    id: 'cafeteria',
    label: '오늘의 학식',
    description: '상록원 학생식당 점심 메뉴 미리보기',
  },
  freshman: {
    id: 'freshman',
    label: '신입생 가이드',
    description: '개강 전 입학 준비 체크리스트 진행률',
  },
};

export const DEFAULT_WIDGET_ORDER: HomeWidgetId[] = [
  'search',
  'timetable',
  'archive',
  'cafeteria',
  'freshman',
];

export const DEFAULT_ENABLED_WIDGETS: HomeWidgetId[] = [
  'search',
  'timetable',
  'archive',
  'cafeteria',
];

const STORAGE_KEY = 'akobot_spike_home_widgets_v1';
const VALID_WIDGET_IDS = new Set<string>(DEFAULT_WIDGET_ORDER);

interface PersistedState {
  layoutMode: HomeLayoutMode;
  order: HomeWidgetId[];
  enabled: HomeWidgetId[];
}

function loadInitial(): PersistedState {
  if (typeof window === 'undefined') {
    return {
      layoutMode: 'classic',
      order: DEFAULT_WIDGET_ORDER,
      enabled: DEFAULT_ENABLED_WIDGETS,
    };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        layoutMode: 'classic',
        order: DEFAULT_WIDGET_ORDER,
        enabled: DEFAULT_ENABLED_WIDGETS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const layoutMode: HomeLayoutMode =
      parsed.layoutMode === 'widgets' ? 'widgets' : 'classic';
    const orderRaw = Array.isArray(parsed.order)
      ? parsed.order.filter((id): id is HomeWidgetId =>
          VALID_WIDGET_IDS.has(String(id))
        )
      : [];
    const missing = DEFAULT_WIDGET_ORDER.filter((id) => !orderRaw.includes(id));
    const order = [...orderRaw, ...missing];

    const enabledRaw = Array.isArray(parsed.enabled)
      ? parsed.enabled.filter((id): id is HomeWidgetId =>
          VALID_WIDGET_IDS.has(String(id))
        )
      : DEFAULT_ENABLED_WIDGETS;
    const enabled =
      enabledRaw.length > 0 ? enabledRaw : DEFAULT_ENABLED_WIDGETS;

    return { layoutMode, order, enabled };
  } catch {
    return {
      layoutMode: 'classic',
      order: DEFAULT_WIDGET_ORDER,
      enabled: DEFAULT_ENABLED_WIDGETS,
    };
  }
}

function persist(state: PersistedState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function normalizeServerHomeWidgets(homeWidgets: string[] | null): {
  order: HomeWidgetId[];
  enabled: HomeWidgetId[];
} {
  if (!Array.isArray(homeWidgets)) {
    return {
      order: DEFAULT_WIDGET_ORDER,
      enabled: DEFAULT_ENABLED_WIDGETS,
    };
  }
  const seen = new Set<HomeWidgetId>();
  const valid: HomeWidgetId[] = [];
  for (const raw of homeWidgets) {
    if (VALID_WIDGET_IDS.has(raw) && !seen.has(raw as HomeWidgetId)) {
      const id = raw as HomeWidgetId;
      seen.add(id);
      valid.push(id);
    }
  }
  if (valid.length === 0) {
    return {
      order: DEFAULT_WIDGET_ORDER,
      enabled: DEFAULT_ENABLED_WIDGETS,
    };
  }
  const missing = DEFAULT_WIDGET_ORDER.filter((id) => !seen.has(id));
  return {
    order: [...valid, ...missing],
    enabled: valid,
  };
}

interface HomeWidgetsState extends PersistedState {
  isServerSynced: boolean;
  userChangeSeq: number;
  lastActionWasReset: boolean;
  setLayoutMode: (mode: HomeLayoutMode) => void;
  toggleWidget: (id: HomeWidgetId) => void;
  moveWidget: (id: HomeWidgetId, direction: 'up' | 'down') => void;
  resetWidgets: () => void;
  hydrateFromServer: (homeWidgets: string[] | null) => void;
  reloadLocal: () => void;
}

const initial = loadInitial();

export const useHomeWidgetsStore = create<HomeWidgetsState>((set) => ({
  ...initial,
  isServerSynced: false,
  userChangeSeq: 0,
  lastActionWasReset: false,

  setLayoutMode: (layoutMode) =>
    set((state) => {
      const local = state.isServerSynced ? loadInitial() : state;
      persist({
        layoutMode,
        order: local.order,
        enabled: local.enabled,
      });
      return { layoutMode };
    }),

  toggleWidget: (id) =>
    set((state) => {
      const isEnabled = state.enabled.includes(id);
      // 최소 1개 위젯은 유지
      if (isEnabled && state.enabled.length <= 1) return state;
      const enabled = isEnabled
        ? state.enabled.filter((item) => item !== id)
        : [...state.enabled, id];
      if (!state.isServerSynced) {
        persist({
          layoutMode: state.layoutMode,
          order: state.order,
          enabled,
        });
      }
      return {
        enabled,
        userChangeSeq: state.userChangeSeq + 1,
        lastActionWasReset: false,
      };
    }),

  moveWidget: (id, direction) =>
    set((state) => {
      const idx = state.order.indexOf(id);
      if (idx === -1) return state;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= state.order.length) return state;
      const order = [...state.order];
      [order[idx], order[targetIdx]] = [order[targetIdx], order[idx]];
      if (!state.isServerSynced) {
        persist({
          layoutMode: state.layoutMode,
          order,
          enabled: state.enabled,
        });
      }
      return {
        order,
        userChangeSeq: state.userChangeSeq + 1,
        lastActionWasReset: false,
      };
    }),

  resetWidgets: () =>
    set((state) => {
      if (!state.isServerSynced) {
        persist({
          layoutMode: state.layoutMode,
          order: DEFAULT_WIDGET_ORDER,
          enabled: DEFAULT_ENABLED_WIDGETS,
        });
      }
      return {
        order: DEFAULT_WIDGET_ORDER,
        enabled: DEFAULT_ENABLED_WIDGETS,
        userChangeSeq: state.userChangeSeq + 1,
        lastActionWasReset: true,
      };
    }),

  hydrateFromServer: (homeWidgets) =>
    set(() => {
      const normalized = normalizeServerHomeWidgets(homeWidgets);
      return {
        order: normalized.order,
        enabled: normalized.enabled,
        isServerSynced: true,
        lastActionWasReset: false,
      };
    }),

  reloadLocal: () =>
    set((state) => {
      const local = loadInitial();
      return {
        layoutMode: state.layoutMode,
        order: local.order,
        enabled: local.enabled,
        isServerSynced: false,
        lastActionWasReset: false,
      };
    }),
}));
