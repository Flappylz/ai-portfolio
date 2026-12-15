import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { apps } from './src/data/projects.js';
import { resumeLink } from './src/site-frame.js';

const recovery = readFileSync(new URL('./src/asset-recovery.js', import.meta.url), 'utf8');
const records = apps.map(({ id, productTitle }) =>
  `<a class="text-link" href="./evidence/${id}/">${productTitle} →</a>`
).join('');

export default defineConfig({
  base: './',
  plugins: [{
    name: 'portfolio-entry',
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        const page = html
          .replace('<!-- app-records -->', () => records)
          .replace('<!-- resume-link -->', () => resumeLink());
        if (context.server) return page;
        return page.replace('</head>', () => `<script>${recovery}</script>\n  </head>`);
      }
    }
  }],
  server: {
    // During development read the same public library without expanding production CORS.
    proxy: {
      '^/listen-data/(api/overview|digest/|learning/)': {
        target: process.env.SOURCES_DEV_ORIGIN || 'https://ai-big-bang.760871196.workers.dev',
        changeOrigin: true,
        rewrite: path => path.slice('/listen-data'.length)
      }
    }
  },
  build: {
    rollupOptions: {
      input: ['index.html', ...apps.map(({ id }) => `evidence/${id}/index.html`)],
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/livekit-client/')) return 'livekit';
        }
      }
    }
  }
});
