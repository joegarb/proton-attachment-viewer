// Loads the built Chrome extension (npm run test:extension builds it first) on a copy of Proton's
// attachment list served at mail.proton.me, and checks which clicks open the viewer and which
// download. The page saves files the way Proton does: a moment after the click, from a blob: URL,
// with a detached <a download>.
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ATTACHMENT_ITEM, NAME_BUTTON_TESTID } from '@/config';

const root = join(import.meta.dirname, '..');
const base64 = (path: string) => readFileSync(join(root, path)).toString('base64');

const files = [
  { name: 'Repair booking.eml', type: 'message/rfc822', data: base64('tests/fixtures/forwarded.eml') },
  { name: 'forwarded.bin', type: 'application/octet-stream', data: base64('tests/fixtures/forwarded.eml') },
  { name: 'outlook-item.bin', type: 'application/octet-stream', data: base64('tests/fixtures/forwarded.msg') },
  { name: 'bill.bin', type: 'application/octet-stream', data: base64('store/screenshots/council-tax-bill.html') },
  { name: 'damaged.msg', type: 'application/vnd.ms-outlook', data: readFileSync(join(root, 'tests/fixtures/forwarded.msg')).subarray(0, 600).toString('base64') },
  { name: 'notes.bin', type: 'application/octet-stream', data: Buffer.from('Dear Sam,\n\nThese are my notes.\n').toString('base64') },
  { name: 'report.pdf', type: 'application/pdf', data: Buffer.from('%PDF-1.7\n').toString('base64') },
];

const nameTestid = (name: string) => `${NAME_BUTTON_TESTID.prefix}${name}${NAME_BUTTON_TESTID.suffix}`;
const downloadTestid = (name: string) => `${ATTACHMENT_ITEM.testid}:${name}${ATTACHMENT_ITEM.downloadSuffix}`;

const page = `<!DOCTYPE html><html lang="en-US"><body>
${files
  .map(
    (f) => `<div data-testid="${ATTACHMENT_ITEM.testid}">
  <button data-testid="${nameTestid(f.name)}" title="Download ${f.name}">${f.name}</button>
  <button data-testid="${downloadTestid(f.name)}">Download</button>
</div>`,
  )
  .join('\n')}
<script>
  const files = ${JSON.stringify(files)};
  document.addEventListener('click', (event) => {
    const testid = event.target.closest('button')?.dataset.testid;
    const file = files.find((f) => testid === ${JSON.stringify(NAME_BUTTON_TESTID.prefix)} + f.name + ${JSON.stringify(NAME_BUTTON_TESTID.suffix)}
      || testid === ${JSON.stringify(ATTACHMENT_ITEM.testid + ':')} + f.name + ${JSON.stringify(ATTACHMENT_ITEM.downloadSuffix)});
    if (!file) return;
    setTimeout(() => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0))], { type: file.type }));
      a.download = file.name;
      a.dispatchEvent(new MouseEvent('click'));
    }, 100);
  });
</script></body></html>`;

let profile: string;
let context: BrowserContext;
let tab: Page;

beforeAll(async () => {
  profile = mkdtempSync(join(tmpdir(), 'pav-'));
  const extension = join(root, '.output/chrome-mv3');
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    acceptDownloads: true,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  await context.route('https://mail.proton.me/**', (route) => route.fulfill({ contentType: 'text/html', body: page }));
  tab = await context.newPage();
  await tab.goto('https://mail.proton.me/u/0/inbox');
});

afterAll(async () => {
  await context?.close();
  rmSync(profile, { recursive: true, force: true });
});

/** The text in the viewer. Its shadow root is closed, which only the DevTools protocol can see into. */
async function viewerText() {
  const cdp = await context.newCDPSession(tab);
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const texts: string[] = [];
  type Node = { nodeType: number; nodeValue: string; children?: Node[]; shadowRoots?: Node[] };
  const walk = (node: Node, inShadow: boolean) => {
    if (inShadow && node.nodeType === 3) texts.push(node.nodeValue);
    node.children?.forEach((child) => walk(child, inShadow));
    node.shadowRoots?.forEach((shadow) => walk(shadow, true));
  };
  walk(root as Node, false);
  await cdp.detach();
  return texts.join(' ');
}

/** Clicks a button, then says whether the viewer opened, and what downloaded. */
async function click(testid: string) {
  const download = tab.waitForEvent('download', { timeout: 3000 }).then(
    (d) => d.suggestedFilename(),
    () => null,
  );
  await tab.click(`[data-testid="${testid}"]`);
  const downloaded = await download;
  return { viewer: await viewerText(), downloaded };
}

// So a failed check doesn't leave the viewer open over the next one.
afterEach(async () => {
  if (await viewerText()) await tab.keyboard.press('Escape');
});

describe('the extension in a copy of Proton', () => {
  it.each([
    ['Repair booking.eml', 'Fwd: Original notice'],
    ['forwarded.bin', 'Fwd: Original notice'],
    ['outlook-item.bin', 'Quarterly report'],
    ['bill.bin', "Scripts don't run here"],
  ])('opens %s in the viewer when its name is clicked', async (name, shows) => {
    const { viewer, downloaded } = await click(nameTestid(name));
    expect(viewer).toContain(shows);
    expect(downloaded).toBeNull();
  });

  it('says plainly when a file is damaged', async () => {
    const { viewer } = await click(nameTestid('damaged.msg'));
    expect(viewer).toContain("Couldn't open this file. It's damaged, or isn't an Outlook message.");
  });

  it('keeps keyboard focus in the viewer, and gives it back to the attachment on closing', async () => {
    const focused = () => tab.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.tagName);
    await tab.click(`[data-testid="${nameTestid('forwarded.bin')}"]`);
    // As in real Proton, where focus has moved elsewhere by the time the viewer opens.
    await tab.evaluate(() => (document.activeElement as HTMLElement).blur());
    await expect.poll(viewerText).toContain('Fwd: Original notice');
    for (let i = 0; i < 20; i++) {
      await tab.keyboard.press('Tab');
      // Focus inside the viewer's closed shadow root shows as its host, a DIV.
      expect(await focused()).toMatch(/^(DIV|BODY)$/);
    }
    await tab.keyboard.press('Escape');
    await expect.poll(focused).toBe(nameTestid('forwarded.bin'));
  });

  it.each(['notes.bin', 'report.pdf'])('downloads %s, which it has no viewer for', async (name) => {
    expect(await click(nameTestid(name))).toEqual({ viewer: '', downloaded: name });
  });

  it("downloads from an attachment's download icon", async () => {
    expect(await click(downloadTestid('forwarded.bin'))).toEqual({ viewer: '', downloaded: 'forwarded.bin' });
  });

  it('labels a name ending in .bin "Download or preview"', async () => {
    expect(await tab.getAttribute(`[data-testid="${nameTestid('notes.bin')}"]`, 'title')).toBe('Download or preview notes.bin');
  });

  it("leaves Proton's labels alone when Proton is in a language the extension has no text for", async () => {
    const testid = nameTestid('andere.bin');
    await tab.evaluate((testid) => {
      document.documentElement.lang = 'de-DE';
      const button = Object.assign(document.createElement('button'), { title: 'Herunterladen andere.bin', textContent: 'andere.bin' });
      button.dataset.testid = testid;
      document.body.append(button);
    }, testid);
    await tab.hover(`[data-testid="${testid}"]`);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await tab.getAttribute(`[data-testid="${testid}"]`, 'title')).toBe('Herunterladen andere.bin');
    await tab.evaluate(() => (document.documentElement.lang = 'en-US'));
  });
});
