import { describe, expect, it } from 'vitest';
import { getKstDay } from './kstDate';

describe('getKstDay', () => {
  it('UTC 자정 경계 시각도 Asia/Seoul(KST) 기준 요일로 변환한다', () => {
    // 2027-01-01T15:30:00Z === 2027-01-02 00:30:00 KST (토요일)
    expect(getKstDay(new Date('2027-01-01T15:30:00Z'))).toBe('SAT');
    // 2027-01-01T14:59:59Z === 2027-01-01 23:59:59 KST (금요일)
    expect(getKstDay(new Date('2027-01-01T14:59:59Z'))).toBe('FRI');
    // 2027-01-03T03:00:00Z === 2027-01-03 12:00:00 KST (일요일)
    expect(getKstDay(new Date('2027-01-03T03:00:00Z'))).toBe('SUN');
  });
});
