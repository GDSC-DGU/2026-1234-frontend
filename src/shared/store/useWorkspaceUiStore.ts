import { create } from 'zustand';
import type { ChatCard } from '../types/portal';
import type {
  ArtifactKind,
  ChatArtifactPayload,
  NavSectionKey,
} from '../types/ui';

export const DEFAULT_ARTIFACT_TITLE = '동국대 2D 캠퍼스 지도';

interface WorkspaceUiState {
  activeSection: NavSectionKey;
  artifact: ArtifactKind;
  isStepsSheetOpen: boolean;
  isSearchOpen: boolean;
  isDesktopChatCollapsed: boolean;
  artifactTitle: string;
  artifactSubtitle: string | null;
  activeArtifactId: string | null;
  artifactError: string | null;
  mobileMenuOpen: boolean;
  artifactHistory: ChatArtifactPayload[];
  activeCards: ChatCard[];
  activeCardsTitle: string | undefined;
  isLogoutConfirmOpen: boolean;

  setActiveSection: (section: NavSectionKey) => void;
  setArtifact: (artifact: ArtifactKind) => void;
  setIsStepsSheetOpen: (open: boolean) => void;
  setIsSearchOpen: (open: boolean) => void;
  toggleSearchOpen: () => void;
  setIsDesktopChatCollapsed: (collapsed: boolean) => void;
  toggleDesktopChatCollapsed: () => void;
  setArtifactTitle: (title: string) => void;
  setArtifactSubtitle: (subtitle: string | null) => void;
  setActiveArtifactId: (id: string | null) => void;
  setArtifactError: (error: string | null) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setIsLogoutConfirmOpen: (open: boolean) => void;
  registerArtifact: (item: ChatArtifactPayload) => void;
  clearArtifactHistory: () => void;
  openRouteArtifact: (params: {
    title: string;
    subtitle?: string | null;
    artifactId: string;
  }) => void;
  openBuildingArtifact: (params: {
    title: string;
    artifactId: string;
  }) => void;
  openNoticeArtifact: (params?: {
    artifactId?: string | null;
    cards?: ChatCard[];
    cardsTitle?: string;
  }) => void;
  openTimetableArtifact: () => void;
  openArchiveArtifact: () => void;
  openFreshmanArtifact: () => void;
  openMyPageArtifact: () => void;
  closeArtifact: () => void;
  clearActiveArtifactView: (opts?: {
    title?: string;
    closeArtifactPanel?: boolean;
  }) => void;
  resetWorkspaceUi: () => void;
}

const INITIAL_WORKSPACE_UI = {
  activeSection: 'chat' as NavSectionKey,
  artifact: null as ArtifactKind,
  isStepsSheetOpen: false,
  isSearchOpen: false,
  isDesktopChatCollapsed: false,
  artifactTitle: DEFAULT_ARTIFACT_TITLE,
  artifactSubtitle: null as string | null,
  activeArtifactId: null as string | null,
  artifactError: null as string | null,
  mobileMenuOpen: false,
  artifactHistory: [] as ChatArtifactPayload[],
  activeCards: [] as ChatCard[],
  activeCardsTitle: undefined as string | undefined,
  isLogoutConfirmOpen: false,
};

export const useWorkspaceUiStore = create<WorkspaceUiState>((set) => ({
  ...INITIAL_WORKSPACE_UI,

  setActiveSection: (activeSection) => set({ activeSection }),
  setArtifact: (artifact) =>
    set((state) => ({
      artifact,
      isDesktopChatCollapsed: artifact === null ? false : state.isDesktopChatCollapsed,
    })),
  setIsStepsSheetOpen: (isStepsSheetOpen) => set({ isStepsSheetOpen }),
  setIsSearchOpen: (isSearchOpen) => set({ isSearchOpen }),
  toggleSearchOpen: () =>
    set((state) => ({ isSearchOpen: !state.isSearchOpen })),
  setIsDesktopChatCollapsed: (isDesktopChatCollapsed) =>
    set({ isDesktopChatCollapsed }),
  toggleDesktopChatCollapsed: () =>
    set((state) => ({
      isDesktopChatCollapsed: !state.isDesktopChatCollapsed,
    })),
  setArtifactTitle: (artifactTitle) => set({ artifactTitle }),
  setArtifactSubtitle: (artifactSubtitle) => set({ artifactSubtitle }),
  setActiveArtifactId: (activeArtifactId) => set({ activeArtifactId }),
  setArtifactError: (artifactError) => set({ artifactError }),
  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
  setIsLogoutConfirmOpen: (isLogoutConfirmOpen) => set({ isLogoutConfirmOpen }),

  registerArtifact: (item) =>
    set((state) => ({
      artifactHistory: [
        item,
        ...state.artifactHistory
          .filter(
            (existing) =>
              existing.id !== item.id &&
              !(existing.kind === item.kind && existing.title === item.title)
          )
          .slice(0, 5),
      ],
    })),

  clearArtifactHistory: () => set({ artifactHistory: [] }),

  openRouteArtifact: ({ title, subtitle = null, artifactId }) =>
    set({
      activeSection: 'map',
      artifactTitle: title,
      artifactSubtitle: subtitle,
      isStepsSheetOpen: false,
      activeArtifactId: artifactId,
      artifactError: null,
      artifact: 'map',
    }),

  openBuildingArtifact: ({ title, artifactId }) =>
    set({
      activeSection: 'saved',
      artifactTitle: title,
      artifactSubtitle: null,
      isStepsSheetOpen: false,
      activeArtifactId: artifactId,
      artifactError: null,
      artifact: 'map',
    }),

  openNoticeArtifact: (params) =>
    set((state) => ({
      activeCards: params?.cards ?? [],
      activeCardsTitle: params?.cardsTitle,
      activeSection: 'notice',
      activeArtifactId:
        params?.artifactId !== undefined
          ? params.artifactId
          : state.activeArtifactId,
      artifactError: null,
      artifact: 'notice',
    })),

  openTimetableArtifact: () =>
    set({
      activeSection: 'timetable',
      artifactTitle: '내 시간표',
      artifact: 'timetable',
    }),

  openArchiveArtifact: () =>
    set({
      activeSection: 'archive',
      artifactTitle: '저장함',
      artifact: 'archive',
    }),

  openFreshmanArtifact: () =>
    set({
      activeSection: 'freshman',
      artifactTitle: '신입생 가이드',
      artifact: 'freshman',
    }),

  openMyPageArtifact: () =>
    set({
      activeSection: 'mypage',
      artifactTitle: '마이페이지',
      artifact: 'mypage',
    }),

  closeArtifact: () =>
    set({
      artifact: null,
      artifactSubtitle: null,
      isSearchOpen: false,
      isDesktopChatCollapsed: false,
      activeSection: 'chat',
    }),

  clearActiveArtifactView: (opts) =>
    set((state) => ({
      activeCards: [],
      activeCardsTitle: undefined,
      activeArtifactId: null,
      artifactSubtitle: null,
      isStepsSheetOpen: false,
      isDesktopChatCollapsed: opts?.closeArtifactPanel
        ? false
        : state.isDesktopChatCollapsed,
      artifactTitle: opts?.title ?? state.artifactTitle,
      artifact: opts?.closeArtifactPanel ? null : state.artifact,
    })),

  resetWorkspaceUi: () => set({ ...INITIAL_WORKSPACE_UI }),
}));
