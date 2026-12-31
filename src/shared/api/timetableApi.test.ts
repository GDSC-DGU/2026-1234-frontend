import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebaseAuth', () => ({
  getFirebaseIdToken: vi.fn(),
}));

import { getFirebaseIdToken } from './firebaseAuth';
import { fetchMyTransfers, TimetableApiError } from './timetableApi';

describe('timetableApi.fetchMyTransfers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('기본 옵션으로 GET /api/v1/timetables/me/transfers를 호출한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const mockResp = {
      transfers: [
        {
          day: 'MON',
          fromCourse: {
            id: 1,
            name: '자료구조',
            day: 'MON',
            startTime: '10:30',
            endTime: '12:00',
            floor: 4,
            location: {
              buildingId: 10,
              buildingName: '신공학관',
              floor: 4,
              placeId: 101,
              placeName: '신공학관 4층',
              precision: 'FLOOR',
            },
          },
          toCourse: {
            id: 2,
            name: '운영체제',
            day: 'MON',
            startTime: '12:15',
            endTime: '13:45',
            floor: 1,
            location: {
              buildingId: 20,
              buildingName: '혜화관',
              floor: 1,
              placeId: 201,
              placeName: '혜화관 1층',
              precision: 'FLOOR',
            },
          },
          breakMinutes: 15,
          walkSeconds: 720,
          status: 'TIGHT',
          routeError: null,
          approximate: false,
          message: '쉬는 시간 15분 중 약 12분 걸려 빠듯해요.',
        },
      ],
      message: '연강 1건 중 빠듯한 이동이 1건 있어요.',
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(mockResp), { status: 200 })
    );

    const res = await fetchMyTransfers();

    expect(res.transfers).toHaveLength(1);
    expect(res.transfers[0].status).toBe('TIGHT');
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/timetables/me/transfers', {
      headers: { Authorization: 'Bearer valid-token' },
    });
  });

  it('avoidStairs 옵션을 쿼리 파라미터로 전달한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ transfers: [], message: '연강이 없어요.' }),
        { status: 200 }
      )
    );

    await fetchMyTransfers({ avoidStairs: true });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/timetables/me/transfers?avoidStairs=true',
      {
        headers: { Authorization: 'Bearer valid-token' },
      }
    );
  });

  it('미인증(401 UNAUTHORIZED) 응답이면 TimetableApiError를 던진다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('expired-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'UNAUTHORIZED', message: 'Invalid token' },
        }),
        { status: 401 }
      )
    );

    await expect(fetchMyTransfers()).rejects.toBeInstanceOf(TimetableApiError);
  });
});
