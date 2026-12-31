import type { CafeteriaEntry } from '../../shared/types/portal';

const TIME_RANGE_RE = /\d{1,2}:\d{2}\s*[~\-–]\s*\d{1,2}:\d{2}/;
const NON_MENU_KEYWORD_RE =
  /(운영\s*시간|배식\s*시간|휴게\s*시간|브레이크\s*타임|break\s*time|라스트\s*오더|last\s*order|원산지)/i;
const DECORATIVE_LINE_RE = /^[*=\-~_·•─━\s]+$/;
const WRAPPED_HEADER_RE = /^[-*=<[【]+\s*[^-*=<>[\]【】]+?\s*[-*=>\]】]+$/;
const PAREN_ORIGIN_LINE_RE = /^\([^)]+\)$/;

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function isNonMenuLine(line: string): boolean {
  if (!line) return true;
  if (DECORATIVE_LINE_RE.test(line)) return true;
  if (TIME_RANGE_RE.test(line)) return true;
  if (NON_MENU_KEYWORD_RE.test(line)) return true;
  if (WRAPPED_HEADER_RE.test(line)) return true;
  if (PAREN_ORIGIN_LINE_RE.test(line)) return true;
  return false;
}

export function extractPrimaryMenuLine(rawMenu: string): string | null {
  const lines = rawMenu
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return null;

  const menuLine = lines.find((line) => !isNonMenuLine(line));
  return menuLine ?? lines[0];
}

export function summarizeCafeteriaMenu(entry: CafeteriaEntry): {
  summary: string;
  mealLabel: string;
} {
  if (entry.closed || entry.meals.length === 0) {
    return { summary: '오늘은 운영하지 않아요.', mealLabel: '휴무' };
  }
  const primary = entry.meals[0];
  const firstMenu = extractPrimaryMenuLine(primary.menu);
  const corner = primary.corner?.trim() ?? '';
  const prefix = corner && corner !== '메뉴' ? `${corner} · ` : '';
  return {
    summary: firstMenu ? `${prefix}${firstMenu}` : '메뉴 준비 중',
    mealLabel: primary.meal,
  };
}
