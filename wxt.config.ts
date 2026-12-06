import { resolve } from 'node:path';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import { defineConfig } from 'wxt';

export default defineConfig({
  vite: () => ({
    // The .msg libraries import Node's buffer and stream modules. Globals stay off so
    // nothing is added to Proton's page.
    plugins: [
      nodePolyfills({
        include: ['buffer', 'stream', 'events', 'string_decoder'],
        globals: { Buffer: false, global: false, process: false },
      }),
    ],
    resolve: { alias: { 'iconv-lite': resolve(import.meta.dirname, 'lib/iconv-lite-stub.ts') } },
  }),
  manifest: ({ browser }) => ({
    name: 'Extended Attachment Viewer for Proton Mail',
    description: "Previews attachment file types Proton Mail can't natively preview, such as emails (.eml, .msg), seamlessly inside Proton.",
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'proton-attachment-viewer@joegarb.github.io',
          strict_min_version: '142.0',
          data_collection_permissions: { required: ['none'] },
        },
      },
    }),
  }),
});
