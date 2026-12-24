import type { Point } from '../../shared/types/api';

/**
 * 동국대학교 서울캠퍼스 2D 지도(campus.png, 3000×5333) 기준 좌표 변환 모듈.
 *
 * OpenStreetMap 건물 중심 좌표와 백엔드 buildings.json 픽셀 좌표(17개 인라이어)를
 * 최소제곱 아핀(Affine) 변환으로 피팅한 계수다 (인라이어 RMSE 약 3.0m).
 *
 * 원점(0, 0)은 지도 이미지 좌상단이며 x는 동쪽(우측), y는 남쪽(하단)으로 증가한다.
 */
export const CAMPUS_BASE_MAP_SIZE = {
  width: 3000,
  height: 5333,
} as const;

export interface GeoCoords {
  lat: number;
  lng: number;
}

export interface MapSize {
  width: number;
  height: number;
}

// 캘리브레이션 중심점 (동국대 서울캠퍼스 중앙)
const ORIGIN_LAT = 37.55831221;
const ORIGIN_LNG = 127.00025389;

// 3000×5333 기준 아핀 변환 계수
// x = AX_LNG * (lng - ORIGIN_LNG) + AX_LAT * (lat - ORIGIN_LAT) + AX_OFFSET
// y = AY_LNG * (lng - ORIGIN_LNG) + AY_LAT * (lat - ORIGIN_LAT) + AY_OFFSET
const AX_LNG = 356431.555003;
const AX_LAT = 1316.712912;
const AX_OFFSET = 1418.352135;

const AY_LNG = 3703.207511;
const AY_LAT = -442629.442766;
const AY_OFFSET = 2625.810066;

// 3000×5333 기준 1미터당 평균 픽셀 수 (x ≈ 4.039 px/m, y ≈ 3.983 px/m)
const BASE_PIXELS_PER_METER = 4.011;

/**
 * WGS84 위도·경도를 2D 캠퍼스 지도 이미지 픽셀 좌표(x, y)로 변환한다.
 */
export function wgs84ToMapPixel(
  coords: GeoCoords,
  mapSize: MapSize = CAMPUS_BASE_MAP_SIZE
): Point {
  const dLng = coords.lng - ORIGIN_LNG;
  const dLat = coords.lat - ORIGIN_LAT;

  const baseX = AX_LNG * dLng + AX_LAT * dLat + AX_OFFSET;
  const baseY = AY_LNG * dLng + AY_LAT * dLat + AY_OFFSET;

  const scaleX = mapSize.width / CAMPUS_BASE_MAP_SIZE.width;
  const scaleY = mapSize.height / CAMPUS_BASE_MAP_SIZE.height;

  return {
    x: baseX * scaleX,
    y: baseY * scaleY,
  };
}

/**
 * 2D 캠퍼스 지도 이미지 픽셀 좌표(x, y)를 WGS84 위도·경도로 역변환한다.
 */
export function mapPixelToWgs84(
  point: Point,
  mapSize: MapSize = CAMPUS_BASE_MAP_SIZE
): GeoCoords {
  const baseX = (point.x * CAMPUS_BASE_MAP_SIZE.width) / mapSize.width;
  const baseY = (point.y * CAMPUS_BASE_MAP_SIZE.height) / mapSize.height;

  const dx = baseX - AX_OFFSET;
  const dy = baseY - AY_OFFSET;

  const det = AX_LNG * AY_LAT - AX_LAT * AY_LNG;
  const dLng = (dx * AY_LAT - AX_LAT * dy) / det;
  const dLat = (AX_LNG * dy - dx * AY_LNG) / det;

  return {
    lat: ORIGIN_LAT + dLat,
    lng: ORIGIN_LNG + dLng,
  };
}

/**
 * 변환된 픽셀 좌표가 지도 이미지 영역(선택적 여유 마진 포함) 안에 있는지 판별한다.
 */
export function isInsideCampusMap(
  point: Point,
  mapSize: MapSize = CAMPUS_BASE_MAP_SIZE,
  marginPx = 0
): boolean {
  return (
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    point.x >= -marginPx &&
    point.x <= mapSize.width + marginPx &&
    point.y >= -marginPx &&
    point.y <= mapSize.height + marginPx
  );
}

/**
 * 미터 단위 거리(예: GPS 정확도 반경)를 지도 픽셀 단위로 환산한다.
 */
export function metersToMapPixels(
  meters: number,
  mapSize: MapSize = CAMPUS_BASE_MAP_SIZE
): number {
  if (!Number.isFinite(meters) || meters <= 0) return 0;
  const avgScale =
    (mapSize.width / CAMPUS_BASE_MAP_SIZE.width +
      mapSize.height / CAMPUS_BASE_MAP_SIZE.height) /
    2;
  return meters * BASE_PIXELS_PER_METER * avgScale;
}
