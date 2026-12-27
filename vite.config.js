import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { checkCatalog } from './scripts/check-catalog.mjs';
import { apps, course } from './src/data/projects.js';
import { footer, header, resumeLink } from './src/site-frame.js';

const recovery = readFileSync(new URL('./src/asset-recovery.js', import.meta.url), 'utf8');
const records = apps.map(({ id, productTitle }) =>
  `<a class="text-link" href="./evidence/${id}/">${productTitle} →</a>`
).join('');

const sourceDev = process.env.SOURCES_DEV_ORIGIN || 'https://fengliangze.pages.dev';
// Use the same relative endpoints in dev, preview and Pages. A visitor's
// browser never needs credentials or account-specific Worker hostnames.
const apiProxy = {
  '^/(?:api/(?:overview|podcast(?:/quota)?)(?:$|[?])|digest/|assets/podcast/|bank/intent$|voice(?:-backup)?/api/)': {
    target: sourceDev,
    changeOrigin: true,
    ws: true,
    bypass(req) {
      const { host, origin } = req.headers;
      if (!/^(?:127\.0\.0\.1|localhost):\d+$/.test(host)) return false;
      const crossSite = ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']);
      if (crossSite || (origin ? origin !== 'http://' + host : !['GET', 'HEAD'].includes(req.method))) return false;
      req.headers.origin = new URL(sourceDev).origin;
      delete req.headers.cookie;
      delete req.headers.authorization;
    },
    configure(proxy) {
      proxy.on('proxyReqWs', (outgoing, incoming) => {
        const { host, origin } = incoming.headers;
        if (!/^(?:127\.0\.0\.1|localhost):\d+$/.test(host) || origin !== 'http://' + host) return outgoing.destroy();
        outgoing.setHeader('origin', new URL(sourceDev).origin);
        outgoing.removeHeader('cookie');
        outgoing.removeHeader('authorization');
      });
    },
  }
};
export default defineConfig({
  base: './',
  plugins: [{
    name: 'portfolio-entry',
    writeBundle({ dir }) { return checkCatalog(dir); },
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        // Pages serves 404.html at the missing URL, often deep under /evidence/.
        // Resolve its links and stylesheet against the published site root.
        if (context.path === '/404.html') {
          return html.replace('<!-- site-base -->', '<base href="/">')
            .replace('<!-- site-header -->', () => header('missing'))
            .replace('<!-- site-footer -->', () => footer());
        }
        const page = html
          .replace('<!-- app-records -->', () => records)
          .replace('<!-- resume-link -->', () => resumeLink());
        if (context.server) return page;
        return page.replace('</head>', () => `<script>${recovery}</script>\n  </head>`);
      }
    }
  }],
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
  build: {
    rollupOptions: {
      input: ['index.html', '404.html', 'podcast/index.html', ...[...apps, course].map(({ id }) => `evidence/${id}/index.html`)],
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/livekit-client/')) return 'livekit';
        }
      }
    }
  }
});
