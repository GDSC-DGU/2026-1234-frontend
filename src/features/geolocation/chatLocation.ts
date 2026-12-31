import type { ChatUserLocation } from '../../shared/types/portal';

// 백엔드 app/programs/navigation/geo.py 판별 기준과 일치시킨다.
export const CHAT_LOCATION_MAX_AGE_MS = 120_000;
export const CHAT_LOCATION_MAX_FUTURE_SKEW_MS = 60_000;
export const CHAT_LOCATION_MAX_ACCURACY_METERS = 50;
export const CHAT_LOCATION_FRESH_REUSE_MS = 30_000;

const LOCATION_INTENT_PATTERN =
  /(?:현재\s*위치|현\s*위치|내\s*위치|지금\s*위치|여기(?:서|에서)?|지금\s*어디|나\s*어디|내가\s*어디|어디야|어디에\s*있|가는\s*길|길\s*안내|길\s*알려|길\s*찾|어떻게\s*가|어케\s*가|최단\s*경로|경로|빠른\s*길|편한\s*길|지름길|데려다|까지\s*(?:가|길|어떻게|얼마나|몇\s*분)|근처|가까운|주변|다음\s*(?:수업|강의))/;

const CURRENT_LOCATION_PLACE_WORDS = new Set([
  '현재위치',
  '현위치',
  '내위치',
  '지금위치',
  '여기',
  '이곳',
  '지금여기',
  '내현재위치',
]);

/**
 * 출발지 문자열이 실제 장소명이 아니라 "현재 위치"·"여기" 등을 가리키는지 판별한다.
 */
export function isCurrentLocationPlaceQuery(rawQuery: string): boolean {
  const normalized = rawQuery.replace(/\s+/g, '');
  return CURRENT_LOCATION_PLACE_WORDS.has(normalized);
}

/**
 * 지도를 거치지 않고 첫 채팅에서 바로 위치 권한을 요청할 만한
 * 길안내·현재 위치·다음 수업 관련 질문인지 판별한다.
 */
export function shouldRequestLocationForChatQuery(rawText: string): boolean {
  const text = rawText.trim();
  if (!text) return false;
  return LOCATION_INTENT_PATTERN.test(text);
}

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
 * - `accuracyMeters`가 50m를 초과해도 그대로 전달해 백엔드가 `NOT_PROVIDED` 대신
 *   `LOW_ACCURACY`("현재 위치의 정확도가 낮아...")로 정확한 이유를 안내할 수 있게 한다.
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
    (!Number.isFinite(accuracyMeters) || accuracyMeters < 0)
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
