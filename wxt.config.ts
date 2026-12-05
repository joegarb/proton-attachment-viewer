import { defineConfig } from 'wxt';

export default defineConfig({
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
