import { ATTACHMENT_LABELS, NAME_BUTTON_TESTID as nameButton } from '@/config';

const { tooltipSelector, preview } = ATTACHMENT_LABELS;
export const NAME_BUTTON_SELECTOR = `[data-testid^="${nameButton.prefix}"][data-testid$="${nameButton.suffix}"]`;

export function filenameOf(button: Element) {
  return button.getAttribute('data-testid')!.slice(nameButton.prefix.length, -nameButton.suffix.length);
}

/** Proton's label with "Preview" in place of the words before the file name, keeping the size after it. */
function previewLabel(text: string, filename: string) {
  const at = text.indexOf(filename);
  return `${preview} ${at < 0 ? filename : text.slice(at)}`;
}

/** Keeps Proton's labels for the files we open saying "Preview" (see config.ts). */
export function relabelAttachments(doc: Document, isHandled: (filename: string) => boolean) {
  // The tooltip shown while hovering one of our name buttons; nearby buttons have tooltips too.
  let hovered: string | null = null;
  const track = (event: Event) => {
    const button = (event.target as Element | null)?.closest?.(NAME_BUTTON_SELECTOR);
    hovered = button && isHandled(filenameOf(button)) ? filenameOf(button) : null;
    update();
  };
  doc.addEventListener('mouseover', track, true);
  doc.addEventListener('focusin', track, true);

  function update() {
    for (const button of doc.querySelectorAll(NAME_BUTTON_SELECTOR)) {
      const filename = filenameOf(button);
      if (!isHandled(filename)) continue;
      for (const attribute of ['title', 'aria-label']) {
        const current = button.getAttribute(attribute);
        if (current === null) continue;
        const label = previewLabel(current, filename);
        if (current !== label) button.setAttribute(attribute, label);
      }
    }
    if (!hovered) return;
    for (const tooltip of doc.querySelectorAll(tooltipSelector)) {
      const walker = doc.createTreeWalker(tooltip, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.nodeValue?.includes(hovered)) continue;
        const label = previewLabel(node.nodeValue, hovered);
        if (node.nodeValue !== label) node.nodeValue = label;
      }
    }
  }

  // Our own edits trigger the observer again, but then find nothing left to change.
  new MutationObserver(update).observe(doc.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['title', 'aria-label', 'hidden'],
  });
  update();
}
