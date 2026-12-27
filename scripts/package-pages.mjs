import assert from 'node:assert/strict';
import { copyFile, cp, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const legacy = process.argv[2] === 'legacy';
const target = join(root, 'output', legacy ? 'legacy' : 'pages');
const files = (await readdir(dist, { recursive: true, withFileTypes: true })).filter(file => file.isFile());
assert.ok(files.length > 10 && files.some(file => file.name === 'index.html'));
for (const file of files) {
  const { size } = await stat(join(file.parentPath, file.name));
  assert.ok(size <= 25 * 1024 * 1024, 'Oversize asset ' + file.name);
  assert.ok(!file.name.startsWith('.') && !file.name.endsWith('.map'), 'Unexpected file ' + file.name);
}
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
if (!legacy) {
  await cp(dist, target, { recursive: true });
  for (const name of ['_worker.js', '_headers', '_routes.json']) {
    await copyFile(join(root, 'runtime/pages', name), join(target, name));
  }
  console.log('Cloudflare Pages package ready.', files.length, 'assets');
} else {
  // Keep printed links, saved hash routes and old direct file downloads
  // working without serving a second app or publishing the edge module.
  await cp(join(root, 'public'), target, { recursive: true });
  for (const file of files.filter(f => f.name.endsWith('.html'))) {
    const name = join(file.parentPath, file.name).slice(dist.length + 1);
    const dest = join(target, name);
    const canonical = 'https://fengliangze.pages.dev/' + name.replace(/(?:index|404)\.html$/, '');
    await mkdir(file.parentPath.replace(dist, target), { recursive: true });
    await writeFile(dest, `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,follow">
  <meta name="referrer" content="no-referrer">
  <title>冯良泽 · AI 应用作品集</title>
  <link rel="canonical" href="${canonical}">
  <script>
    const target = new URL('https://fengliangze.pages.dev/');
    const path = location.pathname.replace(/^\\/ai-portfolio(?:\\/|$)/, '/');
    target.pathname = path.replace(/^\\/+/, '/').replace(/\\/index\\.html$/, '/');
    target.search = location.search;
    target.hash = location.hash;
    location.replace(target.href);
  </script>
  <noscript><meta http-equiv="refresh" content="0; url=${canonical}"></noscript>
</head>
<body><p>作品集已迁至 <a href="${canonical}">fengliangze.pages.dev</a>。</p></body>
</html>\n`);
  }
  console.log('Legacy Pages entry points and static downloads ready.');
}
