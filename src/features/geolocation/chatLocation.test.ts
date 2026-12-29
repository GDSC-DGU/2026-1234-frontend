import { describe, expect, it } from 'vitest';
import {
  buildChatUserLocation,
  CHAT_LOCATION_FRESH_REUSE_MS,
  CHAT_LOCATION_MAX_ACCURACY_METERS,
  CHAT_LOCATION_MAX_AGE_MS,
  CHAT_LOCATION_MAX_FUTURE_SKEW_MS,
  isCurrentLocationPlaceQuery,
  isFreshLocationForReuse,
  shouldRequestLocationForChatQuery,
} from './chatLocation';

const NOW_MS = Date.parse('2026-12-27T08:00:00.000Z');

describe('buildChatUserLocation', () => {
  it('유효한 GPS(120초 이내, 50m 이하)를 API 페이로드로 변환한다', () => {
    const result = buildChatUserLocation(
      {
        lat: 37.5582,
        lng: 127.0001,
        accuracyMeters: 18.5,
        capturedAtMs: NOW_MS - 10_000,
      },
      NOW_MS
    );

    expect(result).toEqual({
      lat: 37.5582,
      lng: 127.0001,
      accuracyMeters: 18.5,
      capturedAt: '2026-12-27T07:59:50.000Z',
    });
  });

  it('정확히 120초 전은 허용하고 초과하면 null을 반환하며, 50m 초과 오차는 백엔드 LOW_ACCURACY 판별을 위해 그대로 전달한다', () => {
    expect(
      buildChatUserLocation(
        {
          lat: 37.5582,
          lng: 127.0001,
          accuracyMeters: CHAT_LOCATION_MAX_ACCURACY_METERS,
          capturedAtMs: NOW_MS - CHAT_LOCATION_MAX_AGE_MS,
        },
        NOW_MS
      )
    ).not.toBeNull();

    expect(
      buildChatUserLocation(
        {
          lat: 37.5582,
          lng: 127.0001,
          accuracyMeters: 10,
          capturedAtMs: NOW_MS - CHAT_LOCATION_MAX_AGE_MS - 1,
        },
        NOW_MS
      )
    ).toBeNull();

    expect(
      buildChatUserLocation(
        {
          lat: 37.5582,
          lng: 127.0001,
          accuracyMeters: CHAT_LOCATION_MAX_ACCURACY_METERS + 100,
          capturedAtMs: NOW_MS,
        },
        NOW_MS
      )
    ).toEqual({
      lat: 37.5582,
      lng: 127.0001,
      accuracyMeters: CHAT_LOCATION_MAX_ACCURACY_METERS + 100,
      capturedAt: '2026-12-27T08:00:00.000Z',
    });

    expect(
      buildChatUserLocation(
        {
          lat: 37.5582,
          lng: 127.0001,
          accuracyMeters: -1,
          capturedAtMs: NOW_MS,
        },
        NOW_MS
      )
    ).toBeNull();
  });

  it('미래 시계 오차는 60초까지만 허용한다', () => {
    expect(
      buildChatUserLocation(
        {
          lat: 37.5582,
          lng: 127.0001,
          accuracyMeters: 15,
          capturedAtMs: NOW_MS + CHAT_LOCATION_MAX_FUTURE_SKEW_MS,
        },
        NOW_MS
      )
    ).not.toBeNull();

    expect(
      buildChatUserLocation(
        {
          lat: 37.5582,
          lng: 127.0001,
          accuracyMeters: 15,
          capturedAtMs: NOW_MS + CHAT_LOCATION_MAX_FUTURE_SKEW_MS + 1,
        },
        NOW_MS
      )
    ).toBeNull();
  });

  it('accuracyMeters가 null이면 필드를 생략하고 floor가 있으면 포함한다', () => {
    const result = buildChatUserLocation(
      {
        lat: 37.5582,
        lng: 127.0001,
        accuracyMeters: null,
        capturedAtMs: NOW_MS,
        floor: 3,
      },
      NOW_MS
    );

    expect(result).toEqual({
      lat: 37.5582,
      lng: 127.0001,
      capturedAt: '2026-12-27T08:00:00.000Z',
      floor: 3,
    });
  });

  it('좌표가 비정상이거나 null 입력이면 null을 반환한다', () => {
    expect(buildChatUserLocation(null, NOW_MS)).toBeNull();
    expect(
      buildChatUserLocation(
        { lat: 91, lng: 127, accuracyMeters: 10, capturedAtMs: NOW_MS },
        NOW_MS
      )
    ).toBeNull();
    expect(
      buildChatUserLocation(
        { lat: Number.NaN, lng: 127, accuracyMeters: 10, capturedAtMs: NOW_MS },
        NOW_MS
      )
    ).toBeNull();
  });
});

describe('isFreshLocationForReuse', () => {
  it('30초 이내 캐시만 즉시 재사용 가능으로 판정한다', () => {
    expect(
      isFreshLocationForReuse(NOW_MS - CHAT_LOCATION_FRESH_REUSE_MS, NOW_MS)
    ).toBe(true);
    expect(
      isFreshLocationForReuse(NOW_MS - CHAT_LOCATION_FRESH_REUSE_MS - 1, NOW_MS)
    ).toBe(false);
  });
});

describe('shouldRequestLocationForChatQuery', () => {
  it('길안내·현재 위치·다음 수업 질문에서는 위치 요청을 트리거한다', () => {
    expect(shouldRequestLocationForChatQuery('혜화관 가는 길 알려줘')).toBe(
      true
    );
    expect(
      shouldRequestLocationForChatQuery('현재 위치에서 원흥관 어떻게 가?')
    ).toBe(true);
    expect(shouldRequestLocationForChatQuery('나 지금 어디야?')).toBe(true);
    expect(shouldRequestLocationForChatQuery('여기서 가까운 카페 있어?')).toBe(
      true
    );
    expect(
      shouldRequestLocationForChatQuery('다음 수업까지 얼마나 걸려?')
    ).toBe(true);
    expect(shouldRequestLocationForChatQuery('신공학관까지 몇 분 걸려?')).toBe(
      true
    );
  });

  it('학식·공지·단순 건물 정보 질문에서는 위치 팝업을 띄우지 않는다', () => {
    expect(shouldRequestLocationForChatQuery('')).toBe(false);
    expect(shouldRequestLocationForChatQuery('오늘 학식 뭐야?')).toBe(false);
    expect(shouldRequestLocationForChatQuery('장학금 공지 알려줘')).toBe(false);
    expect(shouldRequestLocationForChatQuery('수강신청 어디서 해?')).toBe(
      false
    );
    expect(shouldRequestLocationForChatQuery('혜화관 몇 층까지 있어?')).toBe(
      false
    );
    expect(shouldRequestLocationForChatQuery('명진관 편의시설 알려줘')).toBe(
      false
    );
  });
});

describe('isCurrentLocationPlaceQuery', () => {
  it('현재 위치·여기 계열 표현만 true로 판별한다', () => {
    expect(isCurrentLocationPlaceQuery('현재 위치')).toBe(true);
    expect(isCurrentLocationPlaceQuery('현위치')).toBe(true);
    expect(isCurrentLocationPlaceQuery('여기')).toBe(true);
    expect(isCurrentLocationPlaceQuery('내 위치')).toBe(true);
    expect(isCurrentLocationPlaceQuery('혜화관')).toBe(false);
    expect(isCurrentLocationPlaceQuery('정문')).toBe(false);
  });
});
