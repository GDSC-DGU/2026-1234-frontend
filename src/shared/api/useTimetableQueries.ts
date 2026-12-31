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

export function invalidateTimetableAndNextCourse(
  userId?: number | null
): Promise<void[]> {
  if (userId !== undefined) {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.timetable(userId) }),
      queryClient.invalidateQueries({ queryKey: ['nextCourse', userId] }),
      queryClient.invalidateQueries({
        queryKey: ['timetableTransfers', userId],
      }),
    ]);
  }
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['timetable'] }),
    queryClient.invalidateQueries({ queryKey: ['nextCourse'] }),
    queryClient.invalidateQueries({ queryKey: ['timetableTransfers'] }),
  ]);
}

export function useTimetableQuery(userId: number | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.timetable(userId),
    queryFn: () => fetchMyTimetable(),
    enabled: enabled && userId !== null,
  });
}

export function useNextCourseQuery(
  userId: number | null,
  params: {
    fromPlaceId?: number;
    mode: RouteMode;
    avoidStairs: boolean;
  },
  enabled = true
) {
  return useQuery({
    queryKey: queryKeys.nextCourse(userId, params),
    queryFn: () => fetchNextCourse(params),
    enabled: enabled && userId !== null,
    staleTime: 60_000,
  });
}

export function useTimetableTransfersQuery(
  userId: number | null,
  avoidStairs: boolean,
  enabled = true
) {
  return useQuery({
    queryKey: queryKeys.timetableTransfers(userId, avoidStairs),
    queryFn: () => fetchMyTransfers({ avoidStairs }),
    enabled: enabled && userId !== null,
    staleTime: 60_000,
  });
}

export function useCreateCourseMutation(userId: number | null) {
  return useMutation({
    mutationFn: (payload: CourseInput) => createTimetableCourse(payload),
    onSuccess: () => {
      void invalidateTimetableAndNextCourse(userId);
    },
  });
}

export function useUpdateCourseMutation(userId: number | null) {
  return useMutation({
    mutationFn: ({
      courseId,
      payload,
    }: {
      courseId: number;
      payload: CourseInput;
    }) => updateTimetableCourse(courseId, payload),
    onSuccess: () => {
      void invalidateTimetableAndNextCourse(userId);
    },
  });
}

export function useDeleteCourseMutation(userId: number | null) {
  return useMutation({
    mutationFn: (courseId: number) => deleteTimetableCourse(courseId),
    onSuccess: () => {
      void invalidateTimetableAndNextCourse(userId);
    },
  });
}

export function useClearTimetableMutation(userId: number | null) {
  return useMutation({
    mutationFn: async () => {
      const ownerUid = getCurrentFirebaseUser()?.uid ?? null;
      await clearMyTimetable();
      return { ownerUid, userId };
    },
    onSuccess: ({ ownerUid, userId: ownerUserId }) => {
      if (
        ownerUserId === null ||
        !ownerUid ||
        getCurrentFirebaseUser()?.uid !== ownerUid
      ) {
        return;
      }
      queryClient.setQueryData<TimetableResponse>(
        queryKeys.timetable(ownerUserId),
        {
          courses: [],
          updatedAt: null,
        }
      );
      queryClient.removeQueries({ queryKey: ['nextCourse', ownerUserId] });
      queryClient.removeQueries({
        queryKey: ['timetableTransfers', ownerUserId],
      });
    },
  });
}
