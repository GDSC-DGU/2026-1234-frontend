import { useCallback, useEffect, useRef } from 'react';
import { updateMySettings } from '../../shared/api/portalApi';
import { queryClient, queryKeys } from '../../shared/api/queryClient';
import { useUserSettingsQuery } from '../../shared/api/usePortalQueries';
import type {
  UpdateUserSettingsRequest,
  UserSettingsResponse,
} from '../../shared/types/portal';
import { useFreshmanChecklistStore } from './useFreshmanChecklistStore';
import { useHomeWidgetsStore } from './useHomeWidgetsStore';
import { useMascotStore } from './useMascotStore';
import { useMyHomeProfileStore } from './useMyHomeProfileStore';
import { useSavedItemsStore } from './useSavedItemsStore';

export const SETTINGS_PATCH_DEBOUNCE_MS = 200;

export interface SettingsPatchSchedulerDeps {
  patchSettings: (
    body: UpdateUserSettingsRequest
  ) => Promise<UserSettingsResponse>;
  onSuccess: (userId: number, updated: UserSettingsResponse) => void;
  debounceMs?: number;
}

/**
 * character / homeWidgets 변경 PATCH를 단일 디바운스·시퀀스 가드로 묶어
 * 역전 응답 및 계정 전환·로그아웃 이후 캐시 덮어쓰기를 차단한다.
 */
export function createSettingsPatchScheduler({
  patchSettings,
  onSuccess,
  debounceMs = SETTINGS_PATCH_DEBOUNCE_MS,
}: SettingsPatchSchedulerDeps) {
  let activeUserId: number | null = null;
  let pending: UpdateUserSettingsRequest = {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  let patchSeq = 0;
  let inFlightSeq: number | null = null;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    pending = {};
    patchSeq += 1;
    inFlightSeq = null;
  };

  const setActiveUser = (userId: number | null) => {
    activeUserId = userId;
    cancel();
  };

  const flush = (ownerUserId: number) => {
    if (inFlightSeq !== null || activeUserId !== ownerUserId) return;
    const payload: UpdateUserSettingsRequest = { ...pending };
    pending = {};
    if (Object.keys(payload).length === 0) return;

    const seq = ++patchSeq;
    inFlightSeq = seq;
    void patchSettings(payload)
      .then((updated) => {
        if (activeUserId !== ownerUserId || seq !== patchSeq) return;
        onSuccess(ownerUserId, updated);
      })
      .catch(() => {
        // 네트워크 일시 오류 시 화면 상태는 유지하고 다음 세션에서 서버 값과 재동기화
      })
      .finally(() => {
        if (inFlightSeq !== seq) return;
        inFlightSeq = null;
        if (
          activeUserId === ownerUserId &&
          timer === null &&
          Object.keys(pending).length > 0
        ) {
          flush(ownerUserId);
        }
      });
  };

  const enqueue = (
    ownerUserId: number,
    partial: UpdateUserSettingsRequest
  ) => {
    if (activeUserId !== ownerUserId) return;
    pending = { ...pending, ...partial };
    if (timer !== null) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      flush(ownerUserId);
    }, debounceMs);
  };

  return { setActiveUser, enqueue, cancel };
}

/**
 * 로그인 사용자의 캐릭터(`character`) 및 홈 위젯 구성(`homeWidgets`)을
 * 백엔드 `/api/v1/users/me/settings`와 양방향 동기화한다.
 * - 로그인 진입 즉시 `isServerSynced: true` 전환해 초기 GET 응답 전/실패 시에도 로컬 스토리지 오염 방지
 * - `character`·`homeWidgets` 변경을 단일 디바운스·시퀀스 가드로 묶어 역전 응답·캐시 덮어쓰기 방지
 * - `layoutMode`(`classic`/`widgets`)는 로컬 유지, 로그아웃 시 조건 없이 로컬 복원
 */
