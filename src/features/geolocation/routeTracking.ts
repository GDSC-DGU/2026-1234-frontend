import type { Point, RouteResponse } from '../../shared/types/api';
import {
  CAMPUS_BASE_MAP_SIZE,
  type MapSize,
  metersToMapPixels,
} from './campusCoords';

/** 실외 건물 밀집 구간 보행을 고려해 백엔드 기준과 동일한 50m 이하 정확도까지 자동 추적을 허용한다. */
export const LIVE_TRACKING_MAX_ACCURACY_METERS = 50;
/** 다음 실외 안내 단계 좌표에서 22m 이내로 접근하면 단계를 자동 진행한다. */
export const STEP_ADVANCE_RADIUS_METERS = 22;
/** 경로선에서 30m 이내로 따라 걷는 중 현재 단계보다 앞선 단계에 더 가까워지면 자동 진행한다. */
export const ON_ROUTE_PROGRESS_TOLERANCE_METERS = 30;
/** 실외 경로선에서 35m 이상 벗어나면 경로 이탈로 판정해 재탐색한다. */
export const OFF_ROUTE_THRESHOLD_METERS = 35;
/** 채팅 길안내 등으로 열린 경로의 시작점이 현재 위치에서 60m 이내면 현재 위치 출발 경로로 간주한다. */
export const LIVE_ORIGIN_MATCH_RADIUS_METERS = 60;
/** 자동 재탐색 최소 쿨다운(12초). */
export const REROUTE_COOLDOWN_MS = 12_000;

export function mapPixelsToMeters(
  px: number,
  mapSize: MapSize = CAMPUS_BASE_MAP_SIZE
): number {
  if (!Number.isFinite(px) || px <= 0) return 0;
  const pxPerMeter = metersToMapPixels(1, mapSize);
  return pxPerMeter > 0 ? px / pxPerMeter : 0;
}

export function pointToSegmentDistancePx(
  point: Point,
  start: Point,
  end: Point
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(point.x - start.x, point.y - start.y);
  }
  const t = Math.max(
    0,
    Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lenSq)
  );
  const projX = start.x + t * dx;
  const projY = start.y + t * dy;
  return Math.hypot(point.x - projX, point.y - projY);
}

export function pointToPolylineDistancePx(point: Point, path: Point[]): number {
  if (path.length === 0) return Number.POSITIVE_INFINITY;
  if (path.length === 1) {
    return Math.hypot(point.x - path[0].x, point.y - path[0].y);
  }
  let minDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < path.length - 1; i += 1) {
    const dist = pointToSegmentDistancePx(point, path[i], path[i + 1]);
    if (dist < minDist) {
      minDist = dist;
    }
  }
  return minDist;
}

/**
 * 현재 위치에서 경로의 실외 구간(`!indoor`)까지 최단 거리(m)를 계산한다.
 * 실외 구간이 없는 순수 실내 경로는 GPS 추적이 불가능하므로 `null`을 반환한다.
 */
export function distanceToOutdoorRouteMeters(
  point: Point,
  route: RouteResponse,
  mapSize: MapSize = CAMPUS_BASE_MAP_SIZE
): number | null {
  const outdoorSegments = route.segments.filter(
    (seg) => !seg.indoor && seg.points.length > 0
  );
  if (outdoorSegments.length === 0) return null;

  let minPx = Number.POSITIVE_INFINITY;
  for (const seg of outdoorSegments) {
    const distPx = pointToPolylineDistancePx(point, seg.points);
    if (distPx < minPx) {
      minPx = distPx;
    }
  }
  if (!Number.isFinite(minPx)) return null;
  return mapPixelsToMeters(minPx, mapSize);
}

export function isNearRouteStart(
  point: Point,
  route: RouteResponse,
  mapSize: MapSize = CAMPUS_BASE_MAP_SIZE
): boolean {
  const firstStep = route.steps[0];
  if (!firstStep) return false;
  const distPx = Math.hypot(
    point.x - firstStep.position.x,
    point.y - firstStep.position.y
  );
  return mapPixelsToMeters(distPx, mapSize) <= LIVE_ORIGIN_MATCH_RADIUS_METERS;
}

export function isNearRouteDestination(
  point: Point,
  route: RouteResponse,
  mapSize: MapSize = CAMPUS_BASE_MAP_SIZE
): boolean {
  const lastStep = route.steps[route.steps.length - 1];
  if (!lastStep || lastStep.floor !== 0) return false;
  const distPx = Math.hypot(
    point.x - lastStep.position.x,
    point.y - lastStep.position.y
  );
  return mapPixelsToMeters(distPx, mapSize) <= STEP_ADVANCE_RADIUS_METERS;
}

