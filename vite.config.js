import { defineConfig } from 'vite';
import { apps } from './src/data/projects.js';

export default defineConfig({
  base: './',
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
