import { describe, expect, it } from 'vitest';
import type { RouteResponse } from '../../shared/types/api';
import { CAMPUS_BASE_MAP_SIZE, metersToMapPixels } from './campusCoords';
import {
  distanceToOutdoorRouteMeters,
  findAutoAdvanceStepIndex,
  isNearRouteDestination,
  isNearRouteStart,
  LIVE_TRACKING_MAX_ACCURACY_METERS,
  OFF_ROUTE_THRESHOLD_METERS,
  pointToPolylineDistancePx,
  REROUTE_COOLDOWN_MS,
  shouldTriggerOffRouteReroute,
} from './routeTracking';

function createSampleRoute(indoorOnly = false): RouteResponse {
  return {
    summary: {
      from: { id: 1, name: '정문' },
      to: { id: 2, name: '혜화관' },
      totalSeconds: 180,
      totalKcal: 12,
      floorChanges: 0,
      usesRoad: false,
      usesShortcut: false,
      savedSeconds: null,
    },
    segments: indoorOnly
      ? [
          {
            index: 0,
            indoor: true,
            buildingId: 2,
            floor: 2,
            floorImageUrl: null,
            isShortcut: false,
            name: null,
            points: [
              { nodeId: 1, x: 1000, y: 2000 },
              { nodeId: 2, x: 1200, y: 2000 },
            ],
          },
        ]
      : [
          {
            index: 0,
            indoor: false,
            buildingId: null,
            floor: 0,
            floorImageUrl: null,
            isShortcut: false,
            name: null,
            points: [
              { nodeId: 1, x: 1000, y: 2000 },
              { nodeId: 2, x: 1400, y: 2000 },
              { nodeId: 3, x: 1400, y: 2400 },
            ],
          },
        ],
    steps: [
      {
        index: 0,
        segmentIndex: 0,
        action: 'START',
        text: '정문에서 출발하세요.',
        position: { x: 1000, y: 2000 },
        floor: indoorOnly ? 2 : 0,
        seconds: 0,
      },
      {
        index: 1,
        segmentIndex: 0,
        action: 'WALK',
        text: '우회전하세요.',
        position: { x: 1400, y: 2000 },
        floor: indoorOnly ? 2 : 0,
        seconds: 90,
      },
      {
        index: 2,
        segmentIndex: 0,
        action: 'ARRIVE',
        text: '혜화관에 도착했습니다.',
        position: { x: 1400, y: 2400 },
        floor: indoorOnly ? 2 : 0,
        seconds: 90,
      },
    ],
  };
}

describe('routeTracking', () => {
  it('폴리라인 최단 거리를 정확히 계산한다', () => {
    const path = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    expect(pointToPolylineDistancePx({ x: 50, y: 30 }, path)).toBeCloseTo(
      30,
      5
    );
    expect(pointToPolylineDistancePx({ x: 120, y: 50 }, path)).toBeCloseTo(
      20,
      5
    );
  });

  it('실외 경로까지 거리를 미터로 계산하고 순수 실내 경로는 null을 반환한다', () => {
    const outdoorRoute = createSampleRoute(false);
    const offsetPx = metersToMapPixels(40, CAMPUS_BASE_MAP_SIZE);
    const dist = distanceToOutdoorRouteMeters(
      { x: 1200, y: 2000 + offsetPx },
      outdoorRoute
    );
    expect(dist).not.toBeNull();
    expect(dist!).toBeCloseTo(40, 1);

    const indoorRoute = createSampleRoute(true);
    expect(
      distanceToOutdoorRouteMeters({ x: 1100, y: 2000 }, indoorRoute)
    ).toBeNull();
  });

  it('앞선 실외 단계 반경 안에 들어오거나 경로를 따라 이동하며 앞선 단계에 더 가까워지면 자동 진행한다', () => {
    const route = createSampleRoute(false);
    const within10m = metersToMapPixels(10, CAMPUS_BASE_MAP_SIZE);
    expect(
      findAutoAdvanceStepIndex({ x: 1400 + within10m, y: 2000 }, route, 0)
    ).toBe(1);

    // 경로선 위에서 단계 0(1000,2000)보다 단계 1(1400,2000)에 더 가까워지면 정확히 찍지 않아도 진행
    expect(
      findAutoAdvanceStepIndex({ x: 1260, y: 2000 }, route, 0)
    ).toBe(1);

    // 이미 지나온 단계로는 되돌아가지 않는다
    expect(
      findAutoAdvanceStepIndex({ x: 1000, y: 2000 }, route, 1)
    ).toBeNull();

    // 경로에서 40m 이상 이탈한 상태에서는 단계를 임의로 넘기지 않는다
    const away40m = metersToMapPixels(40, CAMPUS_BASE_MAP_SIZE);
    expect(
      findAutoAdvanceStepIndex({ x: 1400 + away40m, y: 2000 }, route, 0)
    ).toBeNull();
  });

  it('시작점 및 도착점 근접 여부를 판별한다', () => {
    const route = createSampleRoute(false);
    expect(isNearRouteStart({ x: 1050, y: 2000 }, route)).toBe(true);
    expect(isNearRouteStart({ x: 1400, y: 2400 }, route)).toBe(false);
    expect(isNearRouteDestination({ x: 1410, y: 2400 }, route)).toBe(true);
    expect(isNearRouteDestination({ x: 1000, y: 2000 }, route)).toBe(false);
  });

  it('현재 위치 출발·정확도 50m 이하·쿨다운 충족·실외 단계·오차 이상 이탈일 때만 자동 재탐색을 허용한다', () => {
    const base = {
      isTrackingCurrentLocation: true,
      isInsideCampus: true,
      accuracyMeters: 15,
      isRouteLoading: false,
      nowMs: 100_000,
      lastRerouteAtMs: 100_000 - REROUTE_COOLDOWN_MS,
      offRouteDistanceMeters: OFF_ROUTE_THRESHOLD_METERS,
      isNearDestination: false,
      isViewingIndoorStep: false,
    };

    expect(shouldTriggerOffRouteReroute(base)).toBe(true);
    // 정확도가 42m여도 이탈 거리가 45m로 오차보다 크면 재탐색 허용, 40m면 보류
    expect(
      shouldTriggerOffRouteReroute({
        ...base,
        accuracyMeters: 42,
        offRouteDistanceMeters: 45,
      })
    ).toBe(true);
    expect(
      shouldTriggerOffRouteReroute({
        ...base,
        accuracyMeters: 42,
        offRouteDistanceMeters: 40,
      })
    ).toBe(false);
    // 실내 단계 평면도를 보고 있을 때는 자동 재탐색을 막는다
    expect(
      shouldTriggerOffRouteReroute({ ...base, isViewingIndoorStep: true })
    ).toBe(false);
    expect(
      shouldTriggerOffRouteReroute({ ...base, isTrackingCurrentLocation: false })
    ).toBe(false);
    expect(
      shouldTriggerOffRouteReroute({
        ...base,
        accuracyMeters: LIVE_TRACKING_MAX_ACCURACY_METERS + 1,
      })
    ).toBe(false);
    expect(
      shouldTriggerOffRouteReroute({
        ...base,
        lastRerouteAtMs: 100_000 - REROUTE_COOLDOWN_MS + 100,
      })
    ).toBe(false);
    expect(
      shouldTriggerOffRouteReroute({
        ...base,
        offRouteDistanceMeters: OFF_ROUTE_THRESHOLD_METERS - 1,
      })
    ).toBe(false);
    expect(
      shouldTriggerOffRouteReroute({ ...base, isNearDestination: true })
    ).toBe(false);
  });
});
