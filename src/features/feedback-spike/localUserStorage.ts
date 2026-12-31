/**
 * 로그인 사용자별 localStorage 키를 분리해 로그아웃·탈퇴·계정 전환 시
 * 이전 계정의 로컬 상태가 익명/타 계정 화면에 남지 않도록 한다.
 */
export function buildUserScopedStorageKey(
  baseKey: string,
  userId: number | null
): string {
  return userId === null ? baseKey : `${baseKey}:user:${userId}`;
}

export function removeUserScopedStorageKey(
  baseKey: string,
  userId: number
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(buildUserScopedStorageKey(baseKey, userId));
  } catch {
    // ignore storage errors
  }
}
