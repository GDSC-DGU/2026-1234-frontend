import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebaseAuth', () => ({
  getFirebaseIdToken: vi.fn(),
}));

import { getFirebaseIdToken } from './firebaseAuth';
import { deleteMe, PortalApiError } from './portalApi';

describe('portalApi.deleteMe', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('DELETE /api/v1/users/me를 호출하고 204 No Content를 정상 처리한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, { status: 204 })
    );

    const res = await deleteMe();

    expect(res).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/users/me', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer valid-token' },
    });
  });

  it('미인증 상태(401 UNAUTHORIZED)면 PortalApiError를 던진다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('expired-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'UNAUTHORIZED', message: 'Invalid token' },
        }),
        { status: 401 }
      )
    );

    await expect(deleteMe()).rejects.toBeInstanceOf(PortalApiError);
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('expired-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'UNAUTHORIZED', message: 'Invalid token' },
        }),
        { status: 401 }
      )
    );

    await expect(deleteMe()).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
  });

  it('서버 오류(500 INTERNAL_ERROR)면 PortalApiError를 던진다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'INTERNAL_ERROR', message: 'db error' },
        }),
        { status: 500 }
      )
    );

    await expect(deleteMe()).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    });
  });
});
