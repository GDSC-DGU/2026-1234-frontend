export const DEFAULT_ZOOM = -1; // 배율 약 50%
export const LABEL_HIDE_ZOOM = -1.55; // 이보다 더 축소되면 건물 라벨을 점으로 줄인다
export const MAX_FIT_ZOOM = 0;

export function toLatLng(p: { x: number; y: number }): [number, number] {
  return [p.y, p.x];
}

export function isNearPoint(
  a: { x: number; y: number },
  b: { x: number; y: number } | null | undefined,
  threshold: number
): boolean {
  return b ? Math.hypot(a.x - b.x, a.y - b.y) < threshold : false;
}

export function clampMapPixel(
  latlng: { lat: number; lng: number },
  bounds: { width: number; height: number }
): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(bounds.width, Math.round(latlng.lng))),
    y: Math.max(0, Math.min(bounds.height, Math.round(latlng.lat))),
  };
}

export interface MapPoint {
  x: number;
  y: number;
}

/**
 * 경로 폴리라인에서 target에 가장 가까운 투영 지점을 찾아
 * 지나온 구간(passed)과 가야할 구간(remaining)으로 분리한다.
 */
export function splitPolylineAtPoint(
  points: MapPoint[],
  target: MapPoint
): { passed: MapPoint[]; remaining: MapPoint[] } {
  if (points.length < 2) {
    return { passed: [], remaining: points };
  }

  let bestSegIdx = 0;
  let bestT = 0;
  let bestDistSq = Infinity;
  let bestProj: MapPoint = points[0];

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    const rawT =
      lenSq > 0 ? ((target.x - a.x) * dx + (target.y - a.y) * dy) / lenSq : 0;
    const t = Math.max(0, Math.min(1, rawT));
    const px = a.x + t * dx;
    const py = a.y + t * dy;
    const distSq = (target.x - px) ** 2 + (target.y - py) ** 2;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestSegIdx = i;
      bestT = t;
      bestProj = { x: px, y: py };
    }
  }

  const atStart = bestSegIdx === 0 && bestT <= 0.001;
  const atEnd = bestSegIdx === points.length - 2 && bestT >= 0.999;

  if (atStart) {
    return { passed: [], remaining: points };
  }
  if (atEnd) {
    return { passed: points, remaining: [] };
  }

  const passed =
    bestT <= 0.001
      ? points.slice(0, bestSegIdx + 1)
      : [...points.slice(0, bestSegIdx + 1), bestProj];
  const remaining =
    bestT >= 0.999
      ? points.slice(bestSegIdx + 1)
      : [bestProj, ...points.slice(bestSegIdx + 1)];

  return { passed, remaining };
}

interface PolylineProjection {
  distPx: number;
  progressPx: number;
}

function projectPointOntoPolyline(
  points: MapPoint[],
  target: MapPoint
): PolylineProjection {
  let bestDistSq = Infinity;
  let bestProgressPx = 0;
  let accLengthPx = 0;

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    const segLen = Math.sqrt(lenSq);
    const rawT =
      lenSq > 0 ? ((target.x - a.x) * dx + (target.y - a.y) * dy) / lenSq : 0;
    const t = Math.max(0, Math.min(1, rawT));
    const px = a.x + t * dx;
    const py = a.y + t * dy;
    const distSq = (target.x - px) ** 2 + (target.y - py) ** 2;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestProgressPx = accLengthPx + segLen * t;
    }
    accLengthPx += segLen;
  }

  return {
    distPx: Math.sqrt(bestDistSq),
    progressPx: bestProgressPx,
  };
}

/**
 * 기본 단계 지점(stepTarget)으로 경로선을 분리하되,
 * 실시간 위치(livePosition)가 경로선 근처(maxSnapDistancePx 이내)이고
 * 현재 단계보다 더 앞쪽으로 진행했다면 파란 점 위치까지 온 길(실선)을 확장한다.
 */
export function splitPolylineWithLiveProgress(
  points: MapPoint[],
  stepTarget: MapPoint,
  livePosition: MapPoint | null | undefined,
  maxSnapDistancePx = 120
): { passed: MapPoint[]; remaining: MapPoint[] } {
  if (points.length < 2 || !livePosition) {
    return splitPolylineAtPoint(points, stepTarget);
  }

  const stepProj = projectPointOntoPolyline(points, stepTarget);
  const liveProj = projectPointOntoPolyline(points, livePosition);

  if (
    liveProj.distPx <= maxSnapDistancePx &&
    liveProj.progressPx > stepProj.progressPx
  ) {
    return splitPolylineAtPoint(points, livePosition);
  }

  return splitPolylineAtPoint(points, stepTarget);
}
