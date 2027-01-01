import PostalMime from 'postal-mime';
import type { EmailAttachment, EmailMessage } from './model';

export async function readEml(bytes: Uint8Array | ArrayBuffer): Promise<EmailMessage> {
  const email = await PostalMime.parse(bytes, {
    // Keep forwarded messages as attachments so they can be opened on their own,
    // instead of postal-mime folding them into the parent's body.
    forceRfc822Attachments: true,
    attachmentEncoding: 'arraybuffer',
  });
  // postal-mime reads anything, even a file that isn't an email, as an email with no headers.
  if (!email.headers.length) throw new Error("It's empty, or isn't an email.");
  return {
    ...email,
    rawDate: email.headers.find((h) => h.key === 'date')?.value,
    attachments: email.attachments as EmailAttachment[],
  };
}
