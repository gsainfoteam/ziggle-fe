import { find } from 'linkifyjs';

// 한글/공백/태그 경계 문자에서 URL 후보를 끊는다 (한글 바로 뒤에 붙은 URL도 처리)
const CANDIDATE_REGEX = /(?:https?:\/\/|www\.)[^\s<>"'ㄱ-ㆎ가-힣]+/gi;
const SKIP_SELECTOR = 'a, code, pre, script, style';

function toLinks(text: string) {
  const parts: (string | { text: string; href: string })[] = [];
  let last = 0;

  for (const match of text.matchAll(CANDIDATE_REGEX)) {
    // linkifyjs가 끝의 `)` `.` `,` 등 구두점을 제외한 실제 URL 범위를 정한다
    const link = find(match[0], { defaultProtocol: 'https' }).find(
      (l) => l.type === 'url' && l.start === 0,
    );
    if (!link) continue;

    const start = match.index;
    const end = start + link.end;
    if (start > last) parts.push(text.slice(last, start));
    parts.push({ text: text.slice(start, end), href: link.href });
    last = end;
  }

  if (last === 0) return null;
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/**
 * sanitize된 DOM 조각에서 `<a>`/코드블록 밖의 텍스트 노드 URL만 링크로 바꾼다.
 */
export function linkifyFragment(root: ParentNode) {
  const doc = (root as Node).ownerDocument ?? document;
  const walker = doc.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
  const targets: Text[] = [];

  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (el?.closest(SKIP_SELECTOR)) continue;
    targets.push(n as Text);
  }

  for (const node of targets) {
    const parts = toLinks(node.data);
    if (!parts) continue;

    const frag = doc.createDocumentFragment();
    for (const part of parts) {
      if (typeof part === 'string') {
        frag.append(part);
        continue;
      }
      const a = doc.createElement('a');
      a.href = part.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = part.text;
      frag.append(a);
    }
    node.replaceWith(frag);
  }
}
