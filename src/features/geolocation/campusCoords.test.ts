import { describe, expect, it } from 'vitest';
import {
  CAMPUS_BASE_MAP_SIZE,
  isInsideCampusMap,
  mapPixelToWgs84,
  metersToMapPixels,
  wgs84ToMapPixel,
} from './campusCoords';

describe('campusCoords', () => {
  it('maps Dongguk main buildings within ~20px of backend pixel positions', () => {
    const samples = [
      {
        name: '본관',
        geo: { lat: 37.558499, lng: 126.999503 },
        expected: { x: 1145.5, y: 2539.0 },
      },
      {
        name: '다향관',
        geo: { lat: 37.55869, lng: 127.000395 },
        expected: { x: 1469.5, y: 2464.0 },
      },
      {
        name: '체육관',
        geo: { lat: 37.559809, lng: 127.000276 },
        expected: { x: 1424.0, y: 1961.0 },
      },
      {
        name: '문화관',
        geo: { lat: 37.557861, lng: 127.003086 },
        expected: { x: 2421.0, y: 2837.0 },
      },
      {
        name: '학술관',
        geo: { lat: 37.558065, lng: 127.00358 },
        expected: { x: 2600.5, y: 2738.0 },
      },
      {
        name: '학림관',
        geo: { lat: 37.560281, lng: 126.999829 },
        expected: { x: 1275.0, y: 1744.0 },
      },
    ];

    for (const sample of samples) {
      const pt = wgs84ToMapPixel(sample.geo);
      const dist = Math.hypot(pt.x - sample.expected.x, pt.y - sample.expected.y);
      expect(dist, `${sample.name} error ${dist.toFixed(1)}px`).toBeLessThan(20);
    }
  });

  it('round-trips wgs84 -> pixel -> wgs84 accurately', () => {
    const original = { lat: 37.558499, lng: 126.999503 };
    const pixel = wgs84ToMapPixel(original);
    const recovered = mapPixelToWgs84(pixel);

    expect(recovered.lat).toBeCloseTo(original.lat, 6);
    expect(recovered.lng).toBeCloseTo(original.lng, 6);
  });

  it('scales coordinates when mapSize differs from base size', () => {
    const geo = { lat: 37.558499, lng: 126.999503 };
    const base = wgs84ToMapPixel(geo, CAMPUS_BASE_MAP_SIZE);
    const half = wgs84ToMapPixel(geo, { width: 1500, height: 2666.5 });

    expect(half.x).toBeCloseTo(base.x / 2, 3);
    expect(half.y).toBeCloseTo(base.y / 2, 3);
  });

  it('detects whether a pixel point is inside campus map bounds', () => {
    const inside = wgs84ToMapPixel({ lat: 37.558499, lng: 126.999503 });
    const gangnam = wgs84ToMapPixel({ lat: 37.4979, lng: 127.0276 });

    expect(isInsideCampusMap(inside)).toBe(true);
    expect(isInsideCampusMap(gangnam)).toBe(false);
    expect(isInsideCampusMap({ x: -5, y: 100 })).toBe(false);
    expect(isInsideCampusMap({ x: -5, y: 100 }, CAMPUS_BASE_MAP_SIZE, 10)).toBe(true);
  });

  it('converts meters to pixels proportionally', () => {
    expect(metersToMapPixels(0)).toBe(0);
    expect(metersToMapPixels(-10)).toBe(0);
    expect(metersToMapPixels(10)).toBeCloseTo(40.11, 1);
  });
});
