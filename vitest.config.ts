import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [WxtVitest()],
        test: { name: 'unit', environment: 'jsdom', include: ['tests/**/*.test.ts'], exclude: ['tests/**/*.browser.test.ts'] },
      },
      {
        // For what jsdom gets wrong, such as parsing stylesheets. WXT's plugin only works in Node.
        resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
        test: {
          name: 'browser',
          include: ['tests/**/*.browser.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            // Headless Chrome is unreliable on some Macs, so only CI runs it.
            instances: [{ browser: 'firefox' }, ...(process.env.CI ? [{ browser: 'chromium' as const }] : [])],
          },
        },
      },
    ],
  },
});
