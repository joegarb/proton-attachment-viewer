import type { Header } from 'postal-mime';

export interface AuthMethodResult {
  method: string;
  result: string;
  details: string;
}

export interface AuthResultsHeader {
  header: string;
  /** The server that added the header (authserv-id). */
  server: string;
  /** ARC instance number, for ARC-Authentication-Results. */
  arcInstance?: number;
  results: AuthMethodResult[];
}

const AUTH_HEADERS = ['authentication-results', 'authentication-results-original', 'arc-authentication-results'];

/**
 * Splits a header value on `;`, dropping (comments), but leaving "quoted strings" whole:
 * either may contain `;` or parentheses (RFC 8601 section 2.2).
 */
function splitClauses(value: string): string[] {
  const clauses: string[] = [];
  let current = '';
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < value.length; i++) {
    const c = value[i]!;
    if (quoted) {
      current += c;
      if (c === '\\') current += value[++i] ?? '';
      else if (c === '"') quoted = false;
    } else if (depth > 0) {
      if (c === '\\') i++;
      else if (c === '(') depth++;
      else if (c === ')' && --depth === 0) current += ' ';
    } else if (c === '(') depth = 1;
    else if (c === '"') {
      quoted = true;
      current += c;
    } else if (c === ';') {
      clauses.push(current);
      current = '';
    } else current += c;
  }
  clauses.push(current);
  return clauses.map((c) => c.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

export function parseAuthResults(header: string, value: string): AuthResultsHeader {
  const parts = splitClauses(value);
  let arcInstance: number | undefined;
  const instance = parts[0]?.match(/^i\s*=\s*(\d+)$/i);
  if (instance) {
    arcInstance = Number(instance[1]);
    parts.shift();
  }
  // authserv-id may be followed by a version number.
  const server = (parts.shift() ?? '').split(' ')[0]!;
  const results = parts
    .map((part) => part.match(/^([\w.-]+)\s*=\s*([\w-]+)\s*(.*)$/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => ({ method: m[1]!.toLowerCase(), result: m[2]!.toLowerCase(), details: m[3]! }));
  return { header, server, arcInstance, results };
}

/**
 * Received-SPF (RFC 7208 section 9.1): `pass (example.com: domain of … designates …) key=value; …`.
 * The server is the optional receiver= key, or else the name that usually starts the comment.
 */
export function parseReceivedSpf(header: string, value: string): AuthResultsHeader {
  const result = value.match(/^\s*([\w-]+)/)?.[1]?.toLowerCase() ?? '';
  const comment = value.match(/^\s*[\w-]+\s*\(\s*([^\s:()]+):/)?.[1];
  const keys = splitClauses(value.replace(/^\s*[\w-]+/, ''));
  const receiver = keys.map((k) => k.match(/^receiver\s*=\s*(.+)$/i)?.[1]).find(Boolean);
  return {
    header,
    server: receiver ?? comment ?? '',
    results: [{ method: 'spf', result, details: keys.filter((k) => !/^receiver\s*=/i.test(k)).join('; ') }],
  };
}

// Microsoft's compauth reason codes, by their first digit.
const COMPAUTH_REASONS: Record<string, string> = {
  '0': 'failed',
  '1': 'passed',
  '2': 'soft-passed',
  '3': "wasn't run",
  '4': 'was skipped, for example because the mail came through a service the receiver trusts',
  '6': 'failed',
  '7': 'passed',
  '9': 'was skipped, for example because the mail came through a service the receiver trusts',
};

/**
 * Explains the less obvious values, going by Microsoft's documentation of its headers: https://learn.microsoft.com/en-us/defender-office-365/message-headers-eop-mdo
 */
export function explain({ method, result, details }: AuthMethodResult): string | undefined {
  if (method === 'dmarc') {
    const action = details.match(/\baction=([\w.]+)/i)?.[1]?.toLowerCase();
    if (action === 'oreject') return 'The sender asks for failing mail to be rejected, but this server delivered it anyway.';
    if (action === 'pct.reject' || action === 'pct.quarantine')
      return "The sender's policy only applies to some failing mail, and this message was let through.";
  }
  if (method === 'compauth') {
    const reason = details.match(/\breason=(\d)\d\d/i)?.[1];
    const meaning = reason && COMPAUTH_REASONS[reason];
    const base = "Microsoft's own overall verdict, combining SPF, DKIM, DMARC and other signals";
    return meaning ? `${base}: it ${meaning}.` : `${base}${result === 'none' ? '' : `: ${result}`}.`;
  }
  return undefined;
}

/** Every authentication result header, newest first. */
export function authResults(email: { headers: Header[] }): AuthResultsHeader[] {
  const all = email.headers
    .filter((h) => AUTH_HEADERS.includes(h.key) || h.key === 'received-spf')
    .map((h) => (h.key === 'received-spf' ? parseReceivedSpf(h.originalKey, h.value) : parseAuthResults(h.originalKey, h.value)));

  // Servers add headers at the top, so file order is newest first. ARC results carry their own
  // sequence number, which is more reliable: put them in that order, in the places they hold.
  const arc = all.filter((r) => r.arcInstance !== undefined).sort((a, b) => b.arcInstance! - a.arcInstance!);
  const ordered = all.map((r) => (r.arcInstance !== undefined ? arc.shift()! : r));

  // Drop an ARC result that exactly repeats a server's Authentication-Results.
  const key = (r: AuthResultsHeader) => JSON.stringify([r.server.toLowerCase(), r.results]);
  const plain = new Set(ordered.filter((r) => r.arcInstance === undefined).map(key));
  return ordered.filter((r) => r.arcInstance === undefined || !plain.has(key(r)));
}
