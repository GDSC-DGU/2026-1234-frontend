export const LOADING_STAGE_DELAYS_MS = [2400, 5600] as const;

export interface LoadingStageItem {
  active: string;
  done: string;
}

const TIMETABLE_PATTERN =
  /시간표|다음\s*수업|오늘\s*수업|내일\s*수업|강의실|수업|공강|교시/;
const ROUTE_PATTERN =
  /가는\s*길|어떻게\s*가|길안내|경로|지름길|최단|편한\s*길|빠른\s*길|어디|위치|건물|출발|도착|정문|후문|충무로|동대입구|신공학관|원흥관|혜화관|중앙도서관|명진관|법학관|경영관|사회과학관|과학관|학림관|문화관|팔정도|만해광장/;
const CAFETERIA_PATTERN =
  /학식|식단|메뉴|식당|점심|저녁|아침|조식|중식|석식|밥|상록원|솥앤누들|가든쿡|교직원|남산학사/;
const NOTICE_PATTERN =
  /공지|장학|수강|휴학|복학|학사|일정|졸업|등록|행사|모집|교환학생|유학생|입시/;

export function resolveLoadingStages(
  prompt: string,
  isAuthenticated: boolean
): LoadingStageItem[] {
  const normalized = prompt.trim();

  if (!isAuthenticated) {
    if (ROUTE_PATTERN.test(normalized)) {
      return [
        {
          active: '캠퍼스 장소를 확인하고 있어요',
          done: '캠퍼스 장소를 확인했어요',
        },
        {
          active: '이동 경로를 계산하고 있어요',
          done: '이동 경로를 계산했어요',
        },
      ];
    }
    return [
      {
        active: '캠퍼스 정보를 찾고 있어요',
        done: '캠퍼스 정보를 찾았어요',
      },
      {
        active: '안내 내용을 정리하고 있어요',
        done: '안내 내용을 정리했어요',
      },
    ];
  }

  if (TIMETABLE_PATTERN.test(normalized)) {
    return [
      {
        active: '내 시간표를 확인하고 있어요',
        done: '내 시간표를 확인했어요',
      },
      {
        active: '수업과 이동 정보를 살펴보고 있어요',
        done: '수업과 이동 정보를 살펴봤어요',
      },
      {
        active: '답변을 정리하고 있어요',
        done: '답변을 정리했어요',
      },
    ];
  }

  if (CAFETERIA_PATTERN.test(normalized)) {
    return [
      {
        active: '상록원 식단 정보를 확인하고 있어요',
        done: '상록원 식단 정보를 확인했어요',
      },
      {
        active: '오늘 메뉴를 살펴보고 있어요',
        done: '오늘 메뉴를 살펴봤어요',
      },
      {
        active: '답변을 정리하고 있어요',
        done: '답변을 정리했어요',
      },
    ];
  }

  if (ROUTE_PATTERN.test(normalized)) {
    return [
      {
        active: '출발지와 캠퍼스 위치를 확인하고 있어요',
        done: '출발지와 캠퍼스 위치를 확인했어요',
      },
      {
        active: '최적 이동 경로를 찾고 있어요',
        done: '최적 이동 경로를 찾았어요',
      },
      {
        active: '안내 문장을 정리하고 있어요',
        done: '안내 문장을 정리했어요',
      },
    ];
  }

  if (NOTICE_PATTERN.test(normalized)) {
    return [
      {
        active: '동국대 공지사항을 살펴보고 있어요',
        done: '동국대 공지사항을 살펴봤어요',
      },
      {
        active: '관련 내용을 확인하고 있어요',
        done: '관련 내용을 확인했어요',
      },
      {
        active: '핵심 내용을 정리하고 있어요',
        done: '핵심 내용을 정리했어요',
      },
    ];
  }

  return [
    {
      active: '질문을 살펴보고 있어요',
      done: '질문을 살펴봤어요',
    },
    {
      active: '관련 캠퍼스 정보를 확인하고 있어요',
      done: '관련 캠퍼스 정보를 확인했어요',
    },
    {
      active: '답변을 정리하고 있어요',
      done: '답변을 정리했어요',
    },
  ];
}
