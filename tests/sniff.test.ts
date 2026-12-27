import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectFileType } from '@/lib/file-types';
import { sniffFileType } from '@/lib/sniff';

const fixture = (name: string) => new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', name)));
const text = (s: string) => new TextEncoder().encode(s);

describe('recognising email files by their content', () => {
  it.each(['forwarded.eml', 'qp-latin1.eml', 'ses-base64.eml', 'windows-1252.eml'])('recognises %s as an email', (name) => {
    expect(sniffFileType(fixture(name))?.id).toBe('eml');
  });

  it.each(['forwarded.msg', 'japanese.msg'])('recognises %s as an Outlook message', (name) => {
    expect(sniffFileType(fixture(name))?.id).toBe('msg');
  });

  it('recognises an email with folded headers and LF line endings', () => {
    expect(sniffFileType(text('Received: from a\n  by b\nFrom: a@example.org\nDate: Mon, 7 Dec 2026 10:00:00 +0000\n\nbody'))?.id).toBe('eml');
  });

  it.each([
    ['plain text', 'Dear Sam,\n\nThanks for your email.'],
    ['text with one header-like line', 'Subject: notes\n\nSee below.'],
    ['a memo laid out like email headers', 'To: All staff\nFrom: Office\nSubject: Parking\n\nPlease use bay 2.'],
    ['YAML with email-like keys', 'from: alerts@example.org\nto: ops@example.org\n\nrules:\n  - x'],
    ['headers with no blank line after them', 'From: a@example.org\nDate: Mon, 7 Dec 2026 10:00:00 +0000'],
    ['an HTTP response', 'HTTP/1.1 200 OK\nDate: today\nContent-Type: text/html\n\n<p>'],
    ['a web page', '<!DOCTYPE html><html><body>From: a</body></html>'],
    ['a PDF', '%PDF-1.7\n'],
  ])("doesn't take %s for an email", (_, content) => {
    expect(sniffFileType(text(content))).toBeUndefined();
  });

  it("doesn't take an old Word file, in the same container as .msg, for an Outlook message", () => {
    const doc = new Uint8Array(1536);
    doc.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    doc.set([...'WordDocument'].flatMap((c) => [c.charCodeAt(0), 0]), 640);
    expect(sniffFileType(doc)).toBeUndefined();
  });

  it('only looks at the content of files of generic type', () => {
    const eml = fixture('forwarded.eml');
    expect(detectFileType('forwarded', 'application/octet-stream', eml)?.id).toBe('eml');
    expect(detectFileType('forwarded', '', eml)?.id).toBe('eml');
    expect(detectFileType('forwarded.txt', 'text/plain', eml)).toBeUndefined();
    // The name still comes first.
    expect(detectFileType('page.html', 'application/octet-stream', eml)?.id).toBe('html');
  });
});
