export type Child = Node | string | null | undefined | false;

/** Small element builder. Attributes are set with setAttribute, `on*` keys add listeners. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false || value === null) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value as EventListener);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  el.append(...children.filter(present));
  return el;
}

const present = (c: Child): c is Node | string => c !== null && c !== undefined && c !== false;

/**
 * Replaces root's children. If keyboard focus was inside root, it moves to the new element with
 * the same data-focus key, skipping ones taken out of the tab order, or else to the nearest
 * focusable ancestor, so keyboard users don't lose their place when a view redraws.
 */
export function redraw(root: HTMLElement, children: Child[], { keepFocus = true } = {}) {
  const active = (root.getRootNode() as Document | ShadowRoot).activeElement;
  const hadFocus = active !== null && root.contains(active);
  const key = keepFocus && active?.getAttribute('data-focus');
  root.replaceChildren(...children.filter(present));
  if (!hadFocus) return;
  const next = key && root.querySelector<HTMLElement>(`[data-focus="${CSS.escape(key)}"]:not([tabindex="-1"])`);
  (next || root.closest<HTMLElement>('[tabindex]'))?.focus();
}
