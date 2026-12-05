/**
 * Bytes as text when we don't know the charset: UTF-8 if they're valid UTF-8, otherwise
 * Windows-1252, the usual charset of older 8-bit mail, so accented letters show correctly.
 */
export function decodeText(bytes: Uint8Array | ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
