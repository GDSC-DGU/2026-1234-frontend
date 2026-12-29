import { describe, expect, it } from 'vitest';
import {
  clampMapPixel,
  isNearPoint,
  splitPolylineAtPoint,
  splitPolylineWithLiveProgress,
  toLatLng,
} from './map2dGeometry';

describe('map2dGeometry', () => {
  it('toLatLng는 픽셀 좌표 (x, y)를 Leaflet [y, x] 튜플로 변환한다', () => {
    expect(toLatLng({ x: 1100, y: 2600 })).toEqual([2600, 1100]);
  });

  it('isNearPoint는 유클리드 거리가 threshold 미만일 때만 true를 반환한다', () => {
    expect(isNearPoint({ x: 100, y: 100 }, { x: 103, y: 104 }, 6)).toBe(true);
    expect(isNearPoint({ x: 100, y: 100 }, { x: 103, y: 104 }, 5)).toBe(false);
    expect(isNearPoint({ x: 100, y: 100 }, null, 50)).toBe(false);
  });

  it('clampMapPixel은 좌표를 반올림하고 지도 경계 [0, width/height] 안으로 고정한다', () => {
    expect(
      clampMapPixel({ lat: 2600.4, lng: 1100.6 }, { width: 3000, height: 5333 })
    ).toEqual({ x: 1101, y: 2600 });
    expect(
      clampMapPixel({ lat: -20, lng: 4500 }, { width: 3000, height: 5333 })
    ).toEqual({ x: 3000, y: 0 });
  });

  it('splitPolylineAtPoint는 현재 단계 좌표를 기준으로 온 길과 가야할 길을 분리한다', () => {
    const line = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];

    expect(splitPolylineAtPoint(line, { x: 0, y: 0 })).toEqual({
      passed: [],
      remaining: line,
    });

    expect(splitPolylineAtPoint(line, { x: 100, y: 100 })).toEqual({
      passed: line,
      remaining: [],
    });

    expect(splitPolylineAtPoint(line, { x: 50, y: 0 })).toEqual({
      passed: [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
      ],
      remaining: [
        { x: 50, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ],
    });
  });

  it('splitPolylineWithLiveProgress는 파란 점이 경로 근처에서 앞쪽으로 진행했을 때만 실선을 확장한다', () => {
    const line = [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
    ];

    // 단계 지점(40)보다 파란 점(120, 오프셋 10px)이 앞쪽이면 파란 점까지 실선 확장
    expect(
      splitPolylineWithLiveProgress(line, { x: 40, y: 0 }, { x: 120, y: 10 }, 50)
    ).toEqual({
      passed: [
        { x: 0, y: 0 },
        { x: 120, y: 0 },
      ],
      remaining: [
        { x: 120, y: 0 },
        { x: 200, y: 0 },
      ],
    });

    // 파란 점이 경로선에서 너무 멀면(80px > 50px) 단계 지점 기준 유지
    expect(
      splitPolylineWithLiveProgress(line, { x: 40, y: 0 }, { x: 120, y: 80 }, 50)
    ).toEqual({
      passed: [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
      ],
      remaining: [
        { x: 40, y: 0 },
        { x: 200, y: 0 },
      ],
    });

    // 사용자가 수동으로 앞선 단계(150)를 미리 보고 있을 때는 파란 점(80)으로 되돌리지 않음
    expect(
      splitPolylineWithLiveProgress(line, { x: 150, y: 0 }, { x: 80, y: 0 }, 50)
    ).toEqual({
      passed: [
        { x: 0, y: 0 },
        { x: 150, y: 0 },
      ],
      remaining: [
        { x: 150, y: 0 },
        { x: 200, y: 0 },
      ],
    });
  });
});
