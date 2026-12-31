import { describe, expect, it } from 'vitest';
import { toSafeExternalUrl } from './safeUrl';

describe('toSafeExternalUrl', () => {
  it('http/https URL은 정규화된 문자열로 반환한다', () => {
    expect(toSafeExternalUrl('https://www.dongguk.edu/notice')).toBe(
      'https://www.dongguk.edu/notice'
    );
    expect(toSafeExternalUrl('  http://dgucoop.dongguk.edu  ')).toBe(
      'http://dgucoop.dongguk.edu/'
    );
  });

  it('javascript:, data:, 빈 값, 잘못된 URL은 null을 반환한다', () => {
    expect(toSafeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(toSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(toSafeExternalUrl('   ')).toBeNull();
    expect(toSafeExternalUrl(null)).toBeNull();
    expect(toSafeExternalUrl(undefined)).toBeNull();
    expect(toSafeExternalUrl('not-a-valid-url')).toBeNull();
  });
});
