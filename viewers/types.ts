import type { FileType } from '@/config';

export interface ViewerFile {
  filename: string;
  bytes: Uint8Array;
  type: FileType;
}

export interface ViewerHost {
  /** Saves a file to the user's downloads. */
  save(bytes: Uint8Array | ArrayBuffer, filename: string, mimeType: string): void;
}

export interface Viewer {
  /** Styles for the viewer, scoped under the `.pav` root class. */
  css: string;
  render(root: HTMLElement, file: ViewerFile, host: ViewerHost): Promise<void>;
}
