// The file types this extension handles.

export interface FileType {
  id: string;
  extensions: string[];
  mimeTypes: string[];
}

export const FILE_TYPES: FileType[] = [
  { id: 'eml', extensions: ['.eml'], mimeTypes: ['message/rfc822'] },
  { id: 'msg', extensions: ['.msg'], mimeTypes: ['application/vnd.ms-outlook'] },
];
