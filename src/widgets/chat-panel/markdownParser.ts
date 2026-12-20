export type InlineToken =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string; children?: InlineToken[] }
  | { type: 'italic'; text: string; children?: InlineToken[] }
  | { type: 'code'; text: string }
  | { type: 'link'; label: string; href: string; children?: InlineToken[] };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; lines: string[] }
  | { type: 'paragraph'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'code'; lang?: string; content: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'hr' };

export function toSafeHref(raw: string): string | null {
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

const INLINE_PATTERN_SOURCE =
  '`([^`\\n]+)`|\\[([^\\]\\n]+)\\]\\(((?:\\([^)\\s]*\\)|[^()\\s])+)\\)|\\*\\*([^*\\n]+?)\\*\\*|\\*([^*\\n]+?)\\*|(https?:\\/\\/[^\\s<>"\']+)';

const MAX_INLINE_DEPTH = 2;

function trimTrailingUrlPunctuation(rawUrl: string): {
  url: string;
  trailing: string;
} {
  let url = rawUrl;
  let trailing = '';
  while (url.length > 0 && /[.,!?;:)\]]$/.test(url)) {
    const last = url[url.length - 1];
    if (last === ')' && (url.match(/\(/g)?.length ?? 0) >= (url.match(/\)/g)?.length ?? 0)) {
      break;
    }
    trailing = last + trailing;
    url = url.slice(0, -1);
  }
  return { url, trailing };
}

function parseNestedChildren(
  innerText: string,
  depth: number
): InlineToken[] | undefined {
  if (depth >= MAX_INLINE_DEPTH) return undefined;
  const inner = parseInlineMarkdown(innerText, depth + 1);
  if (inner.length === 1 && inner[0].type === 'text') {
    return undefined;
  }
  return inner.length > 0 ? inner : undefined;
}

export function parseInlineMarkdown(text: string, depth = 0): InlineToken[] {
  const tokens: InlineToken[] = [];
  let lastIndex = 0;

  const pattern = new RegExp(INLINE_PATTERN_SOURCE, 'g');
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', text: text.slice(lastIndex, match.index) });
    }

    const [full, codeText, linkLabel, linkHref, boldText, italicText, bareUrl] =
      match;

    if (codeText !== undefined) {
      tokens.push({ type: 'code', text: codeText });
    } else if (linkLabel !== undefined && linkHref !== undefined) {
      const safeHref = toSafeHref(linkHref);
      if (safeHref) {
        const children = parseNestedChildren(linkLabel, depth);
        tokens.push(
          children
            ? { type: 'link', label: linkLabel, href: safeHref, children }
            : { type: 'link', label: linkLabel, href: safeHref }
        );
      } else {
        tokens.push({ type: 'text', text: linkLabel });
      }
    } else if (boldText !== undefined) {
      const children = parseNestedChildren(boldText, depth);
      tokens.push(
        children
          ? { type: 'bold', text: boldText, children }
          : { type: 'bold', text: boldText }
      );
    } else if (italicText !== undefined) {
      const children = parseNestedChildren(italicText, depth);
      tokens.push(
        children
          ? { type: 'italic', text: italicText, children }
          : { type: 'italic', text: italicText }
      );
    } else if (bareUrl !== undefined) {
      const { url, trailing } = trimTrailingUrlPunctuation(bareUrl);
      const safeHref = toSafeHref(url);
      if (safeHref) {
        tokens.push({ type: 'link', label: url, href: safeHref });
      } else {
        tokens.push({ type: 'text', text: url });
      }
      if (trailing) {
        tokens.push({ type: 'text', text: trailing });
      }
    } else {
      tokens.push({ type: 'text', text: full });
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return tokens;
}

const HEADING_RE = /^(#{1,4})\s+(.*)$/;
const HR_RE = /^(?:[-*_]\s*){3,}$/;
const UL_RE = /^\s*[-*•]\s+(.*)$/;
const OL_RE = /^\s*\d+\.\s+(.*)$/;
const BLOCKQUOTE_RE = /^\s*>\s?(.*)$/;
const CODE_FENCE_RE = /^\s*```([^\s`]*)\s*$/;
const TABLE_SEP_RE = /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/;

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableStart(lines: string[], index: number): boolean {
  if (index + 1 >= lines.length) return false;
  const headerLine = lines[index];
  const sepLine = lines[index + 1];
  return headerLine.includes('|') && TABLE_SEP_RE.test(sepLine);
}

function isBlockStart(lines: string[], index: number): boolean {
  const line = lines[index];
  const trimmed = line.trim();
  return (
    CODE_FENCE_RE.test(line) ||
    HEADING_RE.test(trimmed) ||
    HR_RE.test(trimmed) ||
    UL_RE.test(line) ||
    OL_RE.test(line) ||
    BLOCKQUOTE_RE.test(line) ||
    isTableStart(lines, index)
  );
}

export function parseMarkdownBlocks(rawText: string): MarkdownBlock[] {
  const normalized = rawText.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i += 1;
      continue;
    }

    const fenceMatch = CODE_FENCE_RE.exec(line);
    if (fenceMatch) {
      const lang = fenceMatch[1] || undefined;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !CODE_FENCE_RE.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
      continue;
    }

    if (isTableStart(lines, i)) {
      const headers = splitTableRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() !== '' && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    const headingMatch = HEADING_RE.exec(line.trim());
    if (headingMatch) {
      const level = Math.min(4, headingMatch[1].length) as 1 | 2 | 3 | 4;
      blocks.push({ type: 'heading', level, lines: [headingMatch[2].trim()] });
      i += 1;
      continue;
    }

    if (HR_RE.test(line.trim())) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    if (BLOCKQUOTE_RE.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const match = BLOCKQUOTE_RE.exec(lines[i]);
        if (!match) break;
        quoteLines.push(match[1]);
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    if (UL_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const match = UL_RE.exec(lines[i]);
        if (!match) break;
        items.push(match[1].trim());
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    if (OL_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const match = OL_RE.exec(lines[i]);
        if (!match) break;
        items.push(match[1].trim());
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      (paraLines.length === 0 || !isBlockStart(lines, i))
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: paraLines });
    }
  }

  return blocks;
}
