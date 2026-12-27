import { FILE_TYPES, type FileType } from '@/config';

const typeById = (id: string) => FILE_TYPES.find((t) => t.id === id);

/** Which of our types a file's content shows it to be, for files whose name and type don't say. */
export function sniffFileType(bytes: Uint8Array): FileType | undefined {
  if (OLE_SIGNATURE.every((byte, i) => bytes[i] === byte)) return isOutlookMessage(bytes) ? typeById('msg') : undefined;
  return looksLikeEmail(bytes) ? typeById('eml') : undefined;
}

// .msg files use the same container as old Word and Excel files.
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
// Every Outlook message has this stream. Its name, in UTF-16, starts one of the container's
// 128-byte directory entries.
const MSG_STREAM = [...'__properties_version1.0'].flatMap((c) => [c.charCodeAt(0), 0]);

function isOutlookMessage(bytes: Uint8Array) {
  for (let at = 0; at + MSG_STREAM.length <= bytes.length; at += 128) {
    if (MSG_STREAM.every((byte, i) => bytes[at + i] === byte)) return true;
  }
  return false;
}

/** An email starts with header lines up to a blank line, among them From and Date, which every email must have. */
function looksLikeEmail(bytes: Uint8Array) {
  const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, 64 * 1024));
  const lines = head.split(/\r?\n/);
  const end = lines.indexOf('');
  if (end < 1 || /^[ \t]/.test(lines[0]!)) return false;
  const names = new Set<string>();
  for (const line of lines.slice(0, end)) {
    if (/^[ \t]/.test(line)) continue; // A header folded onto another line.
    const name = /^([\x21-\x39\x3b-\x7e]+):/.exec(line)?.[1];
    if (!name) return false;
    names.add(name.toLowerCase());
  }
  return names.has('from') && names.has('date');
}
