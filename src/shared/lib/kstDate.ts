import type { Day } from '../types/timetable';

const KST_WEEKDAY_MAP: Record<string, Day> = {
  Sun: 'SUN',
  Mon: 'MON',
  Tue: 'TUE',
  Wed: 'WED',
  Thu: 'THU',
  Fri: 'FRI',
  Sat: 'SAT',
};

/**
 * 브라우저 로컬 시간대와 무관하게 `Asia/Seoul`(KST) 기준 요일을 반환한다.
 */
export function getKstDay(date: Date = new Date()): Day {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul',
    weekday: 'short',
  }).format(date);
  return KST_WEEKDAY_MAP[weekday] ?? 'MON';
}
