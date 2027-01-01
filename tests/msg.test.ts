import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { matchFileType } from '@/lib/file-types';
import { authResults } from '@/viewers/email/authentication-results';
import { formatAddress } from '@/viewers/email/model';
import { readMsg } from '@/viewers/email/read-msg';

const fixture = () => readMsg(readFileSync(join(import.meta.dirname, 'fixtures', 'forwarded.msg')));

describe('.msg files', () => {
  it('reads the envelope, with Reply-To and the date from the original headers', async () => {
    const email = await fixture();
    expect(email.subject).toBe('Fwd: Quarterly report – café');
    expect(formatAddress(email.from!)).toBe('Test Resident <resident@example.org>');
    expect(email.to?.map(formatAddress)).toEqual(['Helper <helper@example.org>']);
    expect(email.cc?.map(formatAddress)).toEqual(['Copied Person <copied@example.org>']);
    expect(email.replyTo?.map(formatAddress)).toEqual(['replies@example.org']);
    expect(new Date(email.date!).toISOString()).toBe('2026-11-03T18:00:00.000Z');
    expect(email.rawDate).toBe('Tue, 03 Nov 2026 18:00:00 +0000');
  });

  it('reads the HTML body, its inline image and the authentication results', async () => {
    const email = await fixture();
    expect(email.html).toContain('src="cid:logo@example.org"');
    expect(email.attachments[1]!.contentId).toBe('logo@example.org');
    expect(authResults(email)[0]!.results.map((r) => r.result)).toEqual(['pass', 'pass', 'pass']);
    expect(email.source).toContain('Authentication-Results: mx.example.net');
  });

  it('opens an embedded email and recovers its HTML from the RTF body', async () => {
    const email = await fixture();
    expect(email.attachments.map((a) => a.filename)).toEqual(['notes.txt', 'logo.png', 'Original notice.msg']);

    const embedded = email.attachments[2]!;
    expect(matchFileType(embedded.filename!, embedded.mimeType)?.id).toBe('msg');
    const inner = await readMsg(new Uint8Array(embedded.content));
    expect(inner.subject).toBe('Original notice');
    expect(inner.html).toContain('<p>Original body “quoted”</p>');
    // No original headers in a message that was never sent over the internet.
    expect(inner.headers).toEqual([]);
  });

  it('decodes an RTF body in a code page TextDecoder names differently (cp932)', async () => {
    const email = await readMsg(readFileSync(join(import.meta.dirname, 'fixtures', 'japanese.msg')));
    expect(email.html).toContain('<p>こんにちは</p>');
  });
});

describe('file types', () => {
  it('goes by the extension before the MIME type', () => {
    expect(matchFileType('meeting.msg', 'message/rfc822')?.id).toBe('msg');
    expect(matchFileType('forwarded', 'message/rfc822')?.id).toBe('eml');
  });

  it('says a damaged file is damaged, not what the reading library tripped over', async () => {
    const bytes = readFileSync(join(import.meta.dirname, 'fixtures', 'forwarded.msg'));
    for (const damaged of [bytes.subarray(0, 600), bytes.subarray(0, bytes.length / 2), new Uint8Array(0)]) {
      await expect(readMsg(damaged)).rejects.toThrow("It's damaged, or isn't an Outlook message.");
    }
  });
});
