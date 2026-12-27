// What this extension handles and where. To support another file type, add an entry here
// and, if no existing viewer fits, a viewer under viewers/.

export const SITE_MATCHES = ['https://mail.proton.me/*'];

/**
 * The button on an attachment's name, identified by its data-testid: prefix, file name, suffix.
 * A save that follows a click on it opens the viewer. Every other save, such as from the
 * download icon or Proton's Export, downloads as normal.
 */
export const NAME_BUTTON_TESTID = { prefix: 'attachment-item:', suffix: '--primary-action' };

/**
 * The rest of an attachment in Proton's list: the element holding it (data-testid), its
 * download icon (data-testid suffix) and the file-type icon before the name, which does the
 * same as the name but has no data-testid.
 */
export const ATTACHMENT_ITEM = { testid: 'attachment-item', downloadSuffix: '--secondary-action', typeIconClass: 'message-attachmentTypeIcon' };

/**
 * Proton labels an attachment it can't preview "Download <name>", on its name button and in
 * its tooltip. For the types we show, we label it "Preview <name>", as Proton does for its own
 * previews. A name with no extension may be an email or not: the click previews or downloads it.
 */
export const ATTACHMENT_LABELS = {
  tooltipSelector: '[role="tooltip"]',
  preview: 'Preview',
  downloadOrPreview: 'Download or preview',
};

export type ViewerId = 'email' | 'html';

export interface FileType {
  id: string;
  viewer: ViewerId;
  extensions: string[];
  mimeTypes: string[];
  /**
   * Proton previews these itself, so clicking the name doesn't download them. Instead, the
   * click goes to the download icon, and that download opens our viewer.
   */
  protonPreviews?: boolean;
}

export const FILE_TYPES: FileType[] = [
  { id: 'eml', viewer: 'email', extensions: ['.eml'], mimeTypes: ['message/rfc822'] },
  { id: 'msg', viewer: 'email', extensions: ['.msg'], mimeTypes: ['application/vnd.ms-outlook'] },
  { id: 'html', viewer: 'html', extensions: ['.html', '.htm'], mimeTypes: ['text/html'], protonPreviews: true },
];
