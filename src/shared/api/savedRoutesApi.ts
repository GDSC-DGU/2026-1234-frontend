import type {
  SavedRouteListResponse,
  SavedRouteResponse,
  SaveRouteRequest,
  SharedRouteResponse,
} from '../types/api';
import { createAuthorizedJsonClient } from './authFetch';

const DEFAULT_API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export type SavedRouteErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'SAVED_ROUTE_NOT_FOUND'
  | 'SHARED_ROUTE_NOT_FOUND'
  | 'TOO_MANY_SAVED_ROUTES'
  | 'SAME_PLACE'
  | 'PLACE_NOT_FOUND'
  | 'NO_ROUTE'
  | 'INTERNAL_ERROR';

export class SavedRouteApiError extends Error {
  public readonly status: number;
  public readonly code: SavedRouteErrorCode;
  public readonly debugMessage: string;

  constructor(
    status: number,
    code: SavedRouteErrorCode,
    debugMessage: string
  ) {
    super(getSavedRouteErrorMessage(code));
    this.status = status;
    this.code = code;
    this.debugMessage = debugMessage;
  }
}

export function getSavedRouteErrorMessage(code: SavedRouteErrorCode): string {
  switch (code) {
    case 'UNAUTHORIZED':
      return '로그인이 필요하거나 세션이 만료되었어요. 다시 로그인해 주세요.';
    case 'SAVED_ROUTE_NOT_FOUND':
      return '저장한 경로를 찾을 수 없어요. 이미 삭제된 경로일 수 있어요.';
    case 'SHARED_ROUTE_NOT_FOUND':
      return '공유가 끝났거나 존재하지 않는 경로 링크예요.';
    case 'TOO_MANY_SAVED_ROUTES':
      return '경로는 최대 100개까지 저장할 수 있어요. 기존 경로를 정리해 주세요.';
    case 'SAME_PLACE':
      return '출발지와 도착지가 같은 경로는 저장할 수 없어요.';
    case 'PLACE_NOT_FOUND':
      return '경로의 장소 정보를 찾을 수 없어요.';
    case 'NO_ROUTE':
      return '이동할 수 있는 경로가 없어 저장할 수 없어요.';
    case 'VALIDATION_ERROR':
      return '경로 저장 요청이 올바르지 않아요.';
    case 'INTERNAL_ERROR':
    default:
      return '경로 저장·공유 처리 중 문제가 발생했어요. 잠시 후 다시 시도해 주세요.';
  }
}

const requestAuthJson = createAuthorizedJsonClient<
  SavedRouteErrorCode,
  SavedRouteApiError
>({
  createError: (status, code, debugMessage) =>
    new SavedRouteApiError(status, code, debugMessage),
  unauthorizedCode: 'UNAUTHORIZED',
  internalErrorCode: 'INTERNAL_ERROR',
});

// GET /saved-routes
export async function fetchSavedRoutes(): Promise<SavedRouteListResponse> {
  return requestAuthJson<SavedRouteListResponse>('/saved-routes');
}

// POST /saved-routes
export async function saveRoute(
  body: SaveRouteRequest
): Promise<SavedRouteResponse> {
  return requestAuthJson<SavedRouteResponse>('/saved-routes', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// DELETE /saved-routes/{id} (204 No Content)
export async function deleteSavedRoute(routeId: number): Promise<void> {
  return requestAuthJson<void>(`/saved-routes/${routeId}`, {
    method: 'DELETE',
  });
}

// POST /saved-routes/{id}/share
export async function startSharingSavedRoute(
  routeId: number
): Promise<SavedRouteResponse> {
  return requestAuthJson<SavedRouteResponse>(
    `/saved-routes/${routeId}/share`,
    {
      method: 'POST',
    }
  );
}

// DELETE /saved-routes/{id}/share (204 No Content)
export async function stopSharingSavedRoute(routeId: number): Promise<void> {
  return requestAuthJson<void>(`/saved-routes/${routeId}/share`, {
    method: 'DELETE',
  });
}

// GET /shared-routes/{token} (로그인 불필요)
export async function fetchSharedRoute(
  token: string
): Promise<SharedRouteResponse> {
  const url = `${DEFAULT_API_BASE}/shared-routes/${encodeURIComponent(token)}`;
  let response: Response;
  try {
    response = await fetch(url);
  } catch (err) {
    throw new SavedRouteApiError(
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
      error?: { code?: SavedRouteErrorCode; message?: string };
    } | null;
    const code: SavedRouteErrorCode =
      errPayload?.error?.code ?? 'INTERNAL_ERROR';
    const debugMessage =
      errPayload?.error?.message ?? `HTTP ${response.status}`;
    throw new SavedRouteApiError(response.status, code, debugMessage);
  }

  if (
    typeof data !== 'object' ||
    data === null ||
    typeof (data as { title?: unknown }).title !== 'string' ||
    typeof (data as { route?: unknown }).route !== 'object' ||
    (data as { route?: unknown }).route === null
  ) {
    throw new SavedRouteApiError(
      500,
      'INTERNAL_ERROR',
      'Invalid shared route response payload'
    );
  }

  return data as SharedRouteResponse;
}

export const SHARED_ROUTE_QUERY_PARAM = 'sharedRoute';

export function buildSharedRouteUrl(
  token: string,
  origin: string = typeof window !== 'undefined' ? window.location.origin : ''
): string {
  const base = origin.replace(/\/+$/, '');
  return `${base}/?${SHARED_ROUTE_QUERY_PARAM}=${encodeURIComponent(token)}`;
}

export function readSharedRouteTokenFromSearch(search: string): string | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get(SHARED_ROUTE_QUERY_PARAM)?.trim();
    return raw ? raw : null;
  } catch {
    return null;
  }
}
