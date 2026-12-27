import { posix } from 'node:path';

// A stalled stylesheet blocks the first paint AND the first deferred module.
// Embed only the styles Vite links in each entry. Lazy routes keep their own
// stylesheets. A CSS URL used to resolve from /assets, including on deep URLs.
export function entryStyles(html, file, bundle) {
  return html.replace(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g, (_, href) => {
    const path = posix.resolve('/', posix.dirname(file), href).slice(1);
    const asset = bundle[path];
    if (!path.startsWith('assets/') || !path.endsWith('.css') || asset?.type !== 'asset') {
      throw new Error('Missing first-paint stylesheet ' + path);
    }
    const css = String(asset.source).replace(/url\((["']?)(\.\.?\/[^)"']+)\1\)/g, (_url, quote, url) => {
      const absolute = posix.resolve('/', posix.dirname(path), url);
      return 'url(' + quote + absolute + quote + ')';
    });
    if (/<\/style\b/i.test(css)) throw new Error('Unexpected style terminator in ' + path);
    return '<style data-css="/' + path + '">' + css + '</style>';
  });
}
