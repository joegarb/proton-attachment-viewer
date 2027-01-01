import { bytesToBase64 } from '@/lib/base64';
import { h } from '@/lib/dom';
import { i18n } from '#i18n';
import type { EmailAttachment } from './email/model';

const REMOTE_URL = /^\s*(?:https?:)?\/\//i;
// Matched against the browser's own reading of the CSS, which decodes escapes like u\72l(.
const REMOTE_IN_CSS = /(?:url\(|@import)\s*["']?\s*(?:https?:)?\/\//i;

/** Whether the frame would try to load anything remote, which the CSP blocks until allowed. */
export function hasRemoteContent(html: string): boolean {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const remoteAttribute = (el: Element, name: string) => REMOTE_URL.test(el.getAttribute(name) ?? '');
  return (
    // Only what the CSP lets through once allowed: video, audio and frames stay blocked, so they
    // don't count.
    [...doc.querySelectorAll('img[src], input[type="image" i][src], [background], [poster]')].some(
      (el) => remoteAttribute(el, 'src') || remoteAttribute(el, 'background') || remoteAttribute(el, 'poster'),
    ) ||
    // SVG images and the like, by href or the older xlink:href.
    [...doc.querySelectorAll('svg *:not(a)')].some((el) => remoteAttribute(el, 'href') || remoteAttribute(el, 'xlink:href')) ||
    [...doc.querySelectorAll('[srcset]')].some((el) => el.getAttribute('srcset')!.split(',').some((c) => REMOTE_URL.test(c))) ||
    [...doc.querySelectorAll('link[rel~="stylesheet" i][href]')].some((el) => remoteAttribute(el, 'href')) ||
    [...doc.querySelectorAll<HTMLElement>('[style]')].some((el) => REMOTE_IN_CSS.test(el.style?.cssText ?? el.getAttribute('style')!)) ||
    [...doc.querySelectorAll('style')].some((el) => REMOTE_IN_CSS.test(cssText(el)))
  );
}

// The viewers redraw on every tab switch, and a large page is slow to parse.
let lastChecked: { html: string; remote: boolean } | undefined;
function hasRemoteContentOnce(html: string): boolean {
  if (lastChecked?.html !== html) lastChecked = { html, remote: hasRemoteContent(html) };
  return lastChecked.remote;
}

function cssText(style: HTMLStyleElement): string {
  const rules = style.sheet?.cssRules; // jsdom, used in tests, has no sheet
  return rules ? [...rules].map((rule) => rule.cssText).join('\n') : (style.textContent ?? '');
}

function contentSecurityPolicy(allowRemote: boolean): string {
  const remote = allowRemote ? ' https: http:' : '';
  return [
    "default-src 'none'",
    `img-src data:${remote}`,
    `style-src 'unsafe-inline'${remote}`,
    `font-src data:${remote}`,
  ].join('; ');
}

function cidKey(value: string): string {
  return value.replace(/^<|>$/g, '').toLowerCase();
}

// The sender picks the MIME type, so anything but a plain type/subtype could inject markup.
const MIME_TYPE = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i;

function dataUrl(a: EmailAttachment): string {
  const type = MIME_TYPE.test(a.mimeType) ? a.mimeType : 'application/octet-stream';
  return `data:${type};base64,${bytesToBase64(a.content)}`;
}

/**
 * Turns email HTML into a srcdoc for a sandboxed iframe (which already stops scripts):
 * a CSP that blocks remote content unless allowed, links opening in a new tab, and
 * cid: references swapped for data: URLs of the matching inline parts.
 */
export function buildSrcdoc(html: string, attachments: EmailAttachment[], allowRemote: boolean): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');

  // <meta http-equiv="refresh"> could navigate the frame to a remote page, whatever the CSP
  // says, and the CSP doesn't cover every <link> hint (dns-prefetch, preconnect).
  doc.querySelectorAll('script, base, meta[http-equiv], link:not([rel~="stylesheet" i])').forEach((el) => el.remove());
  doc.querySelectorAll('[ping]').forEach((el) => el.removeAttribute('ping'));
  // The page's own referrer settings would override ours below, and tell remote servers the
  // address of Proton's page.
  doc.querySelectorAll('meta[name="referrer" i]').forEach((el) => el.remove());
  doc.querySelectorAll('[referrerpolicy]').forEach((el) => el.removeAttribute('referrerpolicy'));
  // Without noopener, a page opened from the email could navigate Proton's tab.
  doc.querySelectorAll('a[href], area[href]').forEach((el) => {
    el.setAttribute('target', '_blank');
    el.setAttribute('rel', 'noopener noreferrer');
  });

  const csp = doc.createElement('meta');
  csp.httpEquiv = 'Content-Security-Policy';
  csp.content = contentSecurityPolicy(allowRemote);
  // Otherwise remote content and opened links would tell the sender you use Proton.
  const referrer = doc.createElement('meta');
  referrer.name = 'referrer';
  referrer.content = 'no-referrer';
  const base = doc.createElement('base');
  base.target = '_blank';
  doc.head.prepend(csp, referrer, base);

  const byCid = new Map<string, string>();
  for (const a of attachments) {
    if (a.contentId) byCid.set(cidKey(a.contentId), dataUrl(a));
  }
  const replaceCids = (value: string) =>
    value.replace(/cid:([^"'\s)>]+)/gi, (match, id: string) => {
      let key = id;
      try {
        key = decodeURIComponent(id);
      } catch {}
      return byCid.get(cidKey(key)) ?? match;
    });

  // Swapped in the document, not the serialized HTML, so values stay inside their attribute.
  if (byCid.size) {
    for (const el of doc.querySelectorAll('*')) {
      for (const attr of el.attributes) {
        if (/cid:/i.test(attr.value)) attr.value = replaceCids(attr.value);
      }
    }
    doc.querySelectorAll('style').forEach((style) => (style.textContent = replaceCids(style.textContent ?? '')));
  }

  return `<!DOCTYPE html>${doc.documentElement.outerHTML}`;
}

/** The HTML in a sandboxed frame, after a notice with a button to load remote content when it has any. */
export function renderHtmlFrame(
  html: string,
  attachments: EmailAttachment[],
  { title, allowRemote, onLoadRemote, notice }: { title: string; allowRemote: boolean; onLoadRemote: () => void; notice: string },
) {
  const remoteNotice =
    !allowRemote &&
    hasRemoteContentOnce(html) &&
    h('div', { class: 'notice' }, notice, h('button', { type: 'button', onclick: onLoadRemote }, i18n.t('loadRemoteContent')));
  const frame = h('iframe', {
    title,
    class: 'html-frame',
    // No allow-scripts or allow-same-origin: the HTML can't run code or reach the page.
    sandbox: 'allow-popups allow-popups-to-escape-sandbox',
    referrerpolicy: 'no-referrer',
    srcdoc: buildSrcdoc(html, attachments, allowRemote),
  });
  return h('section', {}, remoteNotice, frame);
}
