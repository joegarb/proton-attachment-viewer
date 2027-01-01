import type { FileType } from '@/config';
import { bytesToBase64 } from '@/lib/base64';
import { h, redraw } from '@/lib/dom';
import { detectFileType } from '@/lib/file-types';
import { decodeText } from '@/lib/text';
import { renderHtmlFrame } from '../html-frame';
import { htmlViewer } from '../html';
import { renderTabs } from '../tabs';
import htmlCss from '../html/html.css?inline';
import sharedCss from '../shared.css?inline';
import type { Viewer, ViewerFile, ViewerHost } from '../types';
import { authResults, explain } from './authentication-results';
import css from './email.css?inline';
import { formatAddress, type EmailAttachment, type EmailMessage } from './model';
import { readInBackground } from './read-in-background';

type Tab = 'message' | 'text' | 'auth' | 'headers' | 'source';

// An attached web page opens in the web page viewer, with links back to the emails it came from.
type Level = { filename: string; email: EmailMessage } | { filename: string; page: ViewerFile };

export const emailViewer: Viewer = {
  css: sharedCss + css + htmlCss,
  async render(root, file, host) {
    const view = new EmailView(root, host);
    await view.open(file.filename, file.bytes, file.type);
  },
};

class EmailView {
  private stack: Level[] = [];
  private tab: Tab = 'message';
  private allowRemote = false;
  private preview: EmailAttachment | null = null;
  private error: string | null = null;

  constructor(
    private root: HTMLElement,
    private host: ViewerHost,
  ) {}

  async open(filename: string, bytes: Uint8Array, type: FileType) {
    if (type.viewer === 'email') {
      const email = await readInBackground(type.id, bytes);
      // Not sent back by the background script, as it would double the size of its reply.
      if (type.id === 'eml') email.source = decodeText(bytes);
      this.stack.push({ filename, email });
    } else {
      this.stack.push({ filename, page: { filename, bytes, type } });
    }
    this.reset();
  }

  private async openAttached(name: string, a: EmailAttachment, type: FileType) {
    try {
      await this.open(name, new Uint8Array(a.content), type);
    } catch (error) {
      this.error = `Couldn't open ${name}. ${(error as Error).message}`;
      this.draw();
    }
  }

  private togglePreview(a: EmailAttachment) {
    this.preview = this.preview === a ? null : a;
    this.draw();
  }

  private showTab(tab: Tab) {
    this.tab = tab;
    this.draw();
  }

  private loadRemoteContent() {
    this.allowRemote = true;
    this.draw();
  }

  private goTo(index: number) {
    this.stack.length = index + 1;
    this.reset();
  }

  private reset() {
    this.error = null;
    this.tab = 'message';
    this.allowRemote = false;
    this.preview = null;
    // Another email or page: nothing to keep focus on.
    this.draw({ keepFocus: false });
  }

  private draw({ keepFocus = true } = {}) {
    const level = this.stack.at(-1)!;
    if ('page' in level) {
      const page = h('div', {});
      redraw(this.root, [h('div', { class: 'nested-page' }, this.renderCrumbs(), page)], { keepFocus });
      void htmlViewer.render(page, level.page, this.host);
      return;
    }
    const { email } = level;
    const view = h(
      'div',
      { class: 'email' },
      this.stack.length > 1 && this.renderCrumbs(),
      this.renderHeaderBlock(email),
      this.error && h('p', { class: 'error', role: 'alert' }, this.error),
      this.renderAttachments(email),
      ...this.renderTabs(email),
    );
    redraw(this.root, [view], { keepFocus });
  }

  private renderCrumbs() {
    return h(
      'nav',
      { class: 'crumbs' },
      ...this.stack.map((level, i) => {
        const label = ('email' in level && level.email.subject) || level.filename;
        return i === this.stack.length - 1
          ? h('span', { class: 'crumb current' }, label)
          : h('button', { type: 'button', class: 'crumb', onclick: () => this.goTo(i) }, label);
      }),
    );
  }

  private renderHeaderBlock(email: EmailMessage) {
    const date = email.date ? new Date(email.date) : null;
    const localDate =
      date && !Number.isNaN(date.getTime()) ? date.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' }) : undefined;
    const row = (label: string, value: string | undefined) =>
      value && h('div', { class: 'row' }, h('dt', {}, label), h('dd', {}, value));

    return h(
      'section',
      {},
      h('h1', {}, email.subject || '(no subject)'),
      h(
        'dl',
        {},
        row('From', email.from && formatAddress(email.from)),
        row('To', email.to?.map(formatAddress).join(', ')),
        row('Cc', email.cc?.map(formatAddress).join(', ')),
        // Only worth showing when replies would go somewhere other than the sender.
        row('Reply-To', replyToDiffers(email) ? email.replyTo!.map(formatAddress).join(', ') : undefined),
        (localDate || email.rawDate) &&
          h(
            'div',
            { class: 'row' },
            h('dt', {}, 'Date'),
            h('dd', {}, localDate ?? email.rawDate, localDate && email.rawDate && h('span', { class: 'muted' }, ` (sent as ${email.rawDate})`)),
          ),
      ),
    );
  }

