import { NAME_BUTTON_TESTID, SITE_MATCHES } from '@/config';
import { base64ToBytes } from '@/lib/base64';
import { filenameOf, NAME_BUTTON_SELECTOR } from '@/lib/attachment-labels';
import { installDownloadHook, opensClickedFile, watchClicks } from '@/lib/download-hook';
import { matchFileType } from '@/lib/file-types';
import { OPEN_FILE, SAVE_FILE, type OpenFileMessage } from '@/lib/messages';

// Runs in Proton's own JavaScript (world: 'MAIN') so it can catch Proton's downloads. Scripts
// there can't use extension APIs, so it sends files to proton.content.ts with postMessage.
export default defineContentScript({
  matches: SITE_MATCHES,
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    const opens = opensClickedFile(watchClicks(window, NAME_BUTTON_SELECTOR, filenameOf));
    const hook = installDownloadHook(
      window,
      (filename, mimeType) => {
        if (opens(filename, mimeType)) return true;
        if (
          matchFileType(filename, mimeType) &&
          document.querySelector(`[data-testid^="${NAME_BUTTON_TESTID.prefix}"]`) &&
          !document.querySelector(NAME_BUTTON_SELECTOR)
        ) {
          console.warn(
            `[Extended Attachment Viewer] Couldn't find Proton's attachment name buttons, so "${filename}" was downloaded ` +
              'instead of opened. Proton may have changed its page: update NAME_BUTTON_TESTID in config.ts.',
          );
        }
        return false;
      },
      (filename, blob) => {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result as string;
          const message: OpenFileMessage = {
            type: OPEN_FILE,
            filename,
            mimeType: blob.type,
            base64: dataUrl.slice(dataUrl.indexOf(',') + 1),
          };
          window.postMessage(message, window.location.origin);
        };
        reader.readAsDataURL(blob);
      },
    );

    window.addEventListener('message', (event) => {
      if (event.source !== window || event.data?.type !== SAVE_FILE) return;
      const { filename, mimeType, base64 } = event.data;
      if (typeof filename !== 'string' || typeof mimeType !== 'string' || typeof base64 !== 'string') return;
      hook.save(new Blob([base64ToBytes(base64) as BlobPart], { type: mimeType }), filename);
    });
  },
});
