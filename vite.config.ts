import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const noticeFile = 'THIRD-PARTY-NOTICES.md';

export default defineConfig({
  base: './',
  appType: 'mpa',
  build: {
    license: { fileName: noticeFile },
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'json-schema',
              test: /node_modules[\\/]@cfworker[\\/]json-schema[\\/]/,
            },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    {
      name: 'blueprint-static-distribution',
      apply: 'build',
      generateBundle: {
        order: 'post',
        handler(_options, bundle) {
          this.emitFile({
            type: 'asset',
            fileName: 'LICENSE',
            source: readFileSync(new URL('./LICENSE', import.meta.url), 'utf8'),
          });
          const notices = bundle[noticeFile];
          if (notices?.type !== 'asset' || typeof notices.source !== 'string')
            this.error('The generated third-party notices are missing.');

          // The cfworker package omits its upstream licence. Vite emits its own
          // module-preload helper outside the scanned package modules.
          const cfworkerLicence = readFileSync(
            new URL('./licences/cfworker.txt', import.meta.url),
            'utf8',
          ).trim();
          const viteLicence = readFileSync(
            new URL('./LICENSE.md', import.meta.resolve('vite/package.json')),
            'utf8',
          )
            .split('\n# Licenses of bundled dependencies')[0]
            ?.trim();
          if (!viteLicence) this.error('The Vite runtime notice is missing.');
          notices.source +=
            '\n## @cfworker/json-schema upstream licence\n\n' +
            cfworkerLicence +
            '\n\n## Vite module-preload runtime\n\n' +
            viteLicence.replace(/^# Vite core license\s*/, '') +
            '\n';
        },
      },
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: [
              "default-src 'none'",
              "script-src 'self'",
              "style-src 'self'",
              "img-src 'self'",
              "base-uri 'none'",
              "form-action 'none'",
            ].join('; '),
          },
          injectTo: 'head-prepend',
        },
      ],
    },
  ],
});
