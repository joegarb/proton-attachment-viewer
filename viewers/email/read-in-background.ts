import { base64ToBytes, bytesToBase64 } from '@/lib/base64';
import type { EmailAttachment, EmailMessage } from './model';

// Emails are read in the background script, not in Proton's page. In Firefox, an extension
// script in a page gets the page's own Blob and TextEncoder, and the email libraries can't
// use the bytes those make. Chrome's messaging only carries JSON, so bytes go as base64.

export const READ_EMAIL = 'proton-attachment-viewer:read-email';

export interface ReadEmailRequest {
  type: typeof READ_EMAIL;
  reader: string;
  base64: string;
}

type SentAttachment = Omit<EmailAttachment, 'content'> & { base64: string };
export type ReadEmailReply = { email: Omit<EmailMessage, 'attachments'> & { attachments: SentAttachment[] } } | { error: string };

/** In the viewer: has the background script read the email. */
export async function readInBackground(reader: string, bytes: Uint8Array): Promise<EmailMessage> {
  const request: ReadEmailRequest = { type: READ_EMAIL, reader, base64: bytesToBase64(bytes) };
  let reply: ReadEmailReply;
  try {
    reply = await browser.runtime.sendMessage(request);
  } catch (error) {
    throw new Error(messagingError((error as Error).message));
  }
  return fromReply(reply);
}

export function messagingError(message: string) {
  // Chrome leaves the old extension's scripts running in open tabs after an update or restart, cut off from the new one.
  if (/context invalidated|receiving end does not exist/i.test(message)) {
    return 'The extension was updated or restarted after this page loaded. Reload the page, then try again.';
  }
  // Chrome's limit for a message, which a 40 MB email goes over.
  if (/maximum allowed size/i.test(message)) return "It's too big to open here.";
  return message;
}

/** In the background script. */
export function toReply(email: EmailMessage): ReadEmailReply {
  return { email: { ...email, attachments: email.attachments.map(({ content, ...a }) => ({ ...a, base64: bytesToBase64(content) })) } };
}

export function fromReply(reply: ReadEmailReply): EmailMessage {
  if ('error' in reply) throw new Error(reply.error);
  const attachments = reply.email.attachments.map(({ base64, ...a }) => ({ ...a, content: base64ToBytes(base64).buffer as ArrayBuffer }));
  return { ...reply.email, attachments };
}
