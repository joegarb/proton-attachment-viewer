import type { EmailMessage } from './model';
import { readEml } from './read-eml';
import { readMsg } from './read-msg';

/** Email readers by file type id (see config.ts). */
export const readers: Record<string, (bytes: Uint8Array) => Promise<EmailMessage>> = {
  eml: readEml,
  msg: readMsg,
};
