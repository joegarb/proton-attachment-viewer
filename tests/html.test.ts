import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSrcdoc, hasRemoteContent } from '@/viewers/html-frame';
import { decodeHtml, redirectTarget } from '@/viewers/html';
import { readEml } from '@/viewers/email/read-eml';
import { readMsg } from '@/viewers/email/read-msg';

const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name));

describe('HTML for the iframe', () => {
  it('drops scripts and blocks remote content unless allowed', async () => {
    const email = await readEml(fixture('ses-base64.eml'));
    expect(hasRemoteContent(email.html!)).toBe(true);

    const blocked = buildSrcdoc(email.html!, email.attachments, false);
    expect(blocked).not.toContain('<script');
    expect(blocked).toContain(`content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:"`);
    expect(blocked).toContain('<base target="_blank">');

    expect(buildSrcdoc(email.html!, email.attachments, true)).toContain('img-src data: https: http:');
  });

  it("drops the page's own referrer settings, which would override ours", () => {
    const doc = buildSrcdoc('<meta name="Referrer" content="unsafe-url"><img referrerpolicy="unsafe-url" src="https://cdn.example/x.png">', [], true);
    expect(doc).not.toContain('unsafe-url');
    expect(doc).toContain('<meta name="referrer" content="no-referrer">');
  });

  it('reads inline CSS as the browser does, seeing through escapes', () => {
    expect(hasRemoteContent('<p style="background: u\\72l(//cdn.example/x.png)">x</p>')).toBe(true);
  });

  it('finds remote content wherever the frame would load it', () => {
    expect(hasRemoteContent('<link rel="stylesheet" href="https://cdn.example/x.css">')).toBe(true);
    expect(hasRemoteContent('<style>@import "https://cdn.example/x.css";</style>')).toBe(true);
    expect(hasRemoteContent('<div style="background: url(//cdn.example/x.png)"></div>')).toBe(true);
    expect(hasRemoteContent('<img srcset="data:image/png;base64,AA 1x, https://cdn.example/x.png 2x">')).toBe(true);
    expect(hasRemoteContent('<svg><image href="https://cdn.example/x.png"/></svg>')).toBe(true);
    expect(hasRemoteContent('<svg><image xlink:href="//cdn.example/x.png"/></svg>')).toBe(true);
    expect(hasRemoteContent('<svg><a href="https://example.org"><text>link</text></a></svg>')).toBe(false);
    expect(hasRemoteContent('<img data-src="https://cdn.example/x.png" src="cid:x">')).toBe(false);
    expect(hasRemoteContent('<a href="https://example.org">link</a><script src="https://cdn.example/x.js"></script>')).toBe(false);
    expect(hasRemoteContent('<img src="https://cdn.example/x.png">')).toBe(true);
    expect(hasRemoteContent('<video poster="https://cdn.example/x.png"></video>')).toBe(true);
  });

  it("doesn't count what stays blocked after loading remote content", () => {
    expect(hasRemoteContent('<iframe src="https://www.youtube.com/embed/x"></iframe>')).toBe(false);
    expect(hasRemoteContent('<video src="https://cdn.example/x.mp4"></video><audio src="https://cdn.example/x.mp3"></audio>')).toBe(false);
    expect(hasRemoteContent('<embed src="https://cdn.example/x.swf">')).toBe(false);
  });

  it('removes meta refresh', () => {
    const doc = buildSrcdoc('<meta http-equiv="refresh" content="0;url=https://example.com"><p>x</p>', [], false);
    expect(doc).not.toContain('refresh');
  });

  it('keeps links from reaching back to Proton', () => {
    const doc = buildSrcdoc('<a href="https://example.com" rel="opener" target="_top">x</a>', [], false);
    expect(doc).toContain('<a href="https://example.com" rel="noopener noreferrer" target="_blank">');
    expect(doc).toContain('<meta name="referrer" content="no-referrer">');
  });

  it('removes link hints but keeps stylesheets', () => {
    const doc = buildSrcdoc(
      '<link rel="dns-prefetch" href="//t.example"><link rel="preconnect" href="https://t.example"><link rel="stylesheet" href="https://s.example/a.css">',
      [],
      true,
    );
    expect(doc).not.toContain('t.example');
    expect(doc).toContain('s.example');
  });

  it("can't be given markup through an attachment's MIME type", () => {
    const attachment = {
      filename: 'x.png',
      mimeType: 'image/x"><meta http-equiv=refresh content=0,url=https://evil.example>',
      disposition: 'inline' as const,
      contentId: '<p1>',
      content: new Uint8Array([1]).buffer,
    };
    const doc = buildSrcdoc('<img src=cid:p1><style>a{background:url(cid:p1)}</style>', [attachment], false);
    expect(doc).not.toContain('evil');
    expect(doc).toContain('<img src="data:application/octet-stream;base64,AQ==">');
    expect(doc).toContain('url(data:application/octet-stream;base64,AQ==)');
  });

  it('replaces cid: references with the inline image', async () => {
    const outer = await readEml(fixture('forwarded.eml'));
    const inner = await readEml(outer.attachments[0]!.content);
    const doc = buildSrcdoc(inner.html!, inner.attachments, false);
    expect(doc).toContain('src="data:image/png;base64,iVBORw0KGgo');
    expect(doc).not.toContain('cid:');
  });

  it('replaces cid: references in a .msg body', async () => {
    const email = await readMsg(fixture('forwarded.msg'));
    expect(buildSrcdoc(email.html!, email.attachments, false)).toContain('src="data:image/png;base64,');
  });
});

