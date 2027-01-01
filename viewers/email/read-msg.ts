import { decompressRTF } from '@kenjiuno/decompressrtf';
import msgreader, { type FieldsData } from '@kenjiuno/msgreader';
import { Buffer } from 'buffer';
import PostalMime, { type Mailbox } from 'postal-mime';
import { deEncapsulateSync } from 'rtf-stream-parser';
import { i18n } from '#i18n';
import type { EmailAttachment, EmailMessage } from './model';

// rtf-stream-parser expects Node's global Buffer.
globalThis.Buffer ??= Buffer;

// msgreader is CommonJS. Node hands us its default export directly; the browser bundle
// wraps it once more.
const MsgReader: typeof msgreader = (msgreader as unknown as { default?: typeof msgreader }).default ?? msgreader;

export async function readMsg(bytes: Uint8Array): Promise<EmailMessage> {
  try {
    const reader = new MsgReader(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    const data = reader.getFileData();
    if (data.error) throw new Error(data.error);

    // Received mail keeps its original internet headers, which give us Reply-To, the Date as
    // sent and the authentication results. Drafts and sent items don't have them.
    const original = data.headers ? await PostalMime.parse(`${data.headers.trim()}\r\n\r\n`) : undefined;
    const recipients = (type: 'to' | 'cc') =>
      data.recipients?.filter((r) => r.recipType === type).map((r) => mailbox(r.name, r.smtpAddress ?? r.email));

    return {
      subject: data.subject,
      from: mailbox(data.senderName, data.senderSmtpAddress ?? data.senderEmail),
      to: recipients('to'),
      cc: recipients('cc'),
      replyTo: original?.replyTo,
      date: data.clientSubmitTime ?? data.messageDeliveryTime ?? data.creationTime,
      rawDate: original?.headers.find((h) => h.key === 'date')?.value,
      headers: original?.headers ?? [],
      html: htmlBody(data),
      text: data.body,
      attachments: (data.attachments ?? []).map((a) => attachment(reader, a)),
      source: data.headers,
    };
  } catch {
    // msgreader's errors, such as "Offset is outside the bounds of the DataView", mean nothing to people.
    throw new Error(i18n.t('file.damaged'));
  }
}

function mailbox(name: string | undefined, address: string | undefined): Mailbox {
  return { name: name && name !== address ? name : '', address: address ?? '' };
}

function attachment(reader: InstanceType<typeof MsgReader>, fields: FieldsData): EmailAttachment {
  // For an embedded email, msgreader rebuilds it as a standalone .msg file.
  const { fileName, content } = reader.getAttachment(fields);
  return {
    filename: fileName,
    mimeType: fields.innerMsgContent ? 'application/vnd.ms-outlook' : (fields.attachMimeTag ?? 'application/octet-stream'),
    disposition: fields.pidContentId ? 'inline' : 'attachment',
    contentId: fields.pidContentId,
    content: content.slice().buffer as ArrayBuffer,
  };
}

function htmlBody(data: FieldsData): string | undefined {
  if (data.bodyHtml) return data.bodyHtml;
  if (data.html) return new TextDecoder(codepageLabel(data.internetCodepage)).decode(data.html);
  // Outlook often stores only compressed RTF. When the message started as HTML, the RTF
  // carries that HTML inside it.
  if (data.compressedRtf) {
    try {
      const rtf = Buffer.from(decompressRTF(Array.from(data.compressedRtf)));
      // It names code pages "cp932" and so on, which TextDecoder doesn't always accept.
      const decode = (buf: Buffer, enc: string) => new TextDecoder(codepageLabel(Number(enc.replace(/^cp/i, '')))).decode(buf);
      const result = deEncapsulateSync(rtf, { decode });
      if (result.mode === 'html') return String(result.text);
    } catch {
      // Plain RTF without encapsulated HTML: fall back to the plain-text body.
    }
  }
  return undefined;
}

// Windows code page numbers to the labels TextDecoder understands.
function codepageLabel(codepage: number | undefined): string {
  if (!codepage || codepage === 65001) return 'utf-8';
  const known: Record<number, string> = {
    20127: 'us-ascii',
    874: 'windows-874',
    932: 'shift_jis',
    936: 'gbk',
    949: 'euc-kr',
    950: 'big5',
    50220: 'iso-2022-jp',
    51932: 'euc-jp',
    20866: 'koi8-r',
  };
  if (known[codepage]) return known[codepage];
  if (codepage >= 1250 && codepage <= 1258) return `windows-${codepage}`;
  if (codepage >= 28591 && codepage <= 28605) return `iso-8859-${codepage - 28590}`;
  return 'utf-8';
}
