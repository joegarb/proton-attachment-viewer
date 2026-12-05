import { FILE_TYPES, type FileType } from '@/config';

export function matchFileType(filename: string, mimeType: string): FileType | undefined {
  const name = filename.toLowerCase();
  const type = mimeType.toLowerCase();
  // The extension decides when it matches: senders often get the MIME type wrong.
  return (
    FILE_TYPES.find((t) => t.extensions.some((ext) => name.endsWith(ext))) ?? FILE_TYPES.find((t) => t.mimeTypes.includes(type))
  );
}