export function useUserSettingsSync(currentUserId: number | null): void {
  const settingsQuery = useUserSettingsQuery(currentUserId);

  const mascotId = useMascotStore((s) => s.mascotId);
  const mascotChangeSeq = useMascotStore((s) => s.userChangeSeq);

  const widgetOrder = useHomeWidgetsStore((s) => s.order);
  const widgetEnabled = useHomeWidgetsStore((s) => s.enabled);
  const widgetChangeSeq = useHomeWidgetsStore((s) => s.userChangeSeq);
  const lastActionWasReset = useHomeWidgetsStore((s) => s.lastActionWasReset);

  const hydratedUserIdRef = useRef<number | null>(null);
  const lastMascotSeqRef = useRef<number>(mascotChangeSeq);
  const lastWidgetSeqRef = useRef<number>(widgetChangeSeq);
  const dirtyFieldsRef = useRef<Set<'character' | 'homeWidgets'>>(new Set());

  const handlePatchSuccess = useCallback(
    (userId: number, updated: UserSettingsResponse) => {
      queryClient.setQueryData(queryKeys.userSettings(userId), updated);
    },
    []
  );

  const schedulerRef = useRef<ReturnType<
    typeof createSettingsPatchScheduler
  > | null>(null);
  if (!schedulerRef.current) {
    schedulerRef.current = createSettingsPatchScheduler({
      patchSettings: updateMySettings,
      onSuccess: handlePatchSuccess,
    });
  }

  useEffect(() => {
    schedulerRef.current?.setActiveUser(currentUserId);
    dirtyFieldsRef.current.clear();
    hydratedUserIdRef.current = null;

    useSavedItemsStore.getState().syncOwnerUser(currentUserId);
    useFreshmanChecklistStore.getState().syncOwnerUser(currentUserId);
    useMyHomeProfileStore.getState().syncOwnerUser(currentUserId);

    if (currentUserId === null) {
      useMascotStore.getState().reloadLocal();
      useHomeWidgetsStore.getState().reloadLocal();
    } else {
      useMascotStore.getState().enterServerSession();
      useHomeWidgetsStore.getState().enterServerSession();
    }

    lastMascotSeqRef.current = useMascotStore.getState().userChangeSeq;
    lastWidgetSeqRef.current = useHomeWidgetsStore.getState().userChangeSeq;
  }, [currentUserId]);

  useEffect(() => {
    if (currentUserId === null || !settingsQuery.data) return;
    if (hydratedUserIdRef.current === currentUserId) return;

    hydratedUserIdRef.current = currentUserId;
    if (!dirtyFieldsRef.current.has('character')) {
      useMascotStore.getState().hydrateFromServer(settingsQuery.data.character);
    }
    if (!dirtyFieldsRef.current.has('homeWidgets')) {
      useHomeWidgetsStore
        .getState()
        .hydrateFromServer(settingsQuery.data.homeWidgets);
    }
    lastMascotSeqRef.current = useMascotStore.getState().userChangeSeq;
    lastWidgetSeqRef.current = useHomeWidgetsStore.getState().userChangeSeq;
  }, [currentUserId, settingsQuery.data]);

  useEffect(() => {
    if (mascotChangeSeq === lastMascotSeqRef.current) return;
    lastMascotSeqRef.current = mascotChangeSeq;
    if (currentUserId === null) return;

    dirtyFieldsRef.current.add('character');
    schedulerRef.current?.enqueue(currentUserId, { character: mascotId });
  }, [currentUserId, mascotChangeSeq, mascotId]);

  useEffect(() => {
    if (widgetChangeSeq === lastWidgetSeqRef.current) return;
    lastWidgetSeqRef.current = widgetChangeSeq;
    if (currentUserId === null) return;

    dirtyFieldsRef.current.add('homeWidgets');
    schedulerRef.current?.enqueue(currentUserId, {
      homeWidgets: lastActionWasReset
        ? null
        : widgetOrder.filter((id) => widgetEnabled.includes(id)),
    });
  }, [
    currentUserId,
    widgetChangeSeq,
    widgetOrder,
    widgetEnabled,
    lastActionWasReset,
  ]);

  useEffect(() => {
    const scheduler = schedulerRef.current;
    return () => {
      scheduler?.cancel();
    };
  }, []);
}
