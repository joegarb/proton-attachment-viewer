// Messages between download-hook.content.ts (in Proton's JavaScript) and proton.content.ts.
// File bytes are sent as base64 text, which Firefox passes between the two reliably.

/** To proton.content.ts: Proton tried to download a file we handle. */
export const OPEN_FILE = 'proton-attachment-viewer:open';
/** To download-hook.content.ts: save these bytes the way Proton would. */
export const SAVE_FILE = 'proton-attachment-viewer:save';

export interface PageFile {
  filename: string;
  mimeType: string;
  base64: string;
}

export interface OpenFileMessage extends PageFile {
  type: typeof OPEN_FILE;
}

export interface SaveFileMessage extends PageFile {
  type: typeof SAVE_FILE;
}
