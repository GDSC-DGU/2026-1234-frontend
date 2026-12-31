import { create } from 'zustand';
import {
  buildUserScopedStorageKey,
  removeUserScopedStorageKey,
} from './localUserStorage';

export type HomeThemeKey = 'paper' | 'orange' | 'sand' | 'ink';

export interface MyHomeProfile {
  statusMessage: string;
  theme: HomeThemeKey;
}

export const MY_HOME_PROFILE_STORAGE_KEY = 'akobot_spike_my_home_v1';
export const DEFAULT_HOME_STATUS_MESSAGE = '오늘도 남산 언덕길 정복 중';

const DEFAULT_PROFILE: MyHomeProfile = {
  statusMessage: DEFAULT_HOME_STATUS_MESSAGE,
  theme: 'orange',
};

function isValidTheme(value: unknown): value is HomeThemeKey {
  return (
    value === 'paper' ||
    value === 'orange' ||
    value === 'sand' ||
    value === 'ink'
  );
}

function loadHomeProfile(userId: number | null): MyHomeProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_PROFILE };
  try {
    const raw = window.localStorage.getItem(
      buildUserScopedStorageKey(MY_HOME_PROFILE_STORAGE_KEY, userId)
    );
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MyHomeProfile>;
      return {
        statusMessage:
          typeof parsed.statusMessage === 'string' &&
          parsed.statusMessage.trim().length > 0
            ? parsed.statusMessage
            : DEFAULT_HOME_STATUS_MESSAGE,
        theme: isValidTheme(parsed.theme) ? parsed.theme : 'orange',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_PROFILE };
}

function persistHomeProfile(
  userId: number | null,
  profile: MyHomeProfile
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      buildUserScopedStorageKey(MY_HOME_PROFILE_STORAGE_KEY, userId),
      JSON.stringify(profile)
    );
  } catch {
    // ignore storage errors
  }
}

interface MyHomeProfileState {
  ownerUserId: number | null;
  profile: MyHomeProfile;
  setStatusMessage: (message: string) => void;
  setTheme: (theme: HomeThemeKey) => void;
  syncOwnerUser: (userId: number | null) => void;
  clearOwnerStorage: (userId: number) => void;
}

export const useMyHomeProfileStore = create<MyHomeProfileState>((set) => ({
  ownerUserId: null,
  profile: loadHomeProfile(null),

  setStatusMessage: (message) =>
    set((state) => {
      const trimmed = message.trim();
      const next: MyHomeProfile = {
        ...state.profile,
        statusMessage: trimmed || DEFAULT_HOME_STATUS_MESSAGE,
      };
      persistHomeProfile(state.ownerUserId, next);
      return { profile: next };
    }),

  setTheme: (theme) =>
    set((state) => {
      const next: MyHomeProfile = {
        ...state.profile,
        theme,
      };
      persistHomeProfile(state.ownerUserId, next);
      return { profile: next };
    }),

  syncOwnerUser: (userId) =>
    set({
      ownerUserId: userId,
      profile: loadHomeProfile(userId),
    }),

  clearOwnerStorage: (userId) => {
    removeUserScopedStorageKey(MY_HOME_PROFILE_STORAGE_KEY, userId);
  },
}));
