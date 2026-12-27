import type { ChatUserLocation } from '../../shared/types/portal';

// 백엔드 app/programs/navigation/geo.py 판별 기준과 일치시킨다.
export const CHAT_LOCATION_MAX_AGE_MS = 120_000;
export const CHAT_LOCATION_MAX_FUTURE_SKEW_MS = 60_000;
export const CHAT_LOCATION_MAX_ACCURACY_METERS = 50;
export const CHAT_LOCATION_FRESH_REUSE_MS = 30_000;

export interface RawLocationFix {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  capturedAtMs: number;
  floor?: number | null;
}

export function isFreshLocationForReuse(
  capturedAtMs: number,
  nowMs: number = Date.now()
): boolean {
  if (!Number.isFinite(capturedAtMs)) return false;
  const ageMs = nowMs - capturedAtMs;
  return (
    ageMs <= CHAT_LOCATION_FRESH_REUSE_MS &&
    ageMs >= -CHAT_LOCATION_MAX_FUTURE_SKEW_MS
  );
}

/**
 * 백엔드 채팅 API(`POST /api/v1/conversations/{id}/messages`)의 `location` 바디를 만든다.
 * - `capturedAt`은 120초 이내(미래 시계 오차 60초 이내)만 허용한다.
 * - `accuracyMeters`가 50m를 초과하면 백엔드에서 버리므로 생략(`null`)한다.
 */
export function buildChatUserLocation(
  fix: RawLocationFix | null,
  nowMs: number = Date.now()
): ChatUserLocation | null {
  if (!fix) return null;

  const { lat, lng, accuracyMeters, capturedAtMs, floor } = fix;
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }

  if (!Number.isFinite(capturedAtMs)) return null;
  const ageMs = nowMs - capturedAtMs;
  if (
    ageMs > CHAT_LOCATION_MAX_AGE_MS ||
    ageMs < -CHAT_LOCATION_MAX_FUTURE_SKEW_MS
  ) {
    return null;
  }

  if (
    accuracyMeters !== null &&
    (!Number.isFinite(accuracyMeters) ||
      accuracyMeters < 0 ||
      accuracyMeters > CHAT_LOCATION_MAX_ACCURACY_METERS)
  ) {
    return null;
  }

  const payload: ChatUserLocation = {
    lat,
    lng,
    capturedAt: new Date(capturedAtMs).toISOString(),
  };

  if (accuracyMeters !== null) {
    payload.accuracyMeters = accuracyMeters;
  }
  if (floor !== undefined && floor !== null) {
    payload.floor = floor;
  }

  return payload;
}
