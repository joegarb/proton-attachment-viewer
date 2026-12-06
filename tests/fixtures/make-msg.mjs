// Builds the made-up .msg test fixtures: node tests/fixtures/make-msg.mjs
//
// A .msg file is a compound file (a small file system) of MAPI properties: strings and
// binaries in `__substg1.0_<id><type>` streams, fixed-size values in a
// `__properties_version1.0` stream. See [MS-OXMSG].

import { writeFileSync } from 'node:fs';
import { burn } from '@kenjiuno/msgreader/lib/Burner.js';

const ROOT = 5;
const DIRECTORY = 1;
const DOCUMENT = 2;

const UNICODE = 0x001f;
const BINARY = 0x0102;
const LONG = 0x0003;
const TIME = 0x0040;
const OBJECT = 0x000d;

const utf16 = (text) => Buffer.from(`${text}\0`, 'utf16le');
const hex = (n, width) => n.toString(16).toUpperCase().padStart(width, '0');

/** A message, recipient or attachment: { props: [[id, type, value]], recipients, attachments, embedded } */
function storage(name, node, headerSize) {
  const children = [];
  const fixed = [];
  for (const [id, type, value] of node.props) {
    if (type === UNICODE || type === BINARY) {
      const data = type === UNICODE ? utf16(value) : Buffer.from(value);
      children.push({ name: `__substg1.0_${hex(id, 4)}${hex(type, 4)}`, data });
      fixed.push([id, type, (b) => b.writeUInt32LE(data.length, 0)]);
    } else if (type === LONG) {
      fixed.push([id, type, (b) => b.writeInt32LE(value, 0)]);
    } else if (type === TIME) {
      // FILETIME: 100 ns intervals since 1601-01-01.
      const ticks = BigInt(Date.parse(value)) * 10_000n + 116_444_736_000_000_000n;
      fixed.push([id, type, (b) => b.writeBigUInt64LE(ticks, 0)]);
    }
  }

  const recipients = node.recipients ?? [];
  const attachments = node.attachments ?? [];
  recipients.forEach((r, i) => children.push(storage(`__recip_version1.0_#${hex(i, 8)}`, r, 8)));
  attachments.forEach((a, i) => children.push(storage(`__attach_version1.0_#${hex(i, 8)}`, a, 8)));
  if (node.embedded) {
    children.push(storage(`__substg1.0_3701${hex(OBJECT, 4)}`, node.embedded, 24));
    fixed.push([0x3701, OBJECT, (b) => b.writeUInt32LE(0xffffffff, 0)]);
  }

  const header = Buffer.alloc(headerSize);
  if (headerSize >= 24) {
    header.writeUInt32LE(recipients.length, 8);
    header.writeUInt32LE(attachments.length, 12);
    header.writeUInt32LE(recipients.length, 16);
    header.writeUInt32LE(attachments.length, 20);
  }
  const entries = fixed.map(([id, type, write]) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt32LE(((id << 16) | type) >>> 0, 0);
    entry.writeUInt32LE(6, 4); // readable | writable
    write(entry.subarray(8));
    return entry;
  });
  children.unshift({ name: '__properties_version1.0', data: Buffer.concat([header, ...entries]) });
  return { name, children };
}

function burnMessage(message) {
  const root = storage('Root Entry', message, 32);
  root.children.push({
    name: '__nameid_version1.0',
    children: ['00020102', '00030102', '00040102'].map((id) => ({ name: `__substg1.0_${id}`, data: Buffer.alloc(0) })),
  });

  const flat = [];
  const add = (node, type) => {
    const index = flat.length;
    const entry = { name: node.name, type, length: node.data?.length ?? 0 };
    flat.push(entry);
    // A copy: small Buffers share one pooled ArrayBuffer, which the burner would read from the start.
    if (node.data) entry.binaryProvider = () => Uint8Array.from(node.data);
    else entry.children = node.children.map((child) => add(child, child.data ? DOCUMENT : DIRECTORY));
    return index;
  };
  add(root, ROOT);
  return burn(flat);
}

