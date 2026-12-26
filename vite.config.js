import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { checkCatalog } from './scripts/check-catalog.mjs';
import { apps, course } from './src/data/projects.js';
import { footer, header, resumeLink } from './src/site-frame.js';

const recovery = readFileSync(new URL('./src/asset-recovery.js', import.meta.url), 'utf8');
const records = apps.map(({ id, productTitle }) =>
  `<a class="text-link" href="./evidence/${id}/">${productTitle} →</a>`
).join('');

const sourceDev = process.env.SOURCES_DEV_ORIGIN || 'https://ai-big-bang.760871196.workers.dev';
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
          return html.replace('<!-- site-base -->', context.server ? '<base href="/">' : '<base href="/ai-portfolio/">')
            .replace('<!-- site-header -->', () => header('projects'))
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
  server: {
    // For local generation forward only same-origin POSTs from the loopback Vite server.
    proxy: {
      '^/listen-data/api/podcast$': {
        target: sourceDev,
        changeOrigin: true,
        rewrite: () => '/api/podcast',
        bypass(req) {
          const { host, origin } = req.headers;
          if (req.method !== 'POST' || !/^(?:127\.0\.0\.1|localhost):\d+$/.test(host) || origin !== 'http://' + host) return false;
          req.headers.origin = new URL(sourceDev).origin;
          delete req.headers.cookie;
          delete req.headers.authorization;
        }
      },
      '^/listen-data/(api/overview|digest/|learning/|assets/podcast/)': {
        target: sourceDev,
        changeOrigin: true,
        rewrite: path => path.slice('/listen-data'.length)
      }
    }
  },
  build: {
    rollupOptions: {
      input: ['index.html', '404.html', ...[...apps, course].map(({ id }) => `evidence/${id}/index.html`)],
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/livekit-client/')) return 'livekit';
        }
      }
    }
  }
});
