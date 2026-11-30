/** @vitest-environment jsdom */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { NoticeDetailContent } from './content';

const renderNoticeHtml = (content: string) =>
  renderToStaticMarkup(<NoticeDetailContent content={content} />);

const links = (html: string) =>
  [
    ...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a'),
  ].map((a) => [a.textContent, a.getAttribute('href')]);

describe('renderNoticeHtml linkify', () => {
  it('http/https/www URL을 링크로 만들고 target/rel을 붙인다', () => {
    const html = renderNoticeHtml('<p>https://a.com www.b.com</p>');
    expect(links(html)).toEqual([
      ['https://a.com', 'https://a.com'],
      ['www.b.com', 'https://www.b.com'],
    ]);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('끝의 ) . , 는 제외한다', () => {
    expect(
      links(
        renderNoticeHtml('<p>(https://a.com/x).</p><p>https://b.com,</p>'),
      ).map((l) => l[0]),
    ).toEqual(['https://a.com/x', 'https://b.com']);
  });

  it('한글 바로 뒤/앞의 URL을 처리한다', () => {
    expect(
      links(renderNoticeHtml('<p>링크https://a.com/x한글</p>')).map(
        (l) => l[0],
      ),
    ).toEqual(['https://a.com/x']);
  });

  it('기존 a와 코드블록은 건드리지 않는다', () => {
    const html = renderNoticeHtml(
      '<a href="https://x.com">https://y.com</a><pre>https://z.com</pre><code>www.z.com</code>',
    );
    expect(links(html)).toEqual([['https://y.com', 'https://x.com']]);
  });

  it('스킴 없는 도메인은 TLD가 유효할 때만 링크로 만든다', () => {
    expect(
      links(renderNoticeHtml('<p>naver.com/a file.txt v1.2 3.14</p>')).map(
        (l) => l[0],
      ),
    ).toEqual(['naver.com/a']);
  });

  it('http(s) 외 스킴과 이메일은 링크로 만들지 않는다', () => {
    expect(links(renderNoticeHtml('<p>ftp://x.com a@b.com</p>'))).toEqual([]);
  });

  it('한글이 URL 중간에 있으면 링크로 만들지 않는다', () => {
    expect(links(renderNoticeHtml('<p>https://a.com/x한글/123</p>'))).toEqual(
      [],
    );
    expect(
      links(renderNoticeHtml('<p>https://a.com에서 확인</p>')).map((l) => l[0]),
    ).toEqual(['https://a.com']);
  });

  it('smb:// 같은 비 http(s) URI는 링크로 만들지 않는다', () => {
    expect(
      links(renderNoticeHtml('<p>smb://files.example.com/share</p>')),
    ).toEqual([]);
    expect(
      links(renderNoticeHtml('<p>files.example.com/share</p>')).map(
        (l) => l[0],
      ),
    ).toEqual(['files.example.com/share']);
  });

  it('textarea 안의 URL은 링크로 만들지 않는다', () => {
    expect(
      links(renderNoticeHtml('<textarea>https://a.com</textarea>')),
    ).toEqual([]);
  });
});
