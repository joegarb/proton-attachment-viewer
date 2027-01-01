import { vi } from 'vitest';

// Outside an extension there's no browser.i18n, so read the English messages directly.
vi.mock('#i18n', async () => {
  const { parseYAML } = await import('confbox');
  const { default: yaml } = await import('@/locales/en.yml?raw');
  const messages = flatten(parseYAML<Record<string, unknown>>(yaml));
  return {
    i18n: {
      t: (key: string, named: Record<string, string> = {}) => messages[key]!.replace(/\{(\w+)\}/g, (_: string, name: string) => named[name]!),
    },
  };
});

function flatten(tree: Record<string, unknown>, prefix = ''): Record<string, string> {
  return Object.assign(
    {},
    ...Object.entries(tree).map(([key, value]) =>
      typeof value === 'string' ? { [prefix + key]: value } : flatten(value as Record<string, unknown>, `${prefix}${key}.`),
    ),
  );
}
