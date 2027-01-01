import { h } from '@/lib/dom';

/** Tabs and the current tab's panel, with the roles screen readers expect and arrow keys between tabs. */
export function renderTabs<T extends string>(tabs: [T, string][], current: T, select: (tab: T) => void, panel: Node) {
  const list = h(
    'div',
    { class: 'tabs', role: 'tablist' },
    ...tabs.map(([id, label]) =>
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: id === current ? 'active' : '',
          'aria-selected': String(id === current),
          // Tab moves past the tabs in one step; arrow keys move between them.
          tabindex: id === current ? '0' : '-1',
          'data-focus': 'tab',
          onclick: () => select(id),
        },
        label,
      ),
    ),
  );
  list.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const i = tabs.findIndex(([id]) => id === current);
    select(tabs[(i + step + tabs.length) % tabs.length]![0]);
  });
  const label = tabs.find(([id]) => id === current)![1];
  return [list, h('div', { role: 'tabpanel', 'aria-label': label }, panel)];
}
