import { h } from '@/lib/dom';
import themeCss from '@/lib/theme.css?inline';
import { viewers } from '@/viewers';
import type { ViewerFile, ViewerHost } from '@/viewers/types';
import overlayCss from './overlay.css?inline';

export interface OverlayButton {
  label: string;
  /** SVG path data, 24×24, stroked. */
  icon: string;
  onClick(): void;
}

export const ICONS = {
  download: 'M12 4v11m0 0-4-4m4 4 4-4M5 19h14',
  close: 'M6 6l12 12M18 6 6 18',
};

/**
 * The window shared by every viewer: a bar with the file name and buttons, and the viewer below.
 * A <dialog>, so that showModal() keeps keyboard focus out of the page behind it.
 */
export function renderOverlay(target: ParentNode, file: ViewerFile, host: ViewerHost, buttons: OverlayButton[]) {
  const viewer = viewers[file.type.viewer];
  target.append(h('style', {}, themeCss + overlayCss + viewer.css));

  // Focusable, for when the viewer redraws without the element that had focus (see redraw).
  const content = h('div', { class: 'content', tabindex: '-1' });
  const root = h(
    'dialog',
    { class: 'pav overlay', 'aria-label': file.filename },
    h('header', { class: 'bar' }, h('span', { class: 'filename', title: file.filename }, file.filename), ...buttons.map(iconButton)),
    content,
  );
  target.append(root);

  viewer.render(content, file, host).catch((error: Error) => {
    content.replaceChildren(
      h('p', { class: 'error', role: 'alert' }, `Couldn't open this file. ${error.message} You can still download it with the button at the top.`),
    );
  });
  return root;
}

function iconButton({ label, icon, onClick }: OverlayButton) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', icon);
  svg.append(path);
  return h('button', { type: 'button', class: 'icon-button', title: label, 'aria-label': label, onclick: onClick }, svg);
}
