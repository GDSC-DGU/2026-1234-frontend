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
