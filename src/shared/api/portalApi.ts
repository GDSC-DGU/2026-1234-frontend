import {
  ConversationDetail,
  ConversationListResponse,
  ConversationSummary,
  CreateConversationRequest,
  GuideTopic,
  GuideUsageResponse,
  PortalErrorCode,
  SendMessageRequest,
  SendMessageResponse,
  TodayCafeteriaResponse,
  UpdateUserSettingsRequest,
  UserResponse,
  UserSettingsResponse,
} from '../types/portal';
import { createAuthorizedJsonClient } from './authFetch';

const DEFAULT_API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export class PortalApiError extends Error {
  public readonly status: number;
  public readonly code: PortalErrorCode;
  public readonly debugMessage: string;

  constructor(status: number, code: PortalErrorCode, debugMessage: string) {
    super(getPortalErrorMessage(code));
    this.status = status;
    this.code = code;
    this.debugMessage = debugMessage;
  }
}

export function getPortalErrorMessage(code: PortalErrorCode): string {
  switch (code) {
    case 'UNAUTHORIZED':
      return '로그인이 필요하거나 세션이 만료되었어요. 다시 로그인해 주세요.';
    case 'FORBIDDEN':
      return '이 기능에 접근할 권한이 없어요.';
    case 'EMAIL_NOT_ALLOWED':
      return '허용되지 않은 이메일 계정이에요. 학교 이메일로 로그인해 주세요.';
    case 'CONVERSATION_NOT_FOUND':
      return '대화를 찾을 수 없어요. 이미 삭제되었거나 접근할 수 없는 대화입니다.';
    case 'DAILY_LIMIT_EXCEEDED':
      return '오늘 보낼 수 있는 메시지(50개)를 모두 사용했어요. 내일 0시 이후에 다시 이용할 수 있어요.';
    case 'AI_UNAVAILABLE':
      return 'AI 응답 서버가 일시적으로 응답하지 않아요. 잠시 후 다시 시도해 주세요.';
    case 'VALIDATION_ERROR':
      return '입력값이 올바르지 않아요. 내용을 확인해 주세요.';
    case 'SOURCE_UNAVAILABLE':
    case 'SOURCE_CHANGED':
      return '학식 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
    case 'INTERNAL_ERROR':
    default:
      return '서버와 통신하는 중 문제가 발생했어요. 잠시 후 다시 시도해 주세요.';
  }
}

const requestAuthJson = createAuthorizedJsonClient<
  PortalErrorCode,
  PortalApiError
>({
  createError: (status, code, debugMessage) =>
    new PortalApiError(status, code, debugMessage),
  unauthorizedCode: 'UNAUTHORIZED',
  internalErrorCode: 'INTERNAL_ERROR',
});

// GET /users/me (최초 호출 시 자동 회원가입)
export async function fetchMe(): Promise<UserResponse> {
  return requestAuthJson<UserResponse>('/users/me');
}

// DELETE /users/me (회원 탈퇴: 대화·시간표·사용량·카드·사용자 정보 일괄 삭제, 204 No Content)
export async function deleteMe(): Promise<void> {
  return requestAuthJson<void>('/users/me', {
    method: 'DELETE',
  });
}

// GET /users/me/settings (내 화면 설정: 캐릭터, 홈 위젯 구성)
export async function fetchMySettings(): Promise<UserSettingsResponse> {
  return requestAuthJson<UserSettingsResponse>('/users/me/settings');
}

