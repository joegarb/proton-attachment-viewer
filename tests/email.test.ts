import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { matchFileType } from '@/lib/file-types';
import { authResults, explain, type AuthResultsHeader } from '@/viewers/email/authentication-results';
import { formatAddress } from '@/viewers/email/model';
import { readEml } from '@/viewers/email/read-eml';
import { decodeText } from '@/lib/text';

const fixture = (name: string) => readEml(readFileSync(join(import.meta.dirname, 'fixtures', name)));

describe('parsing', () => {
  it('decodes base64 HTML and plain parts', async () => {
    const email = await fixture('ses-base64.eml');
    expect(email.subject).toBe('Repair appointment booked');
    expect(formatAddress(email.from!)).toBe('Northbridge Council <repairs@northbridge.example>');
    expect(email.replyTo?.map(formatAddress)).toEqual(['housing@northbridge.example']);
    expect(email.text).toContain('booked for Tuesday');
    expect(email.html).toContain('<p>Your repair has been booked for Tuesday.</p>');
  });

  it('decodes quoted-printable, a Latin-1 charset and encoded-word headers', async () => {
    const email = await fixture('qp-latin1.eml');
    expect(email.subject).toBe('Café menú');
    expect(formatAddress(email.from!)).toBe('Zoë Example <zoe@example.org>');
    expect(email.text).toContain('café crème with a very long line that has been wrapped by a soft line break');
  });

  it('decodes windows-1252 and RFC 2231 filenames', async () => {
    const email = await fixture('windows-1252.eml');
    expect(email.html).toContain('“Thanks” for your order – total €20.');
    expect(email.attachments.map((a) => a.filename)).toEqual(['résumé.txt']);
  });

  it('keeps a forwarded message as an attachment that parses on its own', async () => {
    const email = await fixture('forwarded.eml');
    expect(email.text?.trim()).toBe('See the attached email.');
    const attached = email.attachments[0]!;
    expect(matchFileType(attached.filename!, attached.mimeType)?.id).toBe('eml');

    const inner = await readEml(attached.content);
    expect(inner.subject).toBe('Original notice');
    expect(inner.attachments[0]!.contentId).toBe('<logo@northbridge.example>');
  });
});

describe('files that are not emails', () => {
  it('says so, instead of showing an empty email', async () => {
    for (const text of ['', 'Just some notes.\n\nNothing else.\n']) {
      await expect(readEml(new TextEncoder().encode(text))).rejects.toThrow("It's empty, or isn't an email.");
    }
  });
});

describe('text', () => {
  it('reads UTF-8, and falls back to Windows-1252 for 8-bit text', () => {
    expect(decodeText(new TextEncoder().encode('café'))).toBe('café');
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café');
  });
});

describe('authentication results', () => {
  it('reads each method and the server that added the header', async () => {
    // The ARC result has fewer details than the Authentication-Results it copies, so both show.
    const [first, arc] = authResults(await fixture('ses-base64.eml')) as [AuthResultsHeader, AuthResultsHeader];
    expect(first.server).toBe('mx.example.net');
    expect(first.results.map((r) => `${r.method}=${r.result}`)).toEqual(['spf=pass', 'dkim=pass', 'dmarc=pass']);
    expect(first.results[0]!.details).toBe('smtp.mailfrom=mail.northbridge.example');
    expect(arc.arcInstance).toBe(1);
  });

  const header = (originalKey: string, value: string) => ({ key: originalKey.toLowerCase(), originalKey, value });

  it('reads Received-SPF', () => {
    const [spf] = authResults({
      headers: [
        header(
          'Received-SPF',
          'pass (mx.example.net: domain of a@example.org designates 192.0.2.1 as permitted sender) client-ip=192.0.2.1; envelope-from=a@example.org;',
        ),
      ],
    });
    expect(spf).toMatchObject({ header: 'Received-SPF', server: 'mx.example.net' });
    expect(spf!.results).toEqual([{ method: 'spf', result: 'pass', details: 'client-ip=192.0.2.1; envelope-from=a@example.org' }]);
  });

  it('keeps quoted values whole', () => {
    const [ar] = authResults({
      headers: [header('Authentication-Results', 'mx.example.net; dkim=pass header.i="a;b(c)@example.org" (ok; fine); spf=pass')],
    });
    expect(ar!.results.map((r) => [r.method, r.details])).toEqual([
      ['dkim', 'header.i="a;b(c)@example.org"'],
      ['spf', ''],
    ]);
  });

  it('orders ARC results by their number and drops exact copies', () => {
    const results = authResults({
      headers: [
        header('ARC-Authentication-Results', 'i=1; first.example; spf=pass'),
        header('Authentication-Results', 'second.example; spf=fail'),
        header('ARC-Authentication-Results', 'i=2; second.example; spf=fail'),
      ],
    });
    expect(results.map((r) => r.server)).toEqual(['second.example', 'first.example']);
  });

  it("explains Microsoft's overrides and verdicts", () => {
    expect(explain({ method: 'dmarc', result: 'fail', details: 'action=oreject header.from=example.org' })).toMatch(/delivered it anyway/);
    expect(explain({ method: 'compauth', result: 'none', details: 'reason=454' })).toMatch(/was skipped/);
    expect(explain({ method: 'compauth', result: 'pass', details: 'reason=100' })).toMatch(/it passed/);
    expect(explain({ method: 'spf', result: 'pass', details: 'smtp.mailfrom=example.org' })).toBeUndefined();
  });

  it('shows the forwarding server failing while the original passed', async () => {
    const outer = await fixture('forwarded.eml');
    expect(authResults(outer)[0]!.results.map((r) => r.result)).toEqual(['fail', 'none', 'fail']);
    const inner = await readEml(outer.attachments[0]!.content);
    expect(authResults(inner)[0]!.results.map((r) => r.result)).toEqual(['pass', 'pass', 'pass']);
  });
});
