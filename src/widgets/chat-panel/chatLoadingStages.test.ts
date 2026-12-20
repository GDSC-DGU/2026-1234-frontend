import { describe, expect, it } from 'vitest';
import { resolveLoadingStages } from './chatLoadingStages';

describe('resolveLoadingStages', () => {
  it('로그인 상태에서 시간표 관련 질문은 시간표 단계 문구를 반환한다', () => {
    const stages = resolveLoadingStages('다음 수업 가는 길 알려줘', true);
    expect(stages.map((s) => s.active)).toEqual([
      '내 시간표를 확인하고 있어요',
      '수업과 이동 정보를 살펴보고 있어요',
      '답변을 정리하고 있어요',
    ]);
    expect(stages[0].done).toBe('내 시간표를 확인했어요');
  });

  it('로그인 상태에서 학식 관련 질문은 식단 단계 문구를 반환한다', () => {
    const stages = resolveLoadingStages('오늘 상록원 2층 점심 메뉴 뭐야?', true);
    expect(stages.map((s) => s.active)).toEqual([
      '상록원 식단 정보를 확인하고 있어요',
      '오늘 메뉴를 살펴보고 있어요',
      '답변을 정리하고 있어요',
    ]);
  });

  it('로그인 상태에서 길안내 관련 질문은 경로 단계 문구를 반환한다', () => {
    const stages = resolveLoadingStages('정문에서 신공학관 가는 길 알려줘', true);
    expect(stages.map((s) => s.active)).toEqual([
      '출발지와 캠퍼스 위치를 확인하고 있어요',
      '최적 이동 경로를 찾고 있어요',
      '안내 문장을 정리하고 있어요',
    ]);
  });

  it('로그인 상태에서 공지 관련 질문은 공지 단계 문구를 반환한다', () => {
    const stages = resolveLoadingStages('이번 학기 장학금 공지 알려줘', true);
    expect(stages.map((s) => s.active)).toEqual([
      '동국대 공지사항을 살펴보고 있어요',
      '관련 내용을 확인하고 있어요',
      '핵심 내용을 정리하고 있어요',
    ]);
  });

  it('로그인 상태에서 일반 질문은 기본 단계 문구를 반환한다', () => {
    const stages = resolveLoadingStages('안녕 아코봇', true);
    expect(stages.map((s) => s.active)).toEqual([
      '질문을 살펴보고 있어요',
      '관련 캠퍼스 정보를 확인하고 있어요',
      '답변을 정리하고 있어요',
    ]);
  });

  it('비로그인 상태에서 길안내 질문과 일반 질문을 구분한다', () => {
    expect(
      resolveLoadingStages('정문에서 중앙도서관 가는 길', false).map(
        (s) => s.active
      )
    ).toEqual([
      '캠퍼스 장소를 확인하고 있어요',
      '이동 경로를 계산하고 있어요',
    ]);
    expect(
      resolveLoadingStages('학사 공지 보여줘', false).map((s) => s.active)
    ).toEqual([
      '캠퍼스 정보를 찾고 있어요',
      '안내 내용을 정리하고 있어요',
    ]);
  });
});
