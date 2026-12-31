import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (failureCount >= 1) return false;
        if (
          typeof error === 'object' &&
          error !== null &&
          'status' in error &&
          typeof (error as { status: unknown }).status === 'number'
        ) {
          const status = (error as { status: number }).status;
          if (status === 401 || status === 403 || status === 404) {
            return false;
          }
        }
        return true;
      },
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});

export const queryKeys = {
  mapInfo: (useMock: boolean) => ['mapInfo', { useMock }] as const,
  buildings: (useMock: boolean) => ['buildings', { useMock }] as const,
  conversations: (userId: number | null) => ['conversations', userId] as const,
  userSettings: (userId: number | null) => ['userSettings', userId] as const,
  savedRoutes: (userId: number | null) => ['savedRoutes', userId] as const,
  todayCafeteria: () => ['todayCafeteria'] as const,
  timetable: (userId: number | null) => ['timetable', userId] as const,
  timetableTransfers: (userId: number | null, avoidStairs: boolean) =>
    ['timetableTransfers', userId, { avoidStairs }] as const,
  nextCourse: (
    userId: number | null,
    params: {
      fromPlaceId?: number;
      mode: string;
      avoidStairs: boolean;
    }
  ) => ['nextCourse', userId, params] as const,
};

/**
 * 로그아웃·세션 종료 시 모든 사용자 캐시를 일괄 초기화하고,
 * 비로그인 화면에서도 필요한 공개 데이터만 재조회한다.
 */
export function clearSessionQueryCache(): void {
  queryClient.clear();
  void queryClient.refetchQueries({ queryKey: ['mapInfo'] });
  void queryClient.refetchQueries({ queryKey: ['buildings'] });
  void queryClient.refetchQueries({ queryKey: ['todayCafeteria'] });
}