/**
 * 현재 위치가 앞선 실외 안내 단계(`index > currentStepIndex`)에 도달했거나
 * 경로를 따라 이동하며 현재 단계보다 앞선 단계에 더 가까워졌다면 해당 단계 인덱스를 반환한다.
 */
export function findAutoAdvanceStepIndex(
  point: Point,
  route: RouteResponse,
  currentStepIndex: number,
  mapSize: MapSize = CAMPUS_BASE_MAP_SIZE,
  accuracyMeters?: number | null
): number | null {
  if (currentStepIndex >= route.steps.length - 1) return null;
  const radiusPx = metersToMapPixels(STEP_ADVANCE_RADIUS_METERS, mapSize);

  // 1) 앞선 실외 단계 반경(22m) 안에 직접 들어온 경우 가장 가까운 앞선 단계 선택
  let bestDirectIndex: number | null = null;
  let bestDirectDistPx = Number.POSITIVE_INFINITY;

  // 2) 경로선을 따라 이동 중(이탈 허용치 = max(30m, 현재 GPS 오차)) 현재 단계보다 앞선 단계에 더 가까워진 경우
  const currentStep = route.steps[currentStepIndex];
  const distToCurrentPx = currentStep
    ? Math.hypot(
        point.x - currentStep.position.x,
        point.y - currentStep.position.y
      )
    : Number.POSITIVE_INFINITY;
  const outdoorRouteDistM = distanceToOutdoorRouteMeters(point, route, mapSize);
  const progressToleranceM =
    accuracyMeters !== null &&
    accuracyMeters !== undefined &&
    Number.isFinite(accuracyMeters)
      ? Math.max(ON_ROUTE_PROGRESS_TOLERANCE_METERS, accuracyMeters)
      : ON_ROUTE_PROGRESS_TOLERANCE_METERS;
  const isFollowingRoute =
    outdoorRouteDistM !== null && outdoorRouteDistM <= progressToleranceM;

  let bestForwardIndex: number | null = null;
  let bestForwardDistPx = distToCurrentPx;

  for (let i = currentStepIndex + 1; i < route.steps.length; i += 1) {
    const step = route.steps[i];
    if (step.floor !== 0) continue;
    const distPx = Math.hypot(
      point.x - step.position.x,
      point.y - step.position.y
    );
    if (distPx <= radiusPx && distPx < bestDirectDistPx) {
      bestDirectDistPx = distPx;
      bestDirectIndex = i;
    }
    if (isFollowingRoute && distPx < bestForwardDistPx) {
      bestForwardDistPx = distPx;
      bestForwardIndex = i;
    }
  }

  return bestDirectIndex ?? bestForwardIndex;
}

export interface OffRouteRerouteCheck {
  isTrackingCurrentLocation: boolean;
  isInsideCampus: boolean;
  accuracyMeters: number | null;
  isRouteLoading: boolean;
  nowMs: number;
  lastRerouteAtMs: number;
  offRouteDistanceMeters: number | null;
  isNearDestination: boolean;
  isViewingIndoorStep?: boolean;
}

export function shouldTriggerOffRouteReroute(
  params: OffRouteRerouteCheck
): boolean {
  if (!params.isTrackingCurrentLocation) return false;
  if (!params.isInsideCampus) return false;
  if (params.isRouteLoading) return false;
  if (params.isNearDestination) return false;
  if (params.isViewingIndoorStep) return false;
  if (
    params.accuracyMeters === null ||
    !Number.isFinite(params.accuracyMeters) ||
    params.accuracyMeters > LIVE_TRACKING_MAX_ACCURACY_METERS
  ) {
    return false;
  }
  if (params.nowMs - params.lastRerouteAtMs < REROUTE_COOLDOWN_MS) {
    return false;
  }
  if (
    params.offRouteDistanceMeters === null ||
    !Number.isFinite(params.offRouteDistanceMeters)
  ) {
    return false;
  }
  // 오차 반경보다 확실히 더 벗어났을 때만 재탐색해 GPS 튐 오발을 줄인다.
  const effectiveThreshold = Math.max(
    OFF_ROUTE_THRESHOLD_METERS,
    params.accuracyMeters
  );
  return params.offRouteDistanceMeters >= effectiveThreshold;
}
