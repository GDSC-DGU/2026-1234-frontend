import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebaseAuth', () => ({
  getFirebaseIdToken: vi.fn(),
}));

import { getFirebaseIdToken } from './firebaseAuth';
import {
  buildSharedRouteUrl,
  deleteSavedRoute,
  fetchSavedRoutes,
  fetchSharedRoute,
  readSharedRouteTokenFromSearch,
  SavedRouteApiError,
  saveRoute,
  startSharingSavedRoute,
  stopSharingSavedRoute,
} from './savedRoutesApi';

const SAMPLE_SAVED_ROUTE = {
  id: 7,
  title: '정문 → 신공학관',
  from: { id: 1, name: '정문' },
  to: { id: 2, name: '신공학관' },
  options: { mode: 'FASTEST' as const, avoidRoad: false, avoidStairs: false },
  totalSeconds: 420,
  shareToken: null,
  createdAt: '2027-01-01T00:00:00Z',
};

describe('savedRoutesApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GET /api/v1/saved-routes로 저장한 경로 목록을 조회한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [SAMPLE_SAVED_ROUTE] }), {
        status: 200,
      })
    );

    const res = await fetchSavedRoutes();

    expect(res.items).toEqual([SAMPLE_SAVED_ROUTE]);
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/saved-routes', {
      headers: { Authorization: 'Bearer valid-token' },
    });
  });

  it('POST /api/v1/saved-routes로 경로를 저장한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SAVED_ROUTE), { status: 201 })
    );

    const res = await saveRoute({
      from: { placeId: 1 },
      to: { placeId: 2 },
      options: { mode: 'FASTEST', avoidRoad: false, avoidStairs: false },
      title: '정문 → 신공학관',
    });

    expect(res.id).toBe(7);
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/saved-routes', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer valid-token',
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify({
        from: { placeId: 1 },
        to: { placeId: 2 },
        options: { mode: 'FASTEST', avoidRoad: false, avoidStairs: false },
        title: '정문 → 신공학관',
      }),
    });
  });

  it('DELETE /api/v1/saved-routes/{id}는 204 No Content를 정상 처리한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, { status: 204 })
    );

    await expect(deleteSavedRoute(7)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/saved-routes/7', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer valid-token' },
    });
  });

  it('공유 시작(POST)과 공유 끄기(DELETE)를 호출한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ...SAMPLE_SAVED_ROUTE, shareToken: 'tok_abc123' }),
        { status: 200 }
      )
    );

    const shared = await startSharingSavedRoute(7);
    expect(shared.shareToken).toBe('tok_abc123');

    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const stopMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, { status: 204 })
    );

    await expect(stopSharingSavedRoute(7)).resolves.toBeUndefined();
    expect(stopMock).toHaveBeenCalledWith('/api/v1/saved-routes/7/share', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer valid-token' },
    });
  });

  it('GET /api/v1/shared-routes/{token}을 비로그인으로 조회한다', async () => {
    const mockShared = {
      title: '정문 → 신공학관',
      from: { id: 1, name: '정문' },
      to: { id: 2, name: '신공학관' },
      options: { mode: 'FASTEST', avoidRoad: false, avoidStairs: false },
      route: {
        summary: {
          from: { id: 1, name: '정문' },
          to: { id: 2, name: '신공학관' },
          totalSeconds: 420,
          totalKcal: 25,
          floorChanges: 0,
          usesRoad: false,
          usesShortcut: false,
          savedSeconds: null,
        },
        segments: [],
        steps: [],
      },
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(mockShared), { status: 200 })
    );

    const res = await fetchSharedRoute('tok_abc123');
    expect(res.title).toBe('정문 → 신공학관');
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/shared-routes/tok_abc123');
  });

  it('없는 공유 토큰(404 SHARED_ROUTE_NOT_FOUND) 및 200 비-JSON 응답을 방어한다', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'SHARED_ROUTE_NOT_FOUND', message: 'not found' },
        }),
        { status: 404 }
      )
    );
    await expect(fetchSharedRoute('bad-token')).rejects.toMatchObject({
      status: 404,
      code: 'SHARED_ROUTE_NOT_FOUND',
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<html>oops</html>', { status: 200 })
    );
    await expect(fetchSharedRoute('broken')).rejects.toBeInstanceOf(
      SavedRouteApiError
    );
  });

  it('공유 URL 생성과 쿼리 파라미터 파싱이 정확히 동작한다', () => {
    const url = buildSharedRouteUrl('abc_123', 'https://gdg-1234.web.app/');
    expect(url).toBe('https://gdg-1234.web.app/?sharedRoute=abc_123');
    expect(readSharedRouteTokenFromSearch('?sharedRoute=abc_123')).toBe(
      'abc_123'
    );
    expect(readSharedRouteTokenFromSearch('?sharedRoute=   ')).toBeNull();
    expect(readSharedRouteTokenFromSearch('')).toBeNull();
  });
});
