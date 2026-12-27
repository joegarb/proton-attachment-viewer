import { SITE_MATCHES } from '@/config';
import { relabelAttachments } from '@/lib/attachment-labels';
import { base64ToBytes, bytesToBase64 } from '@/lib/base64';
import { detectFileType, matchFileType } from '@/lib/file-types';
import { OPEN_FILE, SAVE_FILE, type PageFile, type SaveFileMessage } from '@/lib/messages';
import { ICONS, renderOverlay } from '@/overlay/overlay';
import type { ViewerHost } from '@/viewers/types';

// Runs separately from Proton's JavaScript, like most extension scripts. Shows the files that
// download-hook.content.ts sends it.
export default defineContentScript({
  matches: SITE_MATCHES,
  runAt: 'document_start',
  main() {
    document.addEventListener('DOMContentLoaded', () =>
      relabelAttachments(document, (filename) => matchFileType(filename, '') !== undefined),
    );

    window.addEventListener('message', (event) => {
      if (event.source !== window || event.data?.type !== OPEN_FILE) return;
      const { filename, mimeType, base64 } = event.data;
      if (typeof filename !== 'string' || typeof mimeType !== 'string' || typeof base64 !== 'string') return;
      openOverlay({ filename, mimeType, base64 });
    });
  },
});

// download-hook.content.ts does the saving, so the download happens the same way as Proton's own.
const host: ViewerHost = {
  save(bytes, filename, mimeType) {
    const message: SaveFileMessage = { type: SAVE_FILE, filename, mimeType, base64: bytesToBase64(bytes) };
    window.postMessage(message, window.location.origin);
  },
};

let overlayOpen = false;

function openOverlay(file: PageFile) {
  // A double-click on an attachment's name makes Proton save it twice.
  if (overlayOpen) return;
  const bytes = base64ToBytes(file.base64);
  const type = detectFileType(file.filename, file.mimeType, bytes);
  if (!type) return;
  overlayOpen = true;

  const container = document.createElement('div');
  const shadow = container.attachShadow({ mode: 'closed' });

  const close = () => {
    overlayOpen = false;
    container.remove();
    document.removeEventListener('keydown', onEscape, true);
  };
  const onEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
  };
  document.addEventListener('keydown', onEscape, true);
  // Keep Proton's keyboard shortcuts from acting on the mailbox while the overlay is open.
  container.addEventListener('keydown', (event) => event.stopPropagation());

  renderOverlay(shadow, { filename: file.filename, bytes, type }, host, [
    { label: 'Download', icon: ICONS.download, onClick: () => host.save(bytes, file.filename, file.mimeType) },
    { label: 'Close', icon: ICONS.close, onClick: close },
  ]);
  document.body.append(container);
  (shadow.querySelector('.icon-button:last-of-type') as HTMLElement | null)?.focus();
}
