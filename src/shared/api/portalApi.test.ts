import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebaseAuth', () => ({
  getFirebaseIdToken: vi.fn(),
}));

import { getFirebaseIdToken } from './firebaseAuth';
import {
  deleteMe,
  fetchConversationDetail,
  fetchConversations,
  fetchMySettings,
  fetchTodayCafeteria,
  fetchUsageGuide,
  PortalApiError,
  sendConversationMessage,
  updateMySettings,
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

describe('portalApi user settings & cafeteria', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GET /api/v1/users/me/settings로 캐릭터와 홈 위젯 설정을 조회한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          character: 'akonyang',
          homeWidgets: ['search', 'cafeteria'],
        }),
        { status: 200 }
      )
    );

    const res = await fetchMySettings();

    expect(res).toEqual({
      character: 'akonyang',
      homeWidgets: ['search', 'cafeteria'],
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/users/me/settings', {
      headers: { Authorization: 'Bearer valid-token' },
    });
  });

  it('PATCH /api/v1/users/me/settings로 보낸 필드만 수정한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          character: 'gamduck',
          homeWidgets: null,
        }),
        { status: 200 }
      )
    );

    const res = await updateMySettings({ homeWidgets: null });

    expect(res.homeWidgets).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/users/me/settings', {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer valid-token',
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify({ homeWidgets: null }),
    });
  });

  it('GET /api/v1/cafeterias/today를 인증 없이 조회한다', async () => {
    const mockToday = {
      date: '2026-12-31',
      cafeterias: [
        {
          name: '상록원 3층',
          closed: false,
          meals: [{ meal: '중식', corner: '집밥', menu: '제육볶음' }],
        },
      ],
      stale: false,
      note: null,
      url: 'https://dgucoop.dongguk.edu/store/store.php?w=4&l=2&j=0',
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(mockToday), { status: 200 })
    );

    const res = await fetchTodayCafeteria();

    expect(res).toEqual(mockToday);
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/cafeterias/today');
  });

  it('학식 조회가 503 SOURCE_UNAVAILABLE이면 PortalApiError를 던진다', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'SOURCE_UNAVAILABLE', message: 'upstream down' },
        }),
        { status: 503 }
      )
    );

    await expect(fetchTodayCafeteria()).rejects.toMatchObject({
      status: 503,
      code: 'SOURCE_UNAVAILABLE',
    });
  });

  it('학식 조회가 200 OK 비-JSON 응답이면 500 INTERNAL_ERROR를 던진다', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<html>not json</html>', { status: 200 })
    );

    await expect(fetchTodayCafeteria()).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    });
  });

  it('학식 조회가 200 OK이지만 cafeterias 배열이 없으면 500 INTERNAL_ERROR를 던진다', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ date: '2026-12-31' }), { status: 200 })
    );

    await expect(fetchTodayCafeteria()).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    });
  });
});

describe('portalApi.fetchUsageGuide', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('기본 호출 시 인증 없이 GET /api/v1/guides/usage를 호출한다', async () => {
    const mockGuide = {
      topic: 'ALL',
      title: '아코봇 사용법',
      sections: [{ title: '채팅', items: ['학식과 공지를 물어보세요.'] }],
      examples: ['오늘 학식 알려줘'],
      markdown: '## 아코봇 사용법\n\n학식과 공지를 물어보세요.',
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(mockGuide), { status: 200 })
    );

    const res = await fetchUsageGuide();

    expect(res).toEqual(mockGuide);
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/guides/usage');
  });

  it('특정 topic을 전달하면 쿼리스트링으로 함께 요청한다', async () => {
    const mockGuide = {
      topic: 'NAVIGATION',
      title: '캠퍼스 길안내',
      sections: [],
      examples: [],
      markdown: '## 캠퍼스 길안내',
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(mockGuide), { status: 200 })
    );

    const res = await fetchUsageGuide('NAVIGATION');

    expect(res.topic).toBe('NAVIGATION');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/guides/usage?topic=NAVIGATION'
    );
  });

  it('응답 형식이 잘못되면 500 INTERNAL_ERROR를 던진다', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ title: 'missing markdown' }), {
        status: 200,
      })
    );

    await expect(fetchUsageGuide()).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    });
  });

  it('서버 오류 시 PortalApiError를 던진다', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'INTERNAL_ERROR', message: 'server error' },
        }),
        { status: 500 }
      )
    );

    await expect(fetchUsageGuide()).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    });
  });
});

describe('portalApi pagination params', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetchConversations에 limit과 offset을 전달하면 쿼리스트링으로 요청한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [] }), { status: 200 })
    );

    await fetchConversations({ limit: 21, offset: 20 });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/conversations?limit=21&offset=20',
      {
        headers: { Authorization: 'Bearer valid-token' },
      }
    );
  });

  it('fetchConversations에서 offset이 0이면 limit만 쿼리스트링에 포함한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [] }), { status: 200 })
    );

    await fetchConversations({ limit: 21, offset: 0 });

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/conversations?limit=21', {
      headers: { Authorization: 'Bearer valid-token' },
    });
  });

  it('fetchConversationDetail에 limit과 beforeId를 전달하면 쿼리스트링으로 요청한다', async () => {
    vi.mocked(getFirebaseIdToken).mockResolvedValueOnce('valid-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 7,
          title: '대화',
          createdAt: '2027-01-02T00:00:00Z',
          updatedAt: '2027-01-02T00:00:00Z',
          messages: [],
        }),
        { status: 200 }
      )
    );

    await fetchConversationDetail(7, { limit: 31, beforeId: 42 });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/conversations/7?limit=31&beforeId=42',
      {
        headers: { Authorization: 'Bearer valid-token' },
      }
    );
  });
});
