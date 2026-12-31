import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildUserScopedStorageKey } from './localUserStorage';
import {
  calculateFreshmanProgress,
  FRESHMAN_CHECKLIST_STORAGE_KEY,
  useFreshmanChecklistStore,
} from './useFreshmanChecklistStore';
import {
  DEFAULT_HOME_STATUS_MESSAGE,
  MY_HOME_PROFILE_STORAGE_KEY,
  useMyHomeProfileStore,
} from './useMyHomeProfileStore';
import { useSavedItemsStore } from './useSavedItemsStore';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('로컬 전용 스토어 계정 분리 및 동기화', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const storage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
      writable: true,
    });
    useSavedItemsStore.getState().syncOwnerUser(null);
    useFreshmanChecklistStore.getState().syncOwnerUser(null);
    useMyHomeProfileStore.getState().syncOwnerUser(null);
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('저장함 항목은 게스트·계정 A·계정 B별로 분리 저장되고 탈퇴 시 삭제된다', () => {
    useSavedItemsStore.getState().syncOwnerUser(101);
    useSavedItemsStore.getState().saveItem({
      category: 'chat',
      title: '계정 A 전용 대화',
      summary: '요약',
    });

    expect(
      useSavedItemsStore
        .getState()
        .items.some((it) => it.title === '계정 A 전용 대화')
    ).toBe(true);

    // 계정 B로 전환 시 계정 A 항목이 노출되지 않는다
    useSavedItemsStore.getState().syncOwnerUser(202);
    expect(
      useSavedItemsStore
        .getState()
        .items.some((it) => it.title === '계정 A 전용 대화')
    ).toBe(false);

    // 로그아웃(게스트) 시에도 계정 A 항목이 노출되지 않는다
    useSavedItemsStore.getState().syncOwnerUser(null);
    expect(
      useSavedItemsStore
        .getState()
        .items.some((it) => it.title === '계정 A 전용 대화')
    ).toBe(false);

    // 탈퇴 시 계정 A의 로컬 키가 삭제된다
    useSavedItemsStore.getState().clearOwnerStorage(101);
    useSavedItemsStore.getState().syncOwnerUser(101);
    expect(
      useSavedItemsStore
        .getState()
        .items.some((it) => it.title === '계정 A 전용 대화')
    ).toBe(false);
  });

  it('신입생 체크리스트는 스토어에서 토글·진행률·계정 분리가 일관되게 동작한다', () => {
    useFreshmanChecklistStore.getState().syncOwnerUser(11);
    expect(
      calculateFreshmanProgress(
        useFreshmanChecklistStore.getState().checkedIds.length
      )
    ).toBe(25);

    useFreshmanChecklistStore.getState().toggleCheck('timetable-basket');
    expect(
      calculateFreshmanProgress(
        useFreshmanChecklistStore.getState().checkedIds.length
      )
    ).toBe(50);

    // 다른 계정에서는 기본 상태(25%) 유지
    useFreshmanChecklistStore.getState().syncOwnerUser(22);
    expect(useFreshmanChecklistStore.getState().checkedIds).toEqual([
      'ndrims-login',
    ]);

    // 계정 11 탈퇴 시 스토리지 삭제
    useFreshmanChecklistStore.getState().clearOwnerStorage(11);
    expect(
      window.localStorage.getItem(
        buildUserScopedStorageKey(FRESHMAN_CHECKLIST_STORAGE_KEY, 11)
      )
    ).toBeNull();
  });

  it('마이페이지 홈 프로필(상태메시지·테마)은 계정별로 분리되고 탈퇴 시 삭제된다', () => {
    useMyHomeProfileStore.getState().syncOwnerUser(7);
    useMyHomeProfileStore.getState().setStatusMessage('중간고사 화이팅');
    useMyHomeProfileStore.getState().setTheme('ink');

    expect(useMyHomeProfileStore.getState().profile).toEqual({
      statusMessage: '중간고사 화이팅',
      theme: 'ink',
    });

    useMyHomeProfileStore.getState().syncOwnerUser(null);
    expect(useMyHomeProfileStore.getState().profile).toEqual({
      statusMessage: DEFAULT_HOME_STATUS_MESSAGE,
      theme: 'orange',
    });

    useMyHomeProfileStore.getState().clearOwnerStorage(7);
    expect(
      window.localStorage.getItem(
        buildUserScopedStorageKey(MY_HOME_PROFILE_STORAGE_KEY, 7)
      )
    ).toBeNull();
  });
});
