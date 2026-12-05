// What this extension handles. To support another file type, add an entry here
// and, if no existing viewer fits, a viewer under viewers/.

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
