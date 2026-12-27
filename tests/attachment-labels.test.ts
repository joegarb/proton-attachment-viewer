import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { attachmentLabel, relabelAttachments } from '@/lib/attachment-labels';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const page = (body: string) => new JSDOM(`<body>${body}</body>`).window;

describe('relabelAttachments', () => {
  it(`labels handled files "Preview <name>", keeping the rest of Proton's label, in any language`, () => {
    const { document } = page(`
      <button data-testid="attachment-item:email-1.4.eml--primary-action" title="Download email-1.4.eml 13.75 KB" aria-label="Herunterladen email-1.4.eml 13.75 KB"></button>
      <button data-testid="attachment-item:invoice.pdf--primary-action" title="Preview invoice.pdf 2 KB"></button>
      <button data-testid="attachment-item:data.zip--primary-action" title="Download data.zip 1 KB"></button>`);
    relabelAttachments(document, attachmentLabel);

    const button = (name: string) => document.querySelector(`[data-testid="attachment-item:${name}--primary-action"]`)!;
    expect(button('email-1.4.eml').getAttribute('title')).toBe('Preview email-1.4.eml 13.75 KB');
    expect(button('email-1.4.eml').getAttribute('aria-label')).toBe('Preview email-1.4.eml 13.75 KB');
    expect(button('invoice.pdf').getAttribute('title')).toBe('Preview invoice.pdf 2 KB');
    expect(button('data.zip').getAttribute('title')).toBe('Download data.zip 1 KB');
  });

  it('labels a name with no extension, or the .bin Proton adds then, "Download or preview <name>"', () => {
    const { document } = page(`
      <button data-testid="attachment-item:Fwd: booking--primary-action" title="Download Fwd: booking 3 KB"></button>
      <button data-testid="attachment-item:forwarded.bin--primary-action" title="Download forwarded.bin 3 KB"></button>
      <button data-testid="attachment-item:saved.dat--primary-action" title="Download saved.dat 3 KB"></button>`);
    relabelAttachments(document, attachmentLabel);
    const title = (name: string) => document.querySelector(`[data-testid="attachment-item:${name}--primary-action"]`)!.getAttribute('title');
    expect(title('Fwd: booking')).toBe('Download or preview Fwd: booking 3 KB');
    expect(title('forwarded.bin')).toBe('Download or preview forwarded.bin 3 KB');
    expect(title('saved.dat')).toBe('Download saved.dat 3 KB');
  });

  it("doesn't add a label Proton didn't set", () => {
    const { document } = page(`<button data-testid="attachment-item:a.eml--primary-action" aria-label="Download a.eml"></button>`);
    relabelAttachments(document, attachmentLabel);
    expect(document.querySelector('button')!.hasAttribute('title')).toBe(false);
  });

  it('relabels only the tooltip shown while hovering a handled name button', async () => {
    const window = page(`
      <button data-testid="attachment-item:a.eml--primary-action" title="Download a.eml"><span>a.eml</span></button>
      <button data-testid="attachment-item:a.eml--save-to-drive">Drive</button>
      <div role="tooltip">Save a.eml to Drive</div>`);
    const { document } = window;
    relabelAttachments(document, attachmentLabel);
    const tooltip = document.querySelector('[role="tooltip"]')!;
    const hover = (el: Element) => el.dispatchEvent(new window.MouseEvent('mouseover', { bubbles: true }));

    hover(document.querySelector('[data-testid$="--save-to-drive"]')!);
    await settle();
    expect(tooltip.textContent).toBe('Save a.eml to Drive');

    hover(document.querySelector('[data-testid$="--primary-action"] span')!);
    tooltip.textContent = 'Herunterladen a.eml';
    await settle();
    expect(tooltip.textContent).toBe('Preview a.eml');
  });
});
