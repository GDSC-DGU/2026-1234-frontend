import { useMutation, useQuery } from '@tanstack/react-query';
import type { RouteMode } from '../types/api';
import type { CourseInput, TimetableResponse } from '../types/timetable';
import { getCurrentFirebaseUser } from './firebaseAuth';
import {
  clearMyTimetable,
  createTimetableCourse,
  deleteTimetableCourse,
  fetchMyTimetable,
  fetchMyTransfers,
  fetchNextCourse,
  updateTimetableCourse,
} from './timetableApi';
import { queryClient, queryKeys } from './queryClient';

export function invalidateTimetableAndNextCourse(): Promise<void[]> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.timetable() }),
    queryClient.invalidateQueries({ queryKey: ['nextCourse'] }),
    queryClient.invalidateQueries({ queryKey: ['timetableTransfers'] }),
  ]);
}

export function useTimetableQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.timetable(),
    queryFn: () => fetchMyTimetable(),
    enabled,
  });
}

export function useNextCourseQuery(
  params: {
    fromPlaceId?: number;
    mode: RouteMode;
    avoidStairs: boolean;
  },
  enabled: boolean
) {
  return useQuery({
    queryKey: queryKeys.nextCourse(params),
    queryFn: () => fetchNextCourse(params),
    enabled,
    staleTime: 60_000,
  });
}

export function useTimetableTransfersQuery(
  avoidStairs: boolean,
  enabled: boolean
) {
  return useQuery({
    queryKey: queryKeys.timetableTransfers(avoidStairs),
    queryFn: () => fetchMyTransfers({ avoidStairs }),
    enabled,
    staleTime: 60_000,
  });
}

export function useCreateCourseMutation() {
  return useMutation({
    mutationFn: (payload: CourseInput) => createTimetableCourse(payload),
    onSuccess: () => {
      void invalidateTimetableAndNextCourse();
    },
  });
}

export function useUpdateCourseMutation() {
  return useMutation({
    mutationFn: ({
      courseId,
      payload,
    }: {
      courseId: number;
      payload: CourseInput;
    }) => updateTimetableCourse(courseId, payload),
    onSuccess: () => {
      void invalidateTimetableAndNextCourse();
    },
  });
}

export function useDeleteCourseMutation() {
  return useMutation({
    mutationFn: (courseId: number) => deleteTimetableCourse(courseId),
    onSuccess: () => {
      void invalidateTimetableAndNextCourse();
    },
  });
}

export function useClearTimetableMutation() {
  return useMutation({
    mutationFn: async () => {
      const ownerUid = getCurrentFirebaseUser()?.uid ?? null;
      await clearMyTimetable();
      return ownerUid;
    },
    onSuccess: (ownerUid) => {
      if (!ownerUid || getCurrentFirebaseUser()?.uid !== ownerUid) return;
      queryClient.setQueryData<TimetableResponse>(queryKeys.timetable(), {
        courses: [],
        updatedAt: null,
      });
      queryClient.removeQueries({ queryKey: ['nextCourse'] });
      queryClient.removeQueries({ queryKey: ['timetableTransfers'] });
    },
  });
}
