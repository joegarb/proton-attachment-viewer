import { base64ToBytes } from '@/lib/base64';
import { READ_EMAIL, toReply, type ReadEmailReply, type ReadEmailRequest } from '@/viewers/email/read-in-background';
import { readers } from '@/viewers/email/readers';

// Reads emails for the viewer. See read-in-background.ts for why it's done here.
export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: ReadEmailRequest, _sender, sendResponse) => {
    if (message?.type !== READ_EMAIL) return;
    readEmail(message).then(sendResponse);
    // Keeps the reply channel open until sendResponse is called.
    return true;
  });
});

async function readEmail({ reader, base64 }: ReadEmailRequest): Promise<ReadEmailReply> {
  try {
    const read = readers[reader];
    if (!read) throw new Error(`No email reader for ${reader}`);
    return toReply(await read(base64ToBytes(base64)));
  } catch (error) {
    return { error: (error as Error).message };
  }
}
