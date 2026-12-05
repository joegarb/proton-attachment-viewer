import type { Address, Header } from 'postal-mime';

// The shape every email reader (.eml, .msg, …) produces.

export interface EmailAttachment {
  filename: string | null;
  mimeType: string;
  disposition: string | null;
  contentId?: string;
  content: ArrayBuffer;
}

export interface EmailMessage {
  subject?: string;
  from?: Address;
  to?: Address[];
  cc?: Address[];
  replyTo?: Address[];
  /** Parseable date, for showing in local time. */
  date?: string;
  /** The Date header exactly as sent. */
  rawDate?: string;
  /** Keys lower-cased, newest first as in the message. */
  headers: Header[];
  html?: string;
  text?: string;
  attachments: EmailAttachment[];
  /** The message as raw text. */
  source?: string;
}

export function formatAddress(address: Address): string {
  if (address.group) return `${address.name}: ${address.group.map(formatAddress).join(', ')};`;
  return address.name ? `${address.name} <${address.address}>` : address.address;
}
