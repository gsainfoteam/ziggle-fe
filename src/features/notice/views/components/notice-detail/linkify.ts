import { find } from 'linkifyjs';

const HANGUL_REGEX = /[\u3131-\u318E\uAC00-\uD7A3]+/;
const SKIP_SELECTOR = 'a, code, pre, script, style, textarea';

type Part = string | { text: string; href: string };

// URL 바로 뒤의 한글 이후에도 URL이 이어지는 경우(한글이 URL 중간에 낀 경우)
const URL_CONTINUATION_REGEX = /^[/?#\w%=&~-]/;
// 링크 바로 앞의 `scheme://`
const SCHEME_BEFORE_REGEX = /([a-z][a-z0-9+.-]*):\/\/$/i;

function toLinks(text: string) {
  const parts: Part[] = [];
  let last = 0;
  let offset = 0;

  // linkifyjs는 한글을 도메인/경로로 취급하므로 한글 구간에서 먼저 끊어 검사한다
  // split 결과는 [텍스트, 한글, 텍스트, 한글, ...] 순서다
  const segments = text.split(new RegExp(`(${HANGUL_REGEX.source})`));
  segments.forEach((segment, i) => {
    if (i % 2 === 0) {
      for (const link of find(segment, { defaultProtocol: 'https' })) {
        // 이메일, ftp 등 http(s) 외 스킴은 제외
        if (link.type !== 'url' || !/^https?:/i.test(link.href)) continue;
        // `smb://host/path`처럼 스킴이 일반 텍스트로 남은 비 http(s) URI도 제외
        const scheme = SCHEME_BEFORE_REGEX.exec(segment.slice(0, link.start));
        if (scheme && !/^https?$/i.test(scheme[1])) continue;
        // 한글이 URL 중간에 끼어 있으면(`a.com/가나/b`) 일부만 링크되지 않도록 제외
        if (
          link.end === segment.length &&
          URL_CONTINUATION_REGEX.test(segments[i + 2] ?? '')
        ) {
          continue;
        }
        const start = offset + link.start;
        if (start > last) parts.push(text.slice(last, start));
        parts.push({ text: link.value, href: link.href });
        last = offset + link.end;
      }
    }
    offset += segment.length;
  });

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
