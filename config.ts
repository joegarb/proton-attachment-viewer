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
 * Proton labels an attachment it can't preview "Download <name>", on its name button and in
 * its tooltip. For the types we show, we label it "Preview <name>", as Proton does for its own
 * previews.
 */
export const ATTACHMENT_LABELS = {
  tooltipSelector: '[role="tooltip"]',
  preview: 'Preview',
};

export type ViewerId = 'email';

export interface FileType {
  id: string;
  viewer: ViewerId;
  extensions: string[];
  mimeTypes: string[];
}

export const FILE_TYPES: FileType[] = [
  { id: 'eml', viewer: 'email', extensions: ['.eml'], mimeTypes: ['message/rfc822'] },
  { id: 'msg', viewer: 'email', extensions: ['.msg'], mimeTypes: ['application/vnd.ms-outlook'] },
];
