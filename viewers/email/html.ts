import { bytesToBase64 } from '@/lib/base64';
import type { EmailAttachment } from './model';

const REMOTE_URL = /^\s*(?:https?:)?\/\//i;
const REMOTE_IN_CSS = /(?:url\(|@import)\s*["']?\s*(?:https?:)?\/\//i;

/** Whether the frame would try to load anything remote, which the CSP blocks until allowed. */
export function hasRemoteContent(html: string): boolean {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const remoteAttribute = (el: Element, name: string) => REMOTE_URL.test(el.getAttribute(name) ?? '');
  return (
    [...doc.querySelectorAll('[src]:not(script), [background], [poster]')].some(
      (el) => remoteAttribute(el, 'src') || remoteAttribute(el, 'background') || remoteAttribute(el, 'poster'),
    ) ||
    [...doc.querySelectorAll('[srcset]')].some((el) => el.getAttribute('srcset')!.split(',').some((c) => REMOTE_URL.test(c))) ||
    [...doc.querySelectorAll('link[rel~="stylesheet" i][href]')].some((el) => remoteAttribute(el, 'href')) ||
    [...doc.querySelectorAll('[style]')].some((el) => REMOTE_IN_CSS.test(el.getAttribute('style')!)) ||
    [...doc.querySelectorAll('style')].some((el) => REMOTE_IN_CSS.test(el.textContent ?? ''))
  );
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
