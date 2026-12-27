// Produce the companion Worker UI without copying the portfolio or any episode into it.
import { podcastName } from '../src/data/product-names.js';
import { build } from 'vite';
import { copyFile, cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = path.resolve(root, 'output/standalone');
await build({
  root,
  configFile: false,
  base: '/',
  build: {
    outDir,
    emptyOutDir: true,
    copyPublicDir: false,
    cssCodeSplit: false,
    // The Worker publishes a single stylesheet. Pages can load and cache
    // the two covers independently without blocking the application shell.
    assetsInlineLimit: file => file.endsWith('.webp') ? true : undefined,
    rollupOptions: {
      input: path.resolve(root, 'src/sources/standalone.js'),
      output: {
        entryFileNames: 'app.js',
        assetFileNames: 'styles[extname]',
        banner: `/*! ${podcastName} · built from ai-portfolio/src/sources/standalone.js */`
      }
    }
  }
});
await mkdir(path.join(outDir, 'assets/fonts'), { recursive: true });
await cp(path.join(root, 'public/assets/fonts/ibm-plex'), path.join(outDir, 'assets/fonts/ibm-plex'), { recursive: true });
await copyFile(path.join(root, 'public/favicon.svg'), path.join(outDir, 'favicon.svg'));
