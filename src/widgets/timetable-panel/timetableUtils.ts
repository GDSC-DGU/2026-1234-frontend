import { formatFloorLabel } from '../../shared/api/apiClient';
import { Course, CourseInput, Day } from '../../shared/types/timetable';

export const DAY_ORDER: Day[] = [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
];

export const DAY_LABELS: Record<Day, string> = {
  MON: '월',
  TUE: '화',
  WED: '수',
  THU: '목',
  FRI: '금',
  SAT: '토',
  SUN: '일',
};

export const HOUR_HEIGHT_PX = 48;

export interface CourseFormState {
  name: string;
  day: Day;
  startTime: string;
  endTime: string;
  buildingName: string;
  roomNumber: string;
  roomDescription: string;
}

export const EMPTY_COURSE_FORM: CourseFormState = {
  name: '',
  day: 'MON',
  startTime: '10:30',
  endTime: '12:00',
  buildingName: '',
  roomNumber: '',
  roomDescription: '',
};

export function getDefaultSelectedDay(date: Date = new Date()): Day {
  const map: Day[] = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const today = map[date.getDay()];
  return today === 'SAT' || today === 'SUN' ? 'MON' : today;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 9 * 60;
  return h * 60 + m;
}

export function getLocationBadge(course: Course): {
  label: string;
  tone: 'floor' | 'building' | 'none';
} {
  if (!course.location) {
    return { label: '위치 미연결', tone: 'none' };
  }
  if (course.location.precision === 'FLOOR' && course.location.floor !== null) {
    return {
      label: `${formatFloorLabel(course.location.floor)} 안내`,
      tone: 'floor',
    };
  }
  return { label: '건물 안내', tone: 'building' };
}

export function formatCourseRoom(course: Course): string {
  const parts: string[] = [];
  if (course.buildingName) parts.push(course.buildingName);
  if (course.roomNumber) parts.push(course.roomNumber);
  if (parts.length > 0) return parts.join(' ');
  if (course.room) return course.room;
  if (course.roomDescription) return course.roomDescription;
  return '강의실 미지정';
}

export function getVisibleDays(courses: Course[]): Day[] {
  const base: Day[] = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
  if (courses.some((c) => c.day === 'SAT')) base.push('SAT');
  if (courses.some((c) => c.day === 'SUN')) base.push('SUN');
  return base;
}

export function getTimetableHourRange(courses: Course[]): {
  startHour: number;
  endHour: number;
  hours: number[];
} {
  let minH = 9;
  let maxH = 18;
  for (const c of courses) {
    const s = Math.floor(timeToMinutes(c.startTime) / 60);
    const e = Math.ceil(timeToMinutes(c.endTime) / 60);
    if (s < minH) minH = s;
    if (e > maxH) maxH = e;
  }
  const startHour = Math.max(0, Math.min(minH, 20));
  const endHour = Math.min(24, Math.max(startHour + 4, maxH));
  const hours: number[] = [];
  for (let h = startHour; h < endHour; h += 1) hours.push(h);
  return { startHour, endHour, hours };
}

export function buildCourseShadeMap(courses: Course[]): Map<string, number> {
  const map = new Map<string, number>();
  let idx = 0;
  for (const c of courses) {
    const key = c.name.trim();
    if (!map.has(key)) {
      map.set(key, idx % 6);
      idx += 1;
    }
  }
  return map;
}

export interface LaidOutCourse {
  course: Course;
  colIndex: number;
  colCount: number;
}

/**
 * 같은 요일에 동시간대 겹치는 수업들을 겹침 클러스터 단위로 좌우 컬럼 분할한다.
 */
export function layoutDayCourses(dayCourses: Course[]): LaidOutCourse[] {
  if (dayCourses.length === 0) return [];

  const sorted = dayCourses
    .map((course) => ({
      course,
      startMin: timeToMinutes(course.startTime),
      endMin: Math.max(
        timeToMinutes(course.endTime),
        timeToMinutes(course.startTime) + 1
      ),
    }))
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const result: LaidOutCourse[] = [];
  let cluster: Array<{
    course: Course;
    startMin: number;
    endMin: number;
    colIndex: number;
  }> = [];
  let colEnds: number[] = [];
  let clusterMaxEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colCount = colEnds.length;
    for (const item of cluster) {
      result.push({
        course: item.course,
        colIndex: item.colIndex,
        colCount,
      });
    }
    cluster = [];
    colEnds = [];
    clusterMaxEnd = -1;
  };

  for (const item of sorted) {
    if (cluster.length > 0 && item.startMin >= clusterMaxEnd) {
      flushCluster();
    }

    let colIndex = colEnds.findIndex((end) => end <= item.startMin);
    if (colIndex === -1) {
      colIndex = colEnds.length;
      colEnds.push(item.endMin);
    } else {
      colEnds[colIndex] = item.endMin;
    }

    cluster.push({ ...item, colIndex });
    if (item.endMin > clusterMaxEnd) {
      clusterMaxEnd = item.endMin;
    }
  }
  flushCluster();

  return result;
}

/**
 * 과목명(앞뒤 공백 제거 기준)이 일치하고 서버 ID가 있는 수업 목록을 반환한다.
 */
export function findSameNameCourses(
  courses: Course[],
  targetName: string
): Course[] {
  const normalized = targetName.trim();
  if (!normalized) return [];
  return courses.filter(
    (c) => c.id !== null && c.name.trim() === normalized
  );
}

/**
 * 같은 과목명을 가진 다른 시간대 수업 목록을 반환한다.
 */
export function findSiblingCourses(
  courses: Course[],
  targetCourseId: number,
  targetName: string
): Course[] {
  return findSameNameCourses(courses, targetName).filter(
    (c) => c.id !== targetCourseId
  );
}

export interface SharedCourseMetadata {
  name: string;
  buildingName: string | null;
  roomNumber: string | null;
  roomDescription: string | null;
}

/**
 * 같은 과목의 다른 시간대 수업에 과목명·강의실 정보만 반영하는 PUT 페이로드를 만든다.
 * 각 수업의 고유 요일·시간·weeks는 유지하고, 건물·호실이 바뀐 경우에만 원본 room 문자열을 비운다.
 */
export function buildSiblingUpdatePayload(
  sibling: Course,
  shared: SharedCourseMetadata
): CourseInput {
  const prevBuilding = (sibling.buildingName ?? '').trim();
  const prevRoomNumber = (sibling.roomNumber ?? '').trim();
  const nextBuilding = (shared.buildingName ?? '').trim();
  const nextRoomNumber = (shared.roomNumber ?? '').trim();
  const roomFieldsChanged =
    nextBuilding !== prevBuilding || nextRoomNumber !== prevRoomNumber;

  return {
    name: shared.name.trim(),
    day: sibling.day,
    startTime: sibling.startTime,
    endTime: sibling.endTime,
    buildingName: nextBuilding || null,
    roomNumber: nextRoomNumber || null,
    roomDescription: (shared.roomDescription ?? '').trim() || null,
    weeks: sibling.weeks ?? null,
    room: roomFieldsChanged ? null : (sibling.room ?? null),
  };
}
