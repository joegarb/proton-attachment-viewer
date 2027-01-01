import { NAME_BUTTON_TESTID, SITE_MATCHES } from '@/config';
import { attachmentLabel, relabelAttachments } from '@/lib/attachment-labels';
import { base64ToBytes, bytesToBase64 } from '@/lib/base64';
import { detectFileType } from '@/lib/file-types';
import { i18n } from '#i18n';
import { OPEN_FILE, SAVE_FILE, type PageFile, type SaveFileMessage } from '@/lib/messages';
import { ICONS, renderOverlay } from '@/overlay/overlay';
import type { ViewerHost } from '@/viewers/types';

// Runs separately from Proton's JavaScript, like most extension scripts. Shows the files that
// download-hook.content.ts sends it.
export default defineContentScript({
  matches: SITE_MATCHES,
  runAt: 'document_start',
  main() {
    // Proton's labels are in Proton's language, so only change them when our text is in that language too.
    const sameLanguage = () => document.documentElement.lang.split('-')[0]!.toLowerCase() === i18n.t('locale');
    document.addEventListener('DOMContentLoaded', () =>
      relabelAttachments(document, (filename) => (sameLanguage() ? attachmentLabel(filename) : undefined)),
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
  // The attachment's name, to focus again on closing. It has usually lost focus by now (and a
  // click doesn't focus it at all in Firefox or Safari on a Mac), so look it up, preferring the
  // focused one if files share a name.
  const testid = `${NAME_BUTTON_TESTID.prefix}${file.filename}${NAME_BUTTON_TESTID.suffix}`;
  const focused = document.activeElement as HTMLElement | null;
  const opener = focused?.dataset.testid === testid ? focused : document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(testid)}"]`);

  const onEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      dialog.close();
    }
  };
  document.addEventListener('keydown', onEscape, true);
  // Keep Proton's keyboard shortcuts from acting on the mailbox while the overlay is open.
  container.addEventListener('keydown', (event) => event.stopPropagation());

  const dialog = renderOverlay(shadow, { filename: file.filename, bytes, type }, host, [
    { label: i18n.t('download'), icon: ICONS.download, onClick: () => host.save(bytes, file.filename, file.mimeType) },
    { label: i18n.t('close'), icon: ICONS.close, onClick: () => dialog.close() },
  ]);
  document.body.append(container);
  dialog.addEventListener('close', () => {
    overlayOpen = false;
    container.remove();
    document.removeEventListener('keydown', onEscape, true);
    opener?.focus();
  });
  dialog.showModal();
  (shadow.querySelector('.icon-button:last-of-type') as HTMLElement | null)?.focus();
}