/** Outlook's "uncompressed" compressed-RTF container (MELA), which readers accept. */
function rtfContainer(rtf) {
  const raw = Buffer.from(rtf, 'latin1');
  const header = Buffer.alloc(16);
  header.writeUInt32LE(raw.length + 12, 0);
  header.writeUInt32LE(raw.length, 4);
  header.writeUInt32LE(0x414c454d, 8);
  return Buffer.concat([header, raw]);
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// The forwarded original: only an RTF body, wrapping HTML as Outlook does.
const original = {
  props: [
    [0x001a, UNICODE, 'IPM.Note'],
    [0x0037, UNICODE, 'Original notice'],
    [0x0c1a, UNICODE, 'Northbridge Council'],
    [0x5d01, UNICODE, 'repairs@northbridge.example'],
    [0x0039, TIME, '2026-11-02T10:00:00Z'],
    [0x1000, UNICODE, 'Original body'],
    [
      0x1009,
      BINARY,
      rtfContainer(
        '{\\rtf1\\ansi\\ansicpg1252\\fromhtml1 \\deff0{\\fonttbl{\\f0\\fswiss Arial;}}' +
          '{\\*\\htmltag19 <html>}{\\*\\htmltag50 <body>}{\\*\\htmltag64 <p>}\\htmlrtf {\\htmlrtf0 Original body \\\'93quoted\\\'94' +
          '{\\*\\htmltag72 </p>}\\htmlrtf }\\htmlrtf0 {\\*\\htmltag58 </body>}{\\*\\htmltag27 </html>}}',
      ),
    ],
  ],
  recipients: [{ props: [[0x3001, UNICODE, 'Test Resident'], [0x39fe, UNICODE, 'resident@example.org'], [0x0c15, LONG, 1]] }],
};

const message = {
  props: [
    [0x001a, UNICODE, 'IPM.Note'],
    [0x0037, UNICODE, 'Fwd: Quarterly report – café'],
    [0x0c1a, UNICODE, 'Test Resident'],
    [0x5d01, UNICODE, 'resident@example.org'],
    [0x0039, TIME, '2026-11-03T18:00:00Z'],
    [0x3fde, LONG, 65001],
    [0x1000, UNICODE, 'See the attached email.'],
    [
      0x1013,
      BINARY,
      Buffer.from(
        '<html><body><img src="cid:logo@example.org"><p>See the attached email. ' +
          '<a href="https://www.northbridge.example/repairs">Repairs</a></p></body></html>',
      ),
    ],
    [
      0x007d,
      UNICODE,
      'Authentication-Results: mx.example.net;\r\n spf=pass smtp.mailfrom=example.org;\r\n dkim=pass header.d=example.org;\r\n dmarc=pass header.from=example.org\r\n' +
        'From: Test Resident <resident@example.org>\r\nReply-To: replies@example.org\r\nDate: Tue, 03 Nov 2026 18:00:00 +0000\r\nSubject: Fwd: Quarterly report\r\n',
    ],
  ],
  recipients: [
    { props: [[0x3001, UNICODE, 'Helper'], [0x39fe, UNICODE, 'helper@example.org'], [0x0c15, LONG, 1]] },
    { props: [[0x3001, UNICODE, 'Copied Person'], [0x39fe, UNICODE, 'copied@example.org'], [0x0c15, LONG, 2]] },
  ],
  attachments: [
    { props: [[0x3707, UNICODE, 'notes.txt'], [0x370e, UNICODE, 'text/plain'], [0x3705, LONG, 1], [0x3701, BINARY, Buffer.from('Some notes\n')]] },
    {
      props: [
        [0x3707, UNICODE, 'logo.png'],
        [0x370e, UNICODE, 'image/png'],
        [0x3712, UNICODE, 'logo@example.org'],
        [0x3705, LONG, 1],
        [0x3701, BINARY, png],
      ],
    },
    { props: [[0x3001, UNICODE, 'Original notice'], [0x3705, LONG, 5]], embedded: original },
  ],
};

// Japanese, with only an RTF body in Shift-JIS (code page 932).
const japanese = {
  props: [
    [0x001a, UNICODE, 'IPM.Note'],
    [0x0037, UNICODE, 'こんにちは'],
    [0x0c1a, UNICODE, 'Test Resident'],
    [0x5d01, UNICODE, 'resident@example.org'],
    [
      0x1009,
      BINARY,
      rtfContainer(
        '{\\rtf1\\ansi\\ansicpg932\\fromhtml1 \\deff0{\\fonttbl{\\f0\\fmodern\\fcharset128 MS Gothic;}}' +
          '{\\*\\htmltag19 <html>}{\\*\\htmltag50 <body>}{\\*\\htmltag64 <p>}\\htmlrtf {\\htmlrtf0 ' +
          "\\'82\\'b1\\'82\\'f1\\'82\\'c9\\'82\\'bf\\'82\\'cd" +
          '{\\*\\htmltag72 </p>}\\htmlrtf }\\htmlrtf0 {\\*\\htmltag58 </body>}{\\*\\htmltag27 </html>}}',
      ),
    ],
  ],
};

writeFileSync(new URL('forwarded.msg', import.meta.url), burnMessage(message));
writeFileSync(new URL('japanese.msg', import.meta.url), burnMessage(japanese));
