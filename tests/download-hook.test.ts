import { JSDOM } from 'jsdom';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { attachmentNameOf, downloadInsteadOf, filenameOf, NAME_BUTTON_SELECTOR, OPENS_ATTACHMENT_SELECTOR } from '@/lib/attachment-labels';
import { installDownloadHook, opensClickedFile, watchClicks, type DownloadHook } from '@/lib/download-hook';
import { matchFileType } from '@/lib/file-types';

type TestWindow = Window & typeof globalThis;

let win: TestWindow;
let onFile: Mock<(filename: string, blob: Blob) => void>;
let nativeClick: Mock<() => void>;
let hook: DownloadHook;

function setup(handles: (win: TestWindow) => (filename: string, mimeType: string) => boolean) {
  win = new JSDOM('<!DOCTYPE html><body></body>', { url: 'https://mail.proton.me/u/0/inbox' }).window as unknown as TestWindow;
  let n = 0;
  win.URL.createObjectURL = () => `blob:https://mail.proton.me/${++n}`;
  win.URL.revokeObjectURL = () => {};
  // Stands in for the browser starting a download, so we can see whether it happened.
  nativeClick = vi.fn();
  win.HTMLAnchorElement.prototype.click = nativeClick;
  onFile = vi.fn();
  hook = installDownloadHook(win, handles(win), onFile);
}

const click = (el: Element) => el.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));

function anchorFor(blob: Blob, filename: string) {
  const a = win.document.createElement('a');
  a.href = win.URL.createObjectURL(blob);
  a.download = filename;
  return a;
}

describe('download hook', () => {
  beforeEach(() => setup(() => (filename, mimeType) => matchFileType(filename, mimeType) !== undefined));

  it('catches a FileSaver-style save of an .eml (detached anchor, dispatched click)', () => {
    const blob = new win.Blob(['Subject: hi\r\n\r\nbody'], { type: 'application/octet-stream' });
    const a = anchorFor(blob, 'Repair booking.eml');
    const downloadListener = vi.fn();
    a.addEventListener('click', downloadListener);

    expect(a.dispatchEvent(new win.MouseEvent('click'))).toBe(false);
    expect(onFile).toHaveBeenCalledWith('Repair booking.eml', blob);
    expect(downloadListener).not.toHaveBeenCalled();
  });

  it('catches anchor.click() and recognises message/rfc822 without an .eml name', () => {
    const blob = new win.Blob(['x'], { type: 'message/rfc822' });
    anchorFor(blob, 'message').click();
    expect(onFile).toHaveBeenCalledOnce();
    expect(nativeClick).not.toHaveBeenCalled();
  });

  it('catches a real click on the text inside an anchor in the page', () => {
    const a = anchorFor(new win.Blob(['x']), 'forwarded.EML');
    const label = win.document.createElement('span');
    a.append(label);
    win.document.body.append(a);

    const event = new win.MouseEvent('click', { bubbles: true, cancelable: true });
    label.dispatchEvent(event);
    expect(onFile).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves other downloads alone', () => {
    const blob = new win.Blob(['%PDF'], { type: 'application/pdf' });
    anchorFor(blob, 'invoice.pdf').click();
    const a = anchorFor(blob, 'invoice.pdf');
    a.dispatchEvent(new win.MouseEvent('click'));
    expect(onFile).not.toHaveBeenCalled();
    expect(nativeClick).toHaveBeenCalledOnce();
  });

  it('ignores blob URLs it did not see created', () => {
    const a = win.document.createElement('a');
    a.href = 'blob:https://mail.proton.me/unknown';
    a.download = 'x.eml';
    a.click();
    expect(onFile).not.toHaveBeenCalled();
    expect(nativeClick).toHaveBeenCalledOnce();
  });

  it('forgets a blob once Proton revokes its URL', () => {
    const a = anchorFor(new win.Blob(['x']), 'a.eml');
    win.URL.revokeObjectURL(a.href);
    a.click();
    expect(onFile).not.toHaveBeenCalled();
  });

  it('saves through the untouched download path, even for a handled type', () => {
    hook.save(new win.Blob(['x']), 'saved.eml');
    expect(nativeClick).toHaveBeenCalledOnce();
    expect(onFile).not.toHaveBeenCalled();
  });
});

describe('watchClicks', () => {
  beforeEach(() => setup(() => () => false));

  it('gives the clicked attachment name until something else is clicked', () => {
    win.document.body.innerHTML = `
      <button data-testid="attachment-item:a.eml--primary-action"><span>a.eml</span></button>
      <button data-testid="attachment-item:a.eml--secondary-action"><svg></svg></button>`;
    const clickedName = watchClicks(win, NAME_BUTTON_SELECTOR, filenameOf);

    click(win.document.querySelector('[data-testid$="--primary-action"] span')!);
    expect(clickedName()).toBe('a.eml');
    // Still there for the second save of a double-click.
    expect(clickedName()).toBe('a.eml');

    click(win.document.querySelector('[data-testid$="--secondary-action"] svg')!);
    expect(clickedName()).toBeUndefined();
  });
});

