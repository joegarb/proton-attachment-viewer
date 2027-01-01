import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

const alias = {
  '@': fileURLToPath(new URL('.', import.meta.url)),
  // Set by @wxt-dev/i18n's WXT module, which the browser tests run without.
  '#i18n': fileURLToPath(new URL('.wxt/i18n/index.ts', import.meta.url)),
};

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [WxtVitest()],
        test: {
          name: 'unit',
          environment: 'jsdom',
          setupFiles: ['tests/i18n-setup.ts'],
          include: ['tests/**/*.test.ts'],
          exclude: ['tests/**/*.browser.test.ts', 'tests/**/*.extension.test.ts'],
        },
      },
      {
        // For what jsdom gets wrong, such as parsing stylesheets. WXT's plugin only works in Node.
        resolve: { alias },
        test: {
          name: 'browser',
          include: ['tests/**/*.browser.test.ts'],
          setupFiles: ['tests/i18n-setup.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'firefox' }, { browser: 'chromium' }],
          },
        },
      },
      {
        // The built extension in Chromium. Run with npm run test:extension, which builds it first.
        resolve: { alias },
        test: { name: 'extension', environment: 'node', include: ['tests/**/*.extension.test.ts'], testTimeout: 20_000 },
      },
    ],
  },
});
