import { FILE_TYPES, type FileType } from '@/config';
import { sniffFileType } from './sniff';

export function matchFileType(filename: string, mimeType: string): FileType | undefined {
  const name = filename.toLowerCase();
  const type = mimeType.toLowerCase();
  // The extension decides when it matches: senders often get the MIME type wrong.
  return (
    FILE_TYPES.find((t) => t.extensions.some((ext) => name.endsWith(ext))) ?? FILE_TYPES.find((t) => t.mimeTypes.includes(type))
  );
}

/** The types senders give files when they don't know what they are. */
export const isGenericType = (mimeType: string) => mimeType === '' || mimeType.toLowerCase() === 'application/octet-stream';

/** matchFileType, then for a file of generic type, what its content shows it to be. */
export function detectFileType(filename: string, mimeType: string, bytes: Uint8Array): FileType | undefined {
  return matchFileType(filename, mimeType) ?? (isGenericType(mimeType) ? sniffFileType(bytes) : undefined);
}
