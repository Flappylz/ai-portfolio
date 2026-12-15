import { defineConfig } from 'vite';
import { apps } from './src/data/projects.js';

export default defineConfig({
  base: './',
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
