import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromReply, messagingError, toReply } from '@/viewers/email/read-in-background';
import { readMsg } from '@/viewers/email/read-msg';

describe('reading in the background script', () => {
  it('sends back the same email, attachments included', async () => {
    const email = await readMsg(readFileSync(join(import.meta.dirname, 'fixtures', 'forwarded.msg')));
    // JSON, as Chrome's messaging sends it.
    expect(fromReply(JSON.parse(JSON.stringify(toReply(email))))).toEqual(email);
  });

  it('turns an error reply back into an error', () => {
    expect(() => fromReply({ error: 'Unsupported file' })).toThrow('Unsupported file');
  });

  it("explains Chrome's messaging errors", () => {
    expect(messagingError('Extension context invalidated.')).toMatch(/^The extension was updated or restarted after this page loaded\. Reload the page/);
    expect(messagingError('Message exceeded maximum allowed size of 64MiB.')).toBe("It's too big to open here.");
    expect(messagingError('Something else')).toBe('Something else');
  });
});
