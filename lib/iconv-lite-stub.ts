// Stands in for iconv-lite, whose code page tables would add ~230 KB. msgreader only calls
// it when an ANSI code page is configured, which we never do; the browser's TextDecoder
// covers decoding if that changes.
export function decode(bytes: Uint8Array, encoding: string): string {
  return new TextDecoder(encoding).decode(bytes);
}

export function encode(): never {
  throw new Error('iconv-lite encode is not available');
}

export default { decode, encode };
