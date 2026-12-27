// Runs in Proton's own JavaScript. Proton decrypts attachments in the page and saves them by
// creating a blob: URL and clicking a detached <a download> (FileSaver style). We remember
// blobs as they get URLs, and when a click would download a file we handle, we hand over
// the blob and stop the download.

import { isGenericType, matchFileType } from './file-types';

const BLOB_TTL_MS = 2 * 60 * 1000;

export interface DownloadHook {
  /** Saves a file through the browser's untouched download path. */
  save(blob: Blob, filename: string): void;
}

export function installDownloadHook(
  win: Window & typeof globalThis,
  handles: (filename: string, mimeType: string) => boolean,
  onFile: (filename: string, blob: Blob) => void,
): DownloadHook {
  const blobs = new Map<string, Blob>();
  const createObjectURL = win.URL.createObjectURL;
  const revokeObjectURL = win.URL.revokeObjectURL;
  const click = win.HTMLAnchorElement.prototype.click;
  const dispatchEvent = win.EventTarget.prototype.dispatchEvent;

  win.URL.createObjectURL = function (obj: Blob | MediaSource) {
    const url = createObjectURL.call(this, obj);
    if (obj instanceof win.Blob) {
      blobs.set(url, obj);
      win.setTimeout(() => blobs.delete(url), BLOB_TTL_MS);
    }
    return url;
  };

  win.URL.revokeObjectURL = function (url: string) {
    blobs.delete(url);
    revokeObjectURL.call(this, url);
  };

  function intercept(a: HTMLAnchorElement): boolean {
    const blob = blobs.get(a.href);
    if (!blob || !a.hasAttribute('download') || !handles(a.download, blob.type)) return false;
    onFile(a.download, blob);
    return true;
  }

  win.HTMLAnchorElement.prototype.click = function () {
    if (!intercept(this)) click.call(this);
  };

  win.EventTarget.prototype.dispatchEvent = function (event: Event) {
    if (event.type === 'click' && this instanceof win.HTMLAnchorElement && intercept(this)) return false;
    return dispatchEvent.call(this, event);
  };

  // Real clicks on anchors that are in the document.
  win.document.addEventListener(
    'click',
    (event) => {
      const a = (event.target as Element | null)?.closest?.('a[download]');
      if (a instanceof win.HTMLAnchorElement && intercept(a)) event.preventDefault();
    },
    true,
  );

  return {
    save(blob, filename) {
      const a = win.document.createElement('a');
      a.href = createObjectURL.call(win.URL, blob);
      a.download = filename;
      click.call(a);
      win.setTimeout(() => revokeObjectURL.call(win.URL, a.href), 40_000);
    },
  };
}

/**
 * The name of the file whose button (matching `selector`) the user just clicked, if they
 * haven't clicked anything else since. Proton decrypts before saving, so the save comes a
 * moment after the click; a double-click saves twice, and both should count.
 *
 * When `downloadInstead` gives an element for the clicked button, Proton never sees that
 * click: the element is clicked instead, and that click doesn't count as the user's.
 */
export function watchClicks(
  win: Window,
  selector: string,
  nameOf: (button: Element) => string,
  downloadInstead: (button: Element) => HTMLElement | null = () => null,
): () => string | undefined {
  let clicked: { name: string; at: number } | undefined;
  let ownClick = false;
  win.document.addEventListener(
    'click',
    (event) => {
      if (ownClick) return;
      const button = (event.target as Element | null)?.closest?.(selector);
      clicked = button ? { name: nameOf(button), at: Date.now() } : undefined;
      const download = button && downloadInstead(button);
      if (!download) return;
      // Proton's handlers sit below the document, so this stops its own preview.
      event.stopPropagation();
      ownClick = true;
      download.click();
      ownClick = false;
    },
    true,
  );
  return () => (clicked && Date.now() - clicked.at < 30_000 ? clicked.name : undefined);
}

/**
 * Catches a save only if the user just clicked that file's name, and it's a type we handle or of
 * generic type, so it may be one (see detectFileType).
 */
export function opensClickedFile(clickedName: () => string | undefined) {
  return (filename: string, mimeType: string) =>
    clickedName() === filename && (matchFileType(filename, mimeType) !== undefined || isGenericType(mimeType));
}