describe('which saves open the viewer', () => {
  beforeEach(() => {
    setup((win) => opensClickedFile(watchClicks(win, NAME_BUTTON_SELECTOR, filenameOf)));
    win.document.body.innerHTML = `
      <button data-testid="attachment-item:a.eml--primary-action">a.eml</button>
      <button data-testid="attachment-item:a.eml--secondary-action">Download</button>
      <button data-testid="attachment-item:b.pdf--primary-action">b.pdf</button>
      <button data-testid="attachment-item:mail--primary-action">mail</button>`;
  });
  const save = () => anchorFor(new win.Blob(['x']), 'a.eml').click();

  it("opens after a click on the file's name", () => {
    click(win.document.querySelector('[data-testid="attachment-item:a.eml--primary-action"]')!);
    save();
    expect(onFile).toHaveBeenCalledOnce();
    expect(nativeClick).not.toHaveBeenCalled();
  });

  it("downloads after a click on the file's download icon", () => {
    click(win.document.querySelector('[data-testid="attachment-item:a.eml--secondary-action"]')!);
    save();
    expect(onFile).not.toHaveBeenCalled();
    expect(nativeClick).toHaveBeenCalledOnce();
  });

  it('catches a clicked file of generic type, which may turn out to be an email', () => {
    click(win.document.querySelector('[data-testid="attachment-item:mail--primary-action"]')!);
    anchorFor(new win.Blob(['x'], { type: 'application/octet-stream' }), 'mail').click();
    expect(onFile).toHaveBeenCalledOnce();
  });

  it('downloads a clicked file whose type says what it is', () => {
    click(win.document.querySelector('[data-testid="attachment-item:b.pdf--primary-action"]')!);
    anchorFor(new win.Blob(['%PDF'], { type: 'application/pdf' }), 'b.pdf').click();
    expect(onFile).not.toHaveBeenCalled();
    expect(nativeClick).toHaveBeenCalledOnce();
  });

  it("downloads when the name clicked was another file's", () => {
    click(win.document.querySelector('[data-testid="attachment-item:b.pdf--primary-action"]')!);
    save();
    expect(onFile).not.toHaveBeenCalled();
    expect(nativeClick).toHaveBeenCalledOnce();
  });
});

describe('files Proton previews itself', () => {
  let protonPreview: Mock<() => void>;
  let protonDownload: Mock<() => void>;

  beforeEach(() => {
    setup((win) => opensClickedFile(watchClicks(win, OPENS_ATTACHMENT_SELECTOR, attachmentNameOf, downloadInsteadOf)));
    // Proton's handlers are React's, on its root element below the document.
    win.document.body.innerHTML = `
      <div id="root"><div data-testid="attachment-item">
        <button class="message-attachmentTypeIcon"><svg></svg></button>
        <button data-testid="attachment-item:page.html--primary-action"><span>page.html</span></button>
        <button data-testid="attachment-item:page.html--secondary-action">Download</button>
      </div></div>`;
    protonPreview = vi.fn();
    protonDownload = vi.fn(() => anchorFor(new win.Blob(['<p>hi</p>'], { type: 'text/html' }), 'page.html').click());
    win.document.getElementById('root')!.addEventListener('click', (event) => {
      const testid = (event.target as Element).closest('[data-testid]')!.getAttribute('data-testid')!;
      if (testid.endsWith('--primary-action') || (event.target as Element).closest('.message-attachmentTypeIcon')) protonPreview();
      if (testid.endsWith('--secondary-action')) protonDownload();
    });
  });

  it("opens the viewer instead of Proton's preview when the name is clicked", () => {
    click(win.document.querySelector('[data-testid$="--primary-action"] span')!);
    expect(protonPreview).not.toHaveBeenCalled();
    expect(protonDownload).toHaveBeenCalledOnce();
    expect(onFile).toHaveBeenCalledOnce();
    expect(nativeClick).not.toHaveBeenCalled();
  });

  it('does the same for the file-type icon before the name', () => {
    click(win.document.querySelector('.message-attachmentTypeIcon svg')!);
    expect(protonPreview).not.toHaveBeenCalled();
    expect(onFile).toHaveBeenCalledOnce();
  });

  it('still downloads from the download icon', () => {
    click(win.document.querySelector('[data-testid$="--secondary-action"]')!);
    expect(onFile).not.toHaveBeenCalled();
    expect(nativeClick).toHaveBeenCalledOnce();
  });

  it("leaves the click to Proton when there's no download icon to use", () => {
    win.document.querySelector('[data-testid$="--secondary-action"]')!.remove();
    click(win.document.querySelector('[data-testid$="--primary-action"]')!);
    expect(protonPreview).toHaveBeenCalledOnce();
  });

  it('leaves the click to Proton while the download icon is disabled', () => {
    win.document.querySelector('[data-testid$="--secondary-action"]')!.setAttribute('disabled', '');
    click(win.document.querySelector('[data-testid$="--primary-action"]')!);
    expect(protonPreview).toHaveBeenCalledOnce();
    expect(protonDownload).not.toHaveBeenCalled();
  });
});
