import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Point } from '../../shared/types/api';
import type { ChatUserLocation } from '../../shared/types/portal';
import {
  type GeoCoords,
  isInsideCampusMap,
  type MapSize,
  metersToMapPixels,
  wgs84ToMapPixel,
} from './campusCoords';
import {
  buildChatUserLocation,
  CHAT_LOCATION_MAX_ACCURACY_METERS,
  isFreshLocationForReuse,
  type RawLocationFix,
} from './chatLocation';

export type UserLocationStatus =
  | 'idle'
  | 'locating'
  | 'active'
  | 'out_of_bounds'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported';

export interface GetFreshChatLocationOptions {
  /** 아직 위치 추적이 시작되지 않았고 권한이 거부되지 않았다면 1회 권한 요청·위치 조회를 시도한다. */
  requestIfPrompt?: boolean;
}

export interface UserLocationState {
  status: UserLocationStatus;
  coords: GeoCoords | null;
  pixelPosition: Point | null;
  accuracyMeters: number | null;
  accuracyPx: number | null;
  isInsideCampus: boolean;
  isWatching: boolean;
  statusMessage: string | null;
  panRequestSeq: number;
  requestLocation: () => void;
  ensureLocationRequested: () => void;
  stopLocation: () => void;
  getFreshChatLocation: (
    options?: GetFreshChatLocationOptions
  ) => Promise<ChatUserLocation | null>;
}

const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 5000,
};

const CHAT_REFRESH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 1500,
  maximumAge: 5000,
};

const CHAT_PROMPT_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 6000,
  maximumAge: 5000,
};

function normalizeCapturedAtMs(timestamp: number): number {
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : Date.now();
}

function getErrorInfo(
  code: number
): { status: UserLocationStatus; message: string } {
  switch (code) {
    case 1:
      return {
        status: 'denied',
        message: '위치 권한이 거부되었어요. 브라우저 설정에서 허용해 주세요.',
      };
    case 2:
      return {
        status: 'unavailable',
        message: '현재 위치 정보를 확인할 수 없어요.',
      };
    case 3:
      return {
        status: 'timeout',
        message: '위치 확인 시간이 초과되었어요. 다시 시도해 주세요.',
      };
    default:
      return {
        status: 'unavailable',
        message: '현재 위치를 불러오지 못했어요.',
      };
  }
}

