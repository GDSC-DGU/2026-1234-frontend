/**
 * 외부 링크 렌더링 전 프로토콜을 검증해 `http:` / `https:` URL만 허용한다.
 * (`javascript:`, `data:` 등 비정상 스킴 차단)
 */
export function toSafeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
