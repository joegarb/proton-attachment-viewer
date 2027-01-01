import { describe, expect, it, vi } from 'vitest';
import { FILE_TYPES } from '@/config';
import { emailViewer } from '@/viewers/email';
import { readEml } from '@/viewers/email/read-eml';

vi.mock('@/viewers/email/read-in-background', () => ({
  readInBackground: (_reader: string, bytes: Uint8Array) => readEml(bytes),
}));

const eml = `From: a@example.org
To: b@example.org
Date: Mon, 7 Dec 2026 10:00:00 +0000
Subject: Your bill
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="b"

--b
Content-Type: text/plain; charset=utf-8

See attached.
--b
Content-Type: text/html; charset=utf-8; name="bill.html"
Content-Disposition: attachment; filename="bill.html"

<html><body><p>Amount due</p></body></html>
--b--
`;

const forwardedAs = (name: string) => `From: a@example.org
Subject: Fwd: bill
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="b"

--b
Content-Type: text/plain; charset=utf-8

See attached.
--b
Content-Type: application/octet-stream; name="${name}"
Content-Disposition: attachment; filename="${name}"
Content-Transfer-Encoding: base64

${btoa(eml)}
--b--
`;

const buttons = (root: HTMLElement, label: string) => [...root.querySelectorAll('button')].filter((b) => b.textContent === label);

async function render(text: string) {
  const root = document.createElement('div');
  const type = FILE_TYPES.find((t) => t.id === 'eml')!;
  await emailViewer.render(root, { filename: 'bill.eml', bytes: new TextEncoder().encode(text), type }, { save: () => {} });
  return root;
}

describe('email viewer', () => {
  it('opens an attached web page in the web page viewer, and goes back to the email', async () => {
    const root = document.createElement('div');
    const type = FILE_TYPES.find((t) => t.id === 'eml')!;
    await emailViewer.render(root, { filename: 'bill.eml', bytes: new TextEncoder().encode(eml), type }, { save: () => {} });

    expect(buttons(root, 'Preview')).toHaveLength(0);
    buttons(root, 'Open')[0]!.click();
    await vi.waitFor(() => expect(root.querySelector('.page')).not.toBeNull());
    expect(root.querySelector('.crumb.current')?.textContent).toBe('bill.html');
    expect(root.querySelector('iframe')?.getAttribute('srcdoc')).toContain('Amount due');

    (root.querySelector('button.crumb') as HTMLElement).click();
    expect(root.querySelector('h1')?.textContent).toBe('Your bill');
  });

  it('opens an attached web page whose name and type say nothing about it', async () => {
    const root = document.createElement('div');
    const type = FILE_TYPES.find((t) => t.id === 'eml')!;
    const bytes = new TextEncoder().encode(eml.replaceAll('text/html', 'application/octet-stream').replaceAll('bill.html', 'bill'));
    await emailViewer.render(root, { filename: 'bill.eml', bytes, type }, { save: () => {} });

    buttons(root, 'Open')[0]!.click();
    await vi.waitFor(() => expect(root.querySelector('.page')).not.toBeNull());
  });

  it('opens an attached email whose name and type say nothing about it', async () => {
    const root = document.createElement('div');
    const type = FILE_TYPES.find((t) => t.id === 'eml')!;
    const bytes = new TextEncoder().encode(forwardedAs('bill'));
    await emailViewer.render(root, { filename: 'fwd.eml', bytes, type }, { save: () => {} });

    buttons(root, 'Open')[0]!.click();
    await vi.waitFor(() => expect(root.querySelector('h1')?.textContent).toBe('Your bill'));
  });

  it("shows the file's text as its source", async () => {
    const root = await render(eml);
    buttons(root, 'Source')[0]!.click();
    expect(root.querySelector('pre.panel')?.textContent).toBe(eml);
  });

  it("says why an attachment couldn't be opened", async () => {
    const root = await render(forwardedAs('empty.eml').replace(btoa(eml), ''));
    buttons(root, 'Open')[0]!.click();
    await vi.waitFor(() => expect(root.querySelector('.error')?.textContent).toBe("Couldn't open empty.eml. It's empty, or isn't an email."));
  });
});