export function useUserLocation(mapSize: MapSize): UserLocationState {
  const [rawStatus, setRawStatus] = useState<UserLocationStatus>('idle');
  const [coords, setCoords] = useState<GeoCoords | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isWatching, setIsWatching] = useState<boolean>(false);
  const [panRequestSeq, setPanRequestSeq] = useState<number>(0);

  const watchIdRef = useRef<number | null>(null);
  const shouldPanOnNextFixRef = useRef<boolean>(false);
  const hasAutoRequestedRef = useRef<boolean>(false);
  const latestFixRef = useRef<RawLocationFix | null>(null);
  const rawStatusRef = useRef<UserLocationStatus>('idle');
  const permissionStateRef = useRef<PermissionState | null>(null);

  useEffect(() => {
    rawStatusRef.current = rawStatus;
  }, [rawStatus]);

  const clearWatcher = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      'geolocation' in navigator
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = null;
    setIsWatching(false);
  }, []);

  const startWatching = useCallback(
    (panOnFix: boolean) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setRawStatus('unsupported');
        setErrorMessage('이 브라우저에서는 위치 확인을 지원하지 않아요.');
        return;
      }

      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        setRawStatus('unsupported');
        setErrorMessage(
          '위치 확인은 HTTPS 또는 localhost 환경에서만 사용할 수 있어요.'
        );
        return;
      }

      if (watchIdRef.current !== null) {
        if (panOnFix) {
          setPanRequestSeq((seq) => seq + 1);
        }
        return;
      }

      shouldPanOnNextFixRef.current = panOnFix;
      setRawStatus('locating');
      setErrorMessage(null);
      setIsWatching(true);

      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const nextAccuracy = Number.isFinite(pos.coords.accuracy)
            ? pos.coords.accuracy
            : null;
          latestFixRef.current = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracyMeters: nextAccuracy,
            capturedAtMs: normalizeCapturedAtMs(pos.timestamp),
          };
          setCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          setAccuracyMeters(nextAccuracy);
          setRawStatus('active');
          setErrorMessage(null);
          if (shouldPanOnNextFixRef.current) {
            shouldPanOnNextFixRef.current = false;
            setPanRequestSeq((seq) => seq + 1);
          }
        },
        (err) => {
          const info = getErrorInfo(err.code);
          setRawStatus(info.status);
          setErrorMessage(info.message);
          shouldPanOnNextFixRef.current = false;
          // 권한 거부 시에는 불필요한 감시를 중단한다.
          if (err.code === 1) {
            clearWatcher();
          }
        },
        GEOLOCATION_OPTIONS
      );
    },
    [clearWatcher]
  );

  const requestLocation = useCallback(() => {
    hasAutoRequestedRef.current = true;
    startWatching(true);
  }, [startWatching]);

  // 지도를 처음 열 때 아직 거부되지 않았다면 위치 권한을 1회 자동 요청한다.
  const ensureLocationRequested = useCallback(() => {
    if (hasAutoRequestedRef.current || watchIdRef.current !== null) return;
    hasAutoRequestedRef.current = true;

    if (
      typeof navigator !== 'undefined' &&
      'permissions' in navigator &&
      typeof navigator.permissions?.query === 'function'
    ) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((perm) => {
          if (perm.state !== 'denied') {
            startWatching(false);
          }
        })
        .catch(() => {
          startWatching(false);
        });
      return;
    }

    startWatching(false);
  }, [startWatching]);

  const stopLocation = useCallback(() => {
    clearWatcher();
    shouldPanOnNextFixRef.current = false;
    latestFixRef.current = null;
    setCoords(null);
    setAccuracyMeters(null);
    setRawStatus('idle');
    setErrorMessage(null);
  }, [clearWatcher]);

  // 채팅 전송 직전 최신 위치를 반환한다. 권한 미허용·실패·유효 범위 초과 시 null.
  // requestIfPrompt가 true이면 지도를 열지 않은 첫 위치 질문에서도 사용자 제스처 안에서 바로 권한을 요청한다.
  const getFreshChatLocation = useCallback(
    async (
      options?: GetFreshChatLocationOptions
    ): Promise<ChatUserLocation | null> => {
      const now = Date.now();
      const cached = latestFixRef.current;
      if (cached && isFreshLocationForReuse(cached.capturedAtMs, now)) {
        const reused = buildChatUserLocation(cached, now);
        if (reused) return reused;
      }

      if (
        typeof navigator === 'undefined' ||
        !('geolocation' in navigator) ||
        (typeof window !== 'undefined' && window.isSecureContext === false)
      ) {
        return buildChatUserLocation(cached, now);
      }

      const isWatchingNow = watchIdRef.current !== null;
      const shouldPrompt =
        !isWatchingNow &&
        Boolean(options?.requestIfPrompt) &&
        permissionStateRef.current !== 'denied' &&
        rawStatusRef.current !== 'denied';

      if (!isWatchingNow && !shouldPrompt) {
        return buildChatUserLocation(cached, now);
      }

      if (shouldPrompt) {
        hasAutoRequestedRef.current = true;
      }

      return new Promise<ChatUserLocation | null>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const nextAccuracy = Number.isFinite(pos.coords.accuracy)
              ? pos.coords.accuracy
              : null;
            const freshFix: RawLocationFix = {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracyMeters: nextAccuracy,
              capturedAtMs: normalizeCapturedAtMs(pos.timestamp),
            };
            latestFixRef.current = freshFix;
            permissionStateRef.current = 'granted';
            setCoords({ lat: freshFix.lat, lng: freshFix.lng });
            setAccuracyMeters(nextAccuracy);
            setRawStatus('active');
            setErrorMessage(null);
            if (shouldPrompt && watchIdRef.current === null) {
              startWatching(false);
            }
            resolve(buildChatUserLocation(freshFix, Date.now()));
          },
          (err) => {
            if (shouldPrompt && err.code === 1) {
              const info = getErrorInfo(err.code);
              permissionStateRef.current = 'denied';
              setRawStatus(info.status);
              setErrorMessage(info.message);
            }
            resolve(buildChatUserLocation(latestFixRef.current, Date.now()));
          },
          shouldPrompt ? CHAT_PROMPT_OPTIONS : CHAT_REFRESH_OPTIONS
        );
      });
    },
    [startWatching]
  );

  // 이미 위치 권한이 허용된 브라우저에서는 팝업 없이 백그라운드 추적을 시작한다.
  useEffect(() => {
    let cancelled = false;
    let permissionStatus: PermissionStatus | null = null;
    const handlePermissionChange = () => {
      if (cancelled || !permissionStatus) return;
      permissionStateRef.current = permissionStatus.state;
      if (permissionStatus.state === 'granted' && watchIdRef.current === null) {
        startWatching(false);
      }
    };

    if (
      typeof navigator !== 'undefined' &&
      'permissions' in navigator &&
      typeof navigator.permissions?.query === 'function'
    ) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((perm) => {
          if (cancelled) return;
          permissionStatus = perm;
          permissionStateRef.current = perm.state;
          perm.addEventListener?.('change', handlePermissionChange);
          if (perm.state === 'granted') {
            startWatching(false);
          }
        })
        .catch(() => {
          // Permissions API 미지원 환경은 버튼 클릭 또는 위치 질문 시 요청
        });
    }
    return () => {
      cancelled = true;
      permissionStatus?.removeEventListener?.('change', handlePermissionChange);
      clearWatcher();
    };
  }, [startWatching, clearWatcher]);

  const derived = useMemo(() => {
    if (!coords) {
      return {
        pixelPosition: null as Point | null,
        accuracyPx: null as number | null,
        isInsideCampus: false,
        status: rawStatus,
        statusMessage:
          rawStatus === 'locating'
            ? '현재 위치를 확인하고 있어요...'
            : errorMessage,
      };
    }

    const pt = wgs84ToMapPixel(coords, mapSize);
    const inside = isInsideCampusMap(pt, mapSize);

    if (!inside) {
      return {
        pixelPosition: null as Point | null,
        accuracyPx: null as number | null,
        isInsideCampus: false,
        status: 'out_of_bounds' as UserLocationStatus,
        statusMessage: '현재 위치가 캠퍼스 지도 범위 밖이에요.',
      };
    }

    const isLowAccuracy =
      accuracyMeters !== null &&
      accuracyMeters > CHAT_LOCATION_MAX_ACCURACY_METERS;

    return {
      pixelPosition: pt,
      accuracyPx:
        accuracyMeters !== null
          ? metersToMapPixels(accuracyMeters, mapSize)
          : null,
      isInsideCampus: true,
      status: 'active' as UserLocationStatus,
      statusMessage: isLowAccuracy
        ? `현재 위치 오차가 커요(약 ${Math.round(accuracyMeters)}m). 실내에서는 부정확할 수 있어요.`
        : null,
    };
  }, [coords, mapSize, rawStatus, errorMessage, accuracyMeters]);

  return {
    status: derived.status,
    coords,
    pixelPosition: derived.pixelPosition,
    accuracyMeters,
    accuracyPx: derived.accuracyPx,
    isInsideCampus: derived.isInsideCampus,
    isWatching,
    statusMessage: derived.statusMessage,
    panRequestSeq,
    requestLocation,
    ensureLocationRequested,
    stopLocation,
    getFreshChatLocation,
  };
}