  private renderAttachments(email: EmailMessage) {
    if (!email.attachments.length) return null;
    const items = email.attachments.map((a, i) => {
      const name = a.filename || `attachment-${i + 1}`;
      const nestedType = detectFileType(name, a.mimeType, new Uint8Array(a.content));
      const open = nestedType
        ? h('button', { type: 'button', 'data-focus': `open-${i}`, onclick: () => this.openAttached(name, a, nestedType) }, 'Open')
        : canPreview(a) &&
          h(
            'button',
            { type: 'button', 'data-focus': `preview-${i}`, onclick: () => this.togglePreview(a) },
            this.preview === a ? 'Hide' : 'Preview',
          );
      return h(
        'li',
        {},
        h('span', { class: 'name' }, name),
        h('span', { class: 'muted' }, `${a.mimeType} · ${formatSize(a.content.byteLength)}${a.disposition === 'inline' ? ' · inline' : ''}`),
        h('span', { class: 'buttons' }, open, h('button', { type: 'button', onclick: () => this.host.save(a.content, name, a.mimeType) }, 'Save')),
      );
    });
    return h('section', { class: 'attachments' }, h('ul', {}, ...items), this.preview && renderPreview(this.preview));
  }

  private renderTabs(email: EmailMessage) {
    const tabs: [Tab, string][] = [
      ['message', 'Message'],
      ['text', 'Plain text'],
      ['auth', 'Authentication'],
      ['headers', 'All headers'],
      ['source', 'Source'],
    ];
    return renderTabs(tabs, this.tab, (tab) => this.showTab(tab), this.renderTab(email));
  }

  private renderTab(email: EmailMessage) {
    switch (this.tab) {
      case 'message':
        return this.renderMessage(email);
      case 'text':
        return email.text ? h('pre', { class: 'panel' }, email.text) : h('p', { class: 'panel muted' }, 'This email has no plain-text part.');
      case 'auth':
        return renderAuth(email);
      case 'headers':
        return email.headers.length
          ? h(
              'table',
              { class: 'panel headers' },
              ...email.headers.map((header) => h('tr', {}, h('th', {}, header.originalKey), h('td', {}, header.value))),
            )
          : h('p', { class: 'panel muted' }, 'This email has no headers.');
      case 'source':
        return email.source ? h('pre', { class: 'panel' }, email.source) : h('p', { class: 'panel muted' }, 'No source available.');
    }
  }

  private renderMessage(email: EmailMessage) {
    if (!email.html) return h('pre', { class: 'panel' }, email.text ?? '');
    return renderHtmlFrame(email.html, email.attachments, {
      title: 'Message',
      allowRemote: this.allowRemote,
      onLoadRemote: () => this.loadRemoteContent(),
      notice:
        "Remote content is blocked. Loading it may tell the sender you opened this email, and your IP address (Proton's image proxy doesn't apply here).",
    });
  }
}

function replyToDiffers({ from, replyTo }: EmailMessage) {
  const sender = from?.address?.toLowerCase();
  return Boolean(replyTo?.some((r) => r.address?.toLowerCase() !== sender));
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const canPreview = (a: EmailAttachment) =>
  a.mimeType.startsWith('image/') || a.mimeType.startsWith('text/') || a.mimeType === 'application/json';

function renderPreview(a: EmailAttachment) {
  if (a.mimeType.startsWith('image/')) {
    // A data: URL, because a blob: URL made by the extension may not load in Proton's page.
    return h('div', { class: 'preview' }, h('img', { src: `data:${a.mimeType};base64,${bytesToBase64(a.content)}`, alt: a.filename ?? '' }));
  }
  return h('div', { class: 'preview' }, h('pre', {}, decodeText(a.content)));
}

function renderAuth(email: EmailMessage) {
  const headers = authResults(email).reverse();
  const note = h(
    'p',
    { class: 'muted' },
    "Each server the email passed through recorded its checks in the email's headers, shown here oldest first. This viewer doesn't check them again. Results recorded before the email reached the recipient's own mail system could have been written by the sender, and servers that relay mail often make later checks fail.",
  );
  if (!headers.length) return h('div', { class: 'panel' }, h('p', {}, 'This email has no authentication results.'), note);
  return h(
    'div',
    { class: 'panel' },
    note,
    ...headers.map((header) =>
      h(
        'div',
        { class: 'auth-card' },
        h(
          'div',
          {},
          h('strong', {}, header.server || 'unknown server'),
          h('span', { class: 'muted' }, ` · ${header.header}${header.arcInstance ? ` (ARC i=${header.arcInstance})` : ''}`),
        ),
        header.results.length
          ? h(
              'ul',
              {},
              ...header.results.map((r) => {
                const meaning = explain(r);
                return h(
                  'li',
                  {},
                  h('span', { class: `badge ${r.result}` }, `${r.method.toUpperCase()} ${r.result}`),
                  h('span', { class: 'muted' }, ` ${r.details}`),
                  meaning && h('div', { class: 'meaning' }, meaning),
                );
              }),
            )
          : h('p', { class: 'muted' }, 'No results recorded.'),
      ),
    ),
  );
}
