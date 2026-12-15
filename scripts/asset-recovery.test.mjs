import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/asset-recovery.js', import.meta.url), 'utf8');

function start(href, online = true) {
  const handlers = {};
  const navigations = [];
  const notices = [];
  const location = { href, origin: new URL(href).origin, replace: target => navigations.push(target) };
  const history = { replaceState: (_, __, address) => { location.href = address; } };
  const document = {
    body: { prepend: element => notices.push(element) },
    createElement: () => ({ style: {}, setAttribute() {}, append(el) { this.child = el; }, focus() {} })
  };
  const window = { addEventListener: (name, fn) => { handlers[name] = fn; } };
  runInNewContext(source, { URL, window, document, location, history, navigator: { onLine: online } });
  const fail = (path, matches = true) => handlers.error({
    target: { src: new URL(path, location.href).href, matches: () => matches }
  });
  return { location, handlers, fail, navigations, notices };
}

const target = 'https://example.org/ai-portfolio/?from=cv#/apps/ai-sources/course/03';

test('旧入口只刷新一次，完整保留原查询和子页面，重试仍失败则提供手动恢复', () => {
  const first = start(target);
  first.fail('./assets/old.js');
  first.fail('./assets/old.css');
  assert.equal(first.navigations.length, 1);
  const retry = new URL(first.navigations[0]);
  assert.equal(retry.hash, '#/apps/ai-sources/course/03');
  assert.ok(retry.searchParams.has('_portfolio_retry'));
  const second = start(retry.href);
  assert.equal(second.location.href, target);
  second.fail('./assets/old.js');
  second.handlers['vite:preloadError']();
  assert.equal(second.navigations.length, 0);
  assert.equal(second.notices.length, 1);
  second.notices[0].child.onclick();
  assert.equal(second.navigations.length, 1);
});

test('页面已切换路由后，延迟加载的模块失败时保留当前路由', () => {
  const page = start(target);
  page.location.href = target.split('#')[0] + '#/apps/ai-sources/daily/2026-12-15?view=transcript';
  page.handlers['vite:preloadError']();
  assert.equal(new URL(page.navigations[0]).hash, '#/apps/ai-sources/daily/2026-12-15?view=transcript');
});

test('网络断开、普通图片或外站资源失败不自动刷新', () => {
  const page = start(target);
  page.fail('./assets/portrait.webp', false);
  page.fail('https://example.net/assets/vendor.js');
  page.fail('./favicon.svg');
  page.handlers.error({ target: {} });
  assert.equal(page.navigations.length, 0);
  assert.equal(page.notices.length, 0);
  const offline = start(target, false);
  offline.fail('./assets/old.css');
  assert.equal(offline.navigations.length, 0);
  assert.equal(offline.notices.length, 1);
});
