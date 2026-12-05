import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromReply, toReply } from '@/viewers/email/read-in-background';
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
});