describe('HTML files', () => {
  const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

  it('finds where a refresh redirects to', () => {
    expect(redirectTarget(parse('<meta http-equiv="Refresh" content="0; URL=https://example.org/a?b=1">'))).toBe(
      'https://example.org/a?b=1',
    );
    expect(redirectTarget(parse(`<meta http-equiv="refresh" content="5;'http://example.org/'">`))).toBe('http://example.org/');
    expect(redirectTarget(parse('<meta http-equiv="refresh" content="0 URL=https://example.org/b">'))).toBe('https://example.org/b');
    expect(redirectTarget(parse('<meta http-equiv="refresh" content="30">'))).toBeUndefined();
    expect(redirectTarget(parse('<meta http-equiv="refresh" content="0; url=javascript:alert(1)">'))).toBeUndefined();
    expect(redirectTarget(parse('<p>no redirect</p>'))).toBeUndefined();
  });

  it("uses the page's declared charset, otherwise guesses", () => {
    const latin1 = (text: string) => new Uint8Array([...text].map((c) => c.charCodeAt(0)));
    expect(decodeHtml(latin1('<meta charset="iso-8859-1"><p>caf\xe9</p>'))).toContain('café');
    expect(decodeHtml(new TextEncoder().encode('<p>café</p>'))).toContain('café');
    expect(decodeHtml(latin1('<meta charset="nonsense"><p>caf\xe9</p>'))).toContain('café');
    expect(decodeHtml(latin1('<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"><p>caf\xe9</p>'))).toContain('café');
  });

  it('follows the rules browsers use for charsets', () => {
    const utf8 = (text: string) => new TextEncoder().encode(text);
    // A byte-order mark wins over the declared charset.
    expect(decodeHtml(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8('<meta charset="iso-8859-1"><p>café</p>')]))).toContain('café');
    // A declared UTF-16 means UTF-8.
    expect(decodeHtml(utf8('<meta charset="utf-16"><p>café</p>'))).toContain('café');
    // charset= elsewhere in a meta tag isn't a declaration.
    expect(decodeHtml(utf8('<meta name="description" content="charset=iso-8859-1"><p>café</p>'))).toContain('café');
  });
});
