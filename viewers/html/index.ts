import { h } from '@/lib/dom';
import { decodeText } from '@/lib/text';
import { renderHtmlFrame } from '../html-frame';
import sharedCss from '../shared.css?inline';
import type { Viewer } from '../types';
import css from './html.css?inline';

type Tab = 'page' | 'source';

export const htmlViewer: Viewer = {
  css: sharedCss + css,
  async render(root, file) {
    const html = decodeHtml(file.bytes);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const redirect = redirectTarget(doc);
    let tab: Tab = 'page';
    let allowRemote = false;

    const tabs: [Tab, string][] = [
      ['page', 'Page'],
      ['source', 'Source'],
    ];
    const draw = () =>
      root.replaceChildren(
        h(
          'div',
          { class: 'page' },
          h(
            'p',
            { class: 'note' },
            "Scripts don't run here. Web pages sent as attachments are often used to fake sign-in pages. Only enter a password or card details on a site it links to if you trust the sender.",
          ),
          redirect &&
            h(
              'div',
              { class: 'notice' },
              h(
                'span',
                {},
                'This page tries to send you to ',
                h('a', { href: redirect, target: '_blank', rel: 'noopener noreferrer' }, redirect),
                '. That was blocked, so you can check the address before opening it.',
              ),
            ),
          h(
            'nav',
            { class: 'tabs' },
            ...tabs.map(([id, label]) =>
              h('button', { type: 'button', class: id === tab ? 'active' : '', onclick: () => ((tab = id), draw()) }, label),
            ),
          ),
          tab === 'page'
            ? renderHtmlFrame(html, [], {
                allowRemote,
                onLoadRemote: () => ((allowRemote = true), draw()),
                notice:
                  "Remote content is blocked. Loading it may tell the sender you opened this file, and your IP address (Proton's image proxy doesn't apply here). Scripts still won't run.",
              })
            : h('pre', { class: 'panel' }, html),
        ),
      );
    draw();
  },
};

/** Decodes as a browser would: by byte-order mark, then the page's declared charset, otherwise a guess (see decodeText). */
export function decodeHtml(bytes: Uint8Array): string {
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 'utf-8'
    : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be'
    : bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
    : undefined;
  if (bom) return new TextDecoder(bom).decode(bytes);
  const charset = declaredCharset(new TextDecoder('windows-1252').decode(bytes.subarray(0, 1024)));
  return charset ? new TextDecoder(charset).decode(bytes) : decodeText(bytes);
}

function declaredCharset(head: string): string | undefined {
  const doc = new DOMParser().parseFromString(head, 'text/html');
  const contentType = [...doc.querySelectorAll('meta[http-equiv][content]')].find(
    (m) => m.getAttribute('http-equiv')!.toLowerCase() === 'content-type',
  );
  const label =
    doc.querySelector('meta[charset]')?.getAttribute('charset') ??
    /charset\s*=\s*["']?([\w-]+)/i.exec(contentType?.getAttribute('content') ?? '')?.[1];
  if (!label) return undefined;
  let encoding: string;
  try {
    encoding = new TextDecoder(label.trim()).encoding;
  } catch {
    return undefined; // Not a charset the browser knows.
  }
  // The declaration was readable as ASCII, so the page can't be UTF-16: browsers use UTF-8.
  if (encoding.startsWith('utf-16')) return 'utf-8';
  return encoding === 'x-user-defined' ? 'windows-1252' : encoding;
}

/** Where a <meta http-equiv="refresh"> would send the page, if it's a web address. */
export function redirectTarget(doc: Document): string | undefined {
  const meta = [...doc.querySelectorAll('meta[http-equiv]')].find((m) => m.getAttribute('http-equiv')!.toLowerCase() === 'refresh');
  const url = /^\s*[\d.]*\s*[;,\s]\s*(?:url\s*=\s*)?["']?([^"']+)/i.exec(meta?.getAttribute('content') ?? '')?.[1]?.trim();
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}
