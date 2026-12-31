import { describe, expect, it } from 'vitest';
import {
  extractPrimaryMenuLine,
  formatShortDate,
  summarizeCafeteriaMenu,
} from './cafeteriaSummary';

describe('cafeteriaSummary', () => {
  it('운영시간·휴게시간·장식선·원산지 괄호줄을 건너뛰고 첫 메뉴 줄을 추출한다', () => {
    const raw = [
      '************',
      '운영시간 11:30~14:00',
      '휴게시간 14:00~17:00',
      '-더진국-',
      '(돼지고기: 국내산)',
      '수육국밥 7,500원',
      '얼큰국밥 8,000원',
    ].join('\n');

    expect(extractPrimaryMenuLine(raw)).toBe('수육국밥 7,500원');
  });

  it('상록원1층식당(솥앤누들)의 ****솥밥**** 형태 다중 기호 헤더를 건너뛴다', () => {
    const raw = [
      '****솥밥****',
      '11:00~14:30',
      '우삼겹숙주솥밥 6,500원',
      '김치제육솥밥 6,500원',
    ].join('\n');

    expect(extractPrimaryMenuLine(raw)).toBe('우삼겹숙주솥밥 6,500원');
  });

  it('corner가 "메뉴"이면 접두사를 생략하고, 일반 코너명이면 접두사를 붙인다', () => {
    expect(
      summarizeCafeteriaMenu({
        name: '상록원 1층',
        closed: false,
        meals: [
          {
            meal: '중식',
            corner: '메뉴',
            menu: '11:00~14:00\n치즈돈까스 6,000원',
          },
        ],
      })
    ).toEqual({
      summary: '치즈돈까스 6,000원',
      mealLabel: '중식',
    });

    expect(
      summarizeCafeteriaMenu({
        name: '상록원 3층',
        closed: false,
        meals: [
          {
            meal: '중식',
            corner: '집밥',
            menu: '제육덮밥 5,500원',
          },
        ],
      })
    ).toEqual({
      summary: '집밥 · 제육덮밥 5,500원',
      mealLabel: '중식',
    });
  });

  it('휴무이거나 메뉴가 없으면 휴무 안내를 반환한다', () => {
    expect(
      summarizeCafeteriaMenu({
        name: '상록원 2층',
        closed: true,
        meals: [],
      })
    ).toEqual({
      summary: '오늘은 운영하지 않아요.',
      mealLabel: '휴무',
    });
  });

  it('formatShortDate는 ISO 날짜를 M/D 형식으로 변환한다', () => {
    expect(formatShortDate('2027-01-05')).toBe('1/5');
    expect(formatShortDate('2026-12-31')).toBe('12/31');
  });
});
