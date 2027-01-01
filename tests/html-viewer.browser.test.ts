import { expect, it } from 'vitest';
import { FILE_TYPES } from '@/config';
import { htmlViewer } from '@/viewers/html';

it('stretches the page to fill the viewer', async () => {
  const root = document.createElement('div');
  root.className = 'pav';
  root.style.height = '1000px';
  document.body.append(Object.assign(document.createElement('style'), { textContent: htmlViewer.css }), root);
  const bytes = new TextEncoder().encode('<html><body><p>Amount due</p></body></html>');
  await htmlViewer.render(root, { filename: 'bill.html', bytes, type: FILE_TYPES.find((t) => t.id === 'html')! }, { save: () => {} });
  expect(root.querySelector('iframe')!.getBoundingClientRect().height).toBeGreaterThan(700);
  root.remove();
});
