import { useEffect, useRef } from 'react';
import { updateMySettings } from '../../shared/api/portalApi';
import { queryClient, queryKeys } from '../../shared/api/queryClient';
import { useUserSettingsQuery } from '../../shared/api/usePortalQueries';
import { useHomeWidgetsStore } from './useHomeWidgetsStore';
import { useMascotStore } from './useMascotStore';

const WIDGETS_PATCH_DEBOUNCE_MS = 200;

/**
 * 로그인 사용자의 캐릭터(`character`) 및 홈 위젯 구성(`homeWidgets`)을
 * 백엔드 `/api/v1/users/me/settings`와 양방향 동기화한다.
 * - `layoutMode`(`classic`/`widgets`)는 로컬 유지
 * - 로그아웃·계정 전환 시 로컬 설정으로 복원하고 진행 중인 PATCH 응답을 무시
 */
export function useUserSettingsSync(currentUserId: number | null): void {
  const settingsQuery = useUserSettingsQuery(currentUserId !== null);

  const mascotId = useMascotStore((s) => s.mascotId);
  const mascotChangeSeq = useMascotStore((s) => s.userChangeSeq);

  const widgetOrder = useHomeWidgetsStore((s) => s.order);
  const widgetEnabled = useHomeWidgetsStore((s) => s.enabled);
  const widgetChangeSeq = useHomeWidgetsStore((s) => s.userChangeSeq);
  const lastActionWasReset = useHomeWidgetsStore((s) => s.lastActionWasReset);

  const activeUserIdRef = useRef<number | null>(currentUserId);
  const hydratedUserIdRef = useRef<number | null>(null);
  const lastMascotSeqRef = useRef<number>(mascotChangeSeq);
  const lastWidgetSeqRef = useRef<number>(widgetChangeSeq);
  const widgetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activeUserIdRef.current = currentUserId;

    if (currentUserId === null) {
      if (widgetTimerRef.current !== null) {
        window.clearTimeout(widgetTimerRef.current);
        widgetTimerRef.current = null;
      }
      if (hydratedUserIdRef.current !== null) {
        hydratedUserIdRef.current = null;
        useMascotStore.getState().reloadLocal();
        useHomeWidgetsStore.getState().reloadLocal();
      }
      lastMascotSeqRef.current = useMascotStore.getState().userChangeSeq;
      lastWidgetSeqRef.current = useHomeWidgetsStore.getState().userChangeSeq;
    } else if (
      hydratedUserIdRef.current !== null &&
      hydratedUserIdRef.current !== currentUserId
    ) {
      hydratedUserIdRef.current = null;
    }
  }, [currentUserId]);

  useEffect(() => {
    if (currentUserId === null || !settingsQuery.data) return;
    if (hydratedUserIdRef.current === currentUserId) return;

    hydratedUserIdRef.current = currentUserId;
    useMascotStore.getState().hydrateFromServer(settingsQuery.data.character);
    useHomeWidgetsStore
      .getState()
      .hydrateFromServer(settingsQuery.data.homeWidgets);
    lastMascotSeqRef.current = useMascotStore.getState().userChangeSeq;
    lastWidgetSeqRef.current = useHomeWidgetsStore.getState().userChangeSeq;
  }, [currentUserId, settingsQuery.data]);

  useEffect(() => {
    if (mascotChangeSeq === lastMascotSeqRef.current) return;
    lastMascotSeqRef.current = mascotChangeSeq;
    if (currentUserId === null) return;

    const ownerUserId = currentUserId;
    void updateMySettings({ character: mascotId })
      .then((updated) => {
        if (activeUserIdRef.current !== ownerUserId) return;
        queryClient.setQueryData(queryKeys.userSettings(), updated);
      })
      .catch(() => {
        // 네트워크 일시 오류 시 화면 상태는 유지하고 다음 세션에서 서버 값과 재동기화
      });
  }, [currentUserId, mascotChangeSeq, mascotId]);

  useEffect(() => {
    if (widgetChangeSeq === lastWidgetSeqRef.current) return;
    lastWidgetSeqRef.current = widgetChangeSeq;
    if (currentUserId === null) return;

    if (widgetTimerRef.current !== null) {
      window.clearTimeout(widgetTimerRef.current);
    }

    const ownerUserId = currentUserId;
    const payload = lastActionWasReset
      ? { homeWidgets: null }
      : {
          homeWidgets: widgetOrder.filter((id) => widgetEnabled.includes(id)),
        };

    widgetTimerRef.current = window.setTimeout(() => {
      widgetTimerRef.current = null;
      if (activeUserIdRef.current !== ownerUserId) return;
      void updateMySettings(payload)
        .then((updated) => {
          if (activeUserIdRef.current !== ownerUserId) return;
          queryClient.setQueryData(queryKeys.userSettings(), updated);
        })
        .catch(() => {
          // 네트워크 일시 오류 시 화면 상태는 유지하고 다음 세션에서 서버 값과 재동기화
        });
    }, WIDGETS_PATCH_DEBOUNCE_MS);
  }, [
    currentUserId,
    widgetChangeSeq,
    widgetOrder,
    widgetEnabled,
    lastActionWasReset,
  ]);

  useEffect(() => {
    return () => {
      if (widgetTimerRef.current !== null) {
        window.clearTimeout(widgetTimerRef.current);
      }
    };
  }, []);
}
