import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebaseAuth', () => ({
  getFirebaseIdToken: vi.fn(),
}));

import { getFirebaseIdToken } from './firebaseAuth';
import {
  deleteMe,
  PortalApiError,
  sendConversationMessage,
} from './portalApi';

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

describe('portalApi.sendConversationMessage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('location이 주어지면 POST /conversations/{id}/messages 바디에 함께 전송한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const mockResp = {
      userMessage: {
        id: 1,
        role: 'user',
        content: '지금 여기서 신공학관 어떻게 가?',
        cards: [],
        createdAt: '2026-12-27T08:00:00Z',
      },
      assistantMessage: {
        id: 2,
        role: 'assistant',
        content: '경로를 찾았어요.',
        cards: [],
        createdAt: '2026-12-27T08:00:01Z',
      },
      remainingToday: 49,
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(mockResp), { status: 200 })
    );

    const location = {
      lat: 37.5582,
      lng: 127.0001,
      accuracyMeters: 12,
      capturedAt: '2026-12-27T07:59:58.000Z',
    };

    const res = await sendConversationMessage(10, {
      content: '지금 여기서 신공학관 어떻게 가?',
      location,
    });

    expect(res.remainingToday).toBe(49);
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/conversations/10/messages', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer valid-token',
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify({
        content: '지금 여기서 신공학관 어떻게 가?',
        location,
      }),
    });
  });
});
