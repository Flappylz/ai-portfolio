import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { apps } from '../src/data/projects.js';

// The live pages include copied files from public/ as well as Vite entry points.
// Check both so a retired record or cover cannot silently reappear in a release.
export async function checkCatalog(root) {
  const ids = apps.map(item => item.id);
  const records = await readdir(join(root, 'evidence'));
  assert.deepEqual(records.sort(), [...ids, 'builder'].sort());
  const home = await readFile(join(root, 'index.html'), 'utf8');
  assert.ok(home.includes('<template id="entry-view">'), 'Home must be visible while the entry module loads');
  assert.equal((home.match(/class="work-tile"/g) || []).length, ids.length);
  for (const id of ids) {
    const detail = await readFile(join(root, 'evidence', id, 'index.html'), 'utf8');
    assert.ok(home.includes('href="./evidence/' + id + '/"'), 'Missing static fallback for ' + id);
    assert.ok(detail.includes('href="../../#/projects/' + id + '"'), 'No return link for ' + id);
  }
  const missing = await readFile(join(root, '404.html'), 'utf8');
  assert.ok(missing.includes('<base href="/">'));
  assert.ok(missing.includes('href="#/">查看全部作品</a>'));
  assert.doesNotMatch(missing, /href="#\/(?:apps|projects)"|全部案例|全部应用/);
  assert.ok(missing.includes('class="site-header portfolio-header"'));
  const staleName = /(?:^|\/)(?:carrier|knowledge|reschedule|evaluation|rental)(?:[./-]|$)/i;
  const staleText = /小满|宽带听诊室|问答有据|改期预演|客服考场|相机租赁|七个(?:应用|作品|案例|项目)|(?:apps|projects|gallery|evidence)\/(?:knowledge|reschedule|evaluation)|[?&]group=|[?&]topic=(?:approval|quality)|data-lab-host|lab-board|lab-attribution/i;
  const files = await readdir(root, { recursive: true, withFileTypes: true });
  const output = new Set(files.filter(entry => entry.isFile()).map(entry =>
    relative(root, join(entry.parentPath, entry.name)).split(sep).join('/')
  ));
  for (const entry of await readdir('public', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const source = join(entry.parentPath, entry.name);
    const built = join(root, relative('public', source));
    assert.ok((await readFile(source)).equals(await readFile(built)), 'Changed public asset ' + source);
  }
  for (const file of files) {
    const path = join(file.parentPath, file.name);
    assert.doesNotMatch(relative(root, path), staleName);
    if (file.isFile() && /\.(?:css|html|js|json|svg|xml|txt)$/.test(file.name)) {
      const body = await readFile(path, 'utf8');
      assert.doesNotMatch(body, /(?:\b\d{5,12}@qq\.com|\b[\w-]+\.\d{5,12}\.workers\.dev|flappylz\.github\.io\/ai-portfolio)/i,
        'Private or retired address in ' + path);
      if (file.name.endsWith('.html')) {
        assert.doesNotMatch(body, /<link\b[^>]*\brel="stylesheet"/, 'Blocking stylesheet in ' + path);
        assert.match(body, /<style data-css="\/assets\//, 'No first paint styles in ' + path);
        for (const [, address] of body.matchAll(/url\(["']?(\/[^)"']+)/g)) {
          assert.ok(output.has(address.slice(1)), 'Missing inline style resource ' + address);
        }
        checkLinks(path, body, root, output);
      }
      assert.ok(!staleText.test(body), 'Retired content in ' + path);
    }
  }
  console.log('Verified ' + ids.length + ' published cases and all generated assets.');
}

const location = new URL('https://fengliangze.pages.dev/');
function checkLinks(file, html, root, output) {
  const base = new URL(html.match(/<base href="([^"]+)"/)?.[1] || relative(root, file).split(sep).join('/'), location);
  for (const [, link] of html.matchAll(/<(?:a|script|link|img)\b[^>]*?\s(?:href|src)="([^"]+)"/g)) {
    const target = new URL(link, base);
    if (target.origin !== location.origin) continue;
    assert.ok(target.pathname.startsWith(location.pathname), 'Link outside the Pages base in ' + file + ': ' + link);
    const key = target.pathname.slice(location.pathname.length);
    const asset = !key || key.endsWith('/') ? key + 'index.html' : key;
    assert.ok(output.has(asset), 'Missing ' + asset + ' linked from ' + file);
  }
}