// PATCH /users/me/settings (보낸 필드만 변경, null은 기본값 복원)
export async function updateMySettings(
  body: UpdateUserSettingsRequest
): Promise<UserSettingsResponse> {
  return requestAuthJson<UserSettingsResponse>('/users/me/settings', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

// GET /cafeterias/today (로그인 불필요: 오늘의 상록원 학식 메뉴)
export async function fetchTodayCafeteria(): Promise<TodayCafeteriaResponse> {
  const url = `${DEFAULT_API_BASE}/cafeterias/today`;
  let response: Response;
  try {
    response = await fetch(url);
  } catch (err) {
    throw new PortalApiError(
      0,
      'INTERNAL_ERROR',
      err instanceof Error ? err.message : 'Network error'
    );
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // ignore non-json error body
  }

  if (!response.ok) {
    const errPayload = data as {
      error?: { code?: PortalErrorCode; message?: string };
    } | null;
    const code: PortalErrorCode =
      errPayload?.error?.code ?? 'INTERNAL_ERROR';
    const debugMessage =
      errPayload?.error?.message ?? `HTTP ${response.status}`;
    throw new PortalApiError(response.status, code, debugMessage);
  }

  if (
    typeof data !== 'object' ||
    data === null ||
    typeof (data as { date?: unknown }).date !== 'string' ||
    !Array.isArray((data as { cafeterias?: unknown }).cafeterias)
  ) {
    throw new PortalApiError(
      500,
      'INTERNAL_ERROR',
      'Invalid cafeteria response payload'
    );
  }

  return data as TodayCafeteriaResponse;
}

// GET /guides/usage (로그인 불필요: 아코봇 사용법 안내, AI·하루 한도와 무관)
export async function fetchUsageGuide(
  topic: GuideTopic = 'ALL'
): Promise<GuideUsageResponse> {
  const query =
    topic !== 'ALL' ? `?topic=${encodeURIComponent(topic)}` : '';
  const url = `${DEFAULT_API_BASE}/guides/usage${query}`;
  let response: Response;
  try {
    response = await fetch(url);
  } catch (err) {
    throw new PortalApiError(
      0,
      'INTERNAL_ERROR',
      err instanceof Error ? err.message : 'Network error'
    );
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // ignore non-json error body
  }

  if (!response.ok) {
    const errPayload = data as {
      error?: { code?: PortalErrorCode; message?: string };
    } | null;
    const code: PortalErrorCode =
      errPayload?.error?.code ?? 'INTERNAL_ERROR';
    const debugMessage =
      errPayload?.error?.message ?? `HTTP ${response.status}`;
    throw new PortalApiError(response.status, code, debugMessage);
  }

  if (
    typeof data !== 'object' ||
    data === null ||
    typeof (data as { markdown?: unknown }).markdown !== 'string' ||
    !Array.isArray((data as { sections?: unknown }).sections) ||
    !Array.isArray((data as { examples?: unknown }).examples)
  ) {
    throw new PortalApiError(
      500,
      'INTERNAL_ERROR',
      'Invalid usage guide response payload'
    );
  }

  return data as GuideUsageResponse;
}

// GET /conversations
export interface FetchConversationsParams {
  limit?: number;
  offset?: number;
}

export async function fetchConversations(
  params?: FetchConversationsParams
): Promise<ConversationListResponse> {
  const search = new URLSearchParams();
  if (params?.limit !== undefined) {
    search.set('limit', String(params.limit));
  }
  if (params?.offset !== undefined && params.offset > 0) {
    search.set('offset', String(params.offset));
  }
  const query = search.toString();
  return requestAuthJson<ConversationListResponse>(
    query ? `/conversations?${query}` : '/conversations'
  );
}

// POST /conversations
export async function createConversation(
  body?: CreateConversationRequest
): Promise<ConversationSummary> {
  return requestAuthJson<ConversationSummary>('/conversations', {
    method: 'POST',
    body: JSON.stringify(body ?? {}),
  });
}

// GET /conversations/{id}
export interface FetchConversationDetailParams {
  limit?: number;
  beforeId?: number;
}

export async function fetchConversationDetail(
  conversationId: number,
  params?: FetchConversationDetailParams
): Promise<ConversationDetail> {
  const search = new URLSearchParams();
  if (params?.limit !== undefined) {
    search.set('limit', String(params.limit));
  }
  if (params?.beforeId !== undefined) {
    search.set('beforeId', String(params.beforeId));
  }
  const query = search.toString();
  return requestAuthJson<ConversationDetail>(
    query
      ? `/conversations/${conversationId}?${query}`
      : `/conversations/${conversationId}`
  );
}

// DELETE /conversations/{id}
export async function deleteConversation(
  conversationId: number
): Promise<void> {
  return requestAuthJson<void>(`/conversations/${conversationId}`, {
    method: 'DELETE',
  });
}

// POST /conversations/{id}/messages
export async function sendConversationMessage(
  conversationId: number,
  body: SendMessageRequest
): Promise<SendMessageResponse> {
  return requestAuthJson<SendMessageResponse>(
    `/conversations/${conversationId}/messages`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}
