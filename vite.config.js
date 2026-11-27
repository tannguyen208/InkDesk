import { strokeZoomPlugin } from './scripts/stroke-zoom.mjs';
import { listingBoldFontsPlugin } from './scripts/listing-bold-fonts.mjs';
import { laserDurationPlugin, LASER_DURATION_MS } from './scripts/laser-duration.mjs';
import { inkdeskBrandingPlugin } from './scripts/branding.mjs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { pinnedPropertiesPlugin } from './scripts/pinned-properties.mjs';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const sdkAdapterRevision = createHash('sha256')
  .update(
    [
      'pinned-properties.mjs',
      'branding.mjs',
      'laser-duration.mjs',
      'listing-bold-fonts.mjs',
      'stroke-zoom.mjs',
    ]
      .map((file) => readFileSync(new URL('./scripts/' + file, import.meta.url), 'utf8'))
      .join('\n'),
  )
  .digest('hex');
export default defineConfig(({ command }) => {
  const nonce = randomBytes(16).toString('base64');
  return {
    base: './',
    optimizeDeps: {
      rolldownOptions: {
        define: {
          __INKDESK_LASER_DURATION_MS__: String(LASER_DURATION_MS),
          __INKDESK_ADAPTER_REVISION__: JSON.stringify(sdkAdapterRevision),
        },
        plugins: [
          pinnedPropertiesPlugin(),
          inkdeskBrandingPlugin(),
          laserDurationPlugin(),
          listingBoldFontsPlugin(),
          strokeZoomPlugin(),
        ],
      },
    },
    html: command === 'serve' ? { cspNonce: nonce } : undefined,
    plugins: [
      {
        name: 'inkdesk-development-csp',
        apply: 'serve',
        transformIndexHtml(html) {
          return html
            .replace("script-src 'self'", `script-src 'self' 'nonce-${nonce}'`)
            .replace(
              "connect-src 'self' data: blob:",
              "connect-src 'self' data: blob: ws://127.0.0.1:*",
            );
        },
      },
      react(),
      pinnedPropertiesPlugin(),
      inkdeskBrandingPlugin(),
      laserDurationPlugin(),
      listingBoldFontsPlugin(),
      strokeZoomPlugin(),
      {
        name: 'excalidraw-offline-fonts',
        transform(code, id) {
          if (!id.includes('@excalidraw/excalidraw/dist/prod/')) return;
          // The pinned SDK always adds a CDN fallback, including during SVG font inlining.
          // Retain only the local URLs supplied by EXCALIDRAW_ASSET_PATH.
          const output = code.replace(
            /return (\w+)\.push\(new URL\((\w+),\w+\.ASSETS_FALLBACK_URL\)\),\1/g,
            'return $1',
          );
          if (output !== code) return { code: output, map: null };
        },
      },
    ],
    build: { chunkSizeWarningLimit: 6000 },
  };
});
