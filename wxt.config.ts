import { resolve } from 'node:path';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import { defineConfig } from 'wxt';
import { SITE_MATCHES } from './config';

export default defineConfig({
  // MV3 on Firefox too, so the download hook can run in Proton's own JavaScript (`world: "MAIN"`).
  manifestVersion: 3,
  vite: () => ({
    // The .msg libraries import Node's buffer and stream modules. Globals stay off:
    // read-msg.ts sets the one it needs.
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
    host_permissions: SITE_MATCHES,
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
