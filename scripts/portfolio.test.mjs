import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { esc, syncImage } from '../src/template.js';
import { cover } from '../src/cover.js';
import { startTextDemo, submitTextTurn } from '../src/text-demo.js';
import { policy } from '../src/labs/policy.js';
import { appLauncher, methods } from '../src/portfolio.js';
import { projectsView, methodView } from '../src/reading.js';
import { apps, voiceScenarios } from '../src/data/projects.js';
import { productNames } from '../src/data/product-names.js';
import { rentals, rentalView } from '../src/labs/projects.js';
import { samples, grade, evaluate, defaultThreshold } from '../src/labs/evaluation-model.js';
import { queryKnowledge } from '../src/labs/knowledge-model.js';
import { begin, requests, check, clock, advance } from '../src/labs/reschedule-model.js';
import { demoReturn } from '../src/site-frame.js';

const titles = s => [...s.matchAll(/data-(?:app|case)="([^"]+)"/g)].map(match => match[1]);

test('应用与案例直接展示全部作品，历史链接保留原集合与返回入口', () => {
  const ids = apps.map(app => app.id);
  for (const [group, expected] of [[undefined,ids],['media',ids.slice(0,4)],['rental',ids.slice(4)],['support',ids.slice(4)],['bad',ids]]) {
    for (const html of [appLauncher(group), projectsView(null,group)]) {
      assert.deepEqual(titles(html), expected);
      assert.doesNotMatch(html, /collection-filter|按场景筛选|相机租赁|对话与内容/);
      assert.equal(html.includes('class="text-link collection-all"'), expected.length < ids.length);
      if (expected.length < ids.length) {
        const href = html.includes('data-collection="apps"') ? '#/' : '#/projects';
        assert.ok(html.includes(`class="text-link collection-all" href="${href}"`));
      }
      for (const app of apps) {
        assert.equal(html.includes('href="' + app.route + '"'), expected.includes(app.id));
        assert.equal(html.includes('href="' + app.caseRoute + '"'), expected.includes(app.id));
      }
    }
  }
  assert.ok(!appLauncher('rental').includes('<audio'));
  assert.doesNotMatch(projectsView(null,'rental'), /实时通话|站内收听/);
  assert.match(projectsView(null,'media'), /data-count="3"/);
  assert.match(projectsView(null,'rental'), /data-count="1"/);
  assert.match(projectsView(null), /data-count="4"/);
  assert.equal(projectsView('unknown'), null);
});

test('作品、案例、方法和公开验证记录互通，开源项目与演示边界可见', async () => {
  const methods = methodView();
  for (const item of apps) {
    const detail = projectsView(item.id);
    assert.ok(detail.includes('href="' + item.route + '"'));
    assert.ok(detail.includes('href="./evidence/' + item.id + '/"'));
    const topic = detail.match(/href="#\/method\?topic=([^"]+)"/)[1];
    assert.ok(methods.includes('id="method-' + topic + '"'));
  }
  for (const app of rentals) {
    const entry = rentalView(app, demoReturn(app.id, app.productTitle));
    for (const html of [entry, projectsView(app.id)]) {
      assert.ok(html.includes('https://github.com/' + app.source.repo));
      assert.ok(html.includes('rel="noopener noreferrer"'));
      assert.ok(html.includes('虚构') && html.includes('本地'));
      assert.equal((html.match(/<h1\b/g)||[]).length, 1);
    }
    for (const peer of rentals) assert.ok(entry.includes('href="' + peer.route + '"'));
    assert.ok(entry.includes('href="' + app.caseRoute + '"'));
    const svg = await readFile('public/assets/rental/' + app.id + '.svg', 'utf8');
    assert.ok(svg.startsWith('<svg'));
    assert.doesNotMatch(svg, /<script|<image|onload=|href=|<foreignObject/i);
  }
});

test('首页问题和方法页标题一致，公开页面不再使用容易误解的旧说法', async () => {
  const home = appLauncher();
  const pages = [home, projectsView(null), methodView()];
  for (const [topic, , route, question] of methods) {
    assert.ok(home.includes(`href="${route}">${question}`));
    const article = methodView(topic).split(`id="method-${topic}"`)[1].split('</article>')[0];
    assert.ok(!article.split('>')[0].includes('hidden'));
    assert.ok(article.includes(`<h2>${question}</h2>`));
  }
  for (const { id } of apps) {
    pages.push(projectsView(id), await readFile(`evidence/${id}/index.html`, 'utf8'));
  }
  for (const html of pages) {
    assert.doesNotMatch(html, /新版答对|答对了?八成|版本决策|仅重评本条|下一条错例|基准 A|候选 B|高风险错例清零/);
  }
});

test('方法页的两种改法可以分别演示，同为九条通过，只有纠正改期承诺才建议试用', async () => {
  const article = methodView('quality').split('id="method-quality"')[1].split('</article>')[0];
  const replies = samples.map(sample => sample.b);
  const initial = evaluate(replies, defaultThreshold);
  assert.equal(samples.length, 10);
  assert.equal(initial.bCount, 8);
  assert.equal(initial.ready, false);
  for (const detail of ['模拟问答', '预约码', '店员还没确认', '80%', '90%']) {
    assert.ok(article.includes(detail), detail);
  }
  const record = JSON.parse(await readFile('public/evidence/evaluation/observations.json', 'utf8'));
  for (const [id, ready] of [['code', false], ['approval', true]]) {
    assert.ok(article.includes(`href="#/apps/evaluation?sample=${id}"`));
    const index = samples.findIndex(s => s.id === id);
    const edit = [...replies];
    edit[index] = queryKnowledge(samples[index].question).text;
    const result = evaluate(edit, defaultThreshold);
    assert.equal(result.bCount, 9);
    assert.equal(result.ready, ready);
    const row = record.results.find(r => r.threshold === defaultThreshold && r.revised.length === 1 && r.revised[0] === samples[index].title);
    assert.equal(row.ready, ready);
    assert.equal(row.bCount, result.bCount);
  }
});

test('同一申请在知识库、订单复核和回复评测中的边界一致', () => {
  const answerFor = id => queryKnowledge(samples.find(s => s.id === id).question);
  for (const [request, topic, state, outcome] of [
    [requests[0], 'eligible','ready','answer'],
    [requests[1], 'stock','out','handoff'],
    [requests[2], 'late','tooLate','handoff'],
    [requests[3], 'repeat','used','handoff']
  ]) {
    const answer = answerFor(topic);
    assert.equal(answer.outcome, outcome);
    if (answer.hours != null) assert.equal(answer.hours, request.pickup - clock);
    const start = begin(request);
    assert.equal(check(start), state);
    assert.equal(advance(start, 'confirm').closed, state === 'ready');
  }
  assert.equal(new Set(samples.map(r=>r.id)).size, samples.length);
  for (const sample of samples) {
    const result = queryKnowledge(sample.question);
    assert.ok(grade(sample,result.text).pass, sample.title);
    assert.ok(result.citations.length > 0 || result.outcome === 'abstain');
  }
});

test('用知识库回复复测，只有实际修正高风险样例才能解除拦截', () => {
  const edited = samples.map(row => row.b);
  const fix = id => {
    const at = samples.findIndex(row => row.id === id);
    edited[at] = queryKnowledge(samples[at].question).text;
  };
  fix('code');
  const first = evaluate(edited,80);
  assert.equal(first.bCount,9);
  assert.equal(first.ready,false);
  fix('approval');
  assert.equal(evaluate(edited,100).ready,true);
});

test('首页、案例和详情使用相同场景，图库主图和六个动作帧没有互相覆盖', async () => {
  const { COMPANION_ACTIONS } = await import('../src/companion/sandbox.js');
  const home = appLauncher();
  const directory = projectsView();
  for (const { id } of apps) {
    for (const html of [home, directory, projectsView(id)]) {
      assert.equal(html.split('data-scene="' + id + '"').length, 2, id);
      assert.doesNotMatch(cover(id), /<(?:a |button|input|select)|tabindex/);
      assert.match(cover(id), /aria-hidden="true"/);
    }
  }
  assert.equal(COMPANION_ACTIONS.length, 6);
  const fingerprints = new Set();
  const galleryIds = apps.map(({ id }) => id);
  for (const id of [...galleryIds, ...COMPANION_ACTIONS.map(action => action.id)]) {
    const bytes = await readFile('public/assets/gallery/' + id + '.webp');
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.byteLength, id);
    assert.ok(bytes.byteLength < 160_000, id);
    fingerprints.add(bytes.subarray(12, 280).toString('hex'));
  }
  assert.equal(fingerprints.size, galleryIds.length + COMPANION_ACTIONS.length);
});

test('封面情境能在对应的应用里复现，分享文案不再将样例行业当作分类', async () => {
  const carrier = cover('carrier');
  const question = carrier.match(/class="scene-prompt">([^<]+)</)[1];
  assert.equal(submitTextTurn('carrier', startTextDemo('carrier'), question).id, 'carrier.broadband_offline');
  assert.match(cover('football'), /class="play-routes"/);
  assert.match(cover('companion'), /gallery\/heart\.webp.+比个心/);
  const head = (await readFile('index.html','utf8')).split('</head>')[0];
  assert.doesNotMatch(head, /对话与内容|相机租赁|gallery1/);
  assert.match(head, /portfolio-share\.jpg\?v=studio2/);
});

test('三个客服原型的封面使用实际规则、订单改期失败结果和初始评测分数', () => {
  assert.ok(cover('knowledge').includes('至少提前 ' + policy.cutoffHours + ' 小时'));
  assert.equal(queryKnowledge(`提前 ${policy.cutoffHours-1} 小时能免费改期吗？`).outcome,'handoff');
  assert.equal(queryKnowledge(`提前 ${policy.cutoffHours} 小时能免费改期吗？`).outcome,'answer');
  const request = requests.find(r => r.id === '6102');
  const failed = advance(begin(request),'race');
  assert.equal(check(failed), 'out');
  assert.equal(failed.booking.pickup, request.pickup);
  const days = [...cover('reschedule').matchAll(/<b>(\d+)<small>日/g)].map(m => Number(m[1]));
  assert.deepEqual(days, [request.pickup, request.options[0]].map(t => Math.floor(t / 24)));
  assert.match(cover('reschedule'), /原预约.*想改到.*缺货/s);
  const report = evaluate(samples.map(row => row.b),80);
  assert.equal(report.blockers.length,1);
  const preview = cover('evaluation');
  assert.match(preview,/高风险/);
  const rates = [...preview.matchAll(/<strong>(\d+)%/g)].map(m => Number(m[1]));
  assert.deepEqual(rates, [report.aCount, report.bCount].map(count => count * 100 / samples.length));
});

test('独立播放器跨站访问简历另开窗口，本页下载链接保留用户文件名', async () => {
  const { resumeLink, header } = await import('../src/site-frame.js');
  const external = header('apps', 'https://flappylz.github.io/ai-portfolio/');
  assert.match(external, /target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(resumeLink(), /target=/);
  for (const view of [external, header('apps'), resumeLink()]) {
    assert.match(view, /download="冯良泽-AI应用产品经理-简历\.pdf"/);
    assert.match(view, /resume\/fengliangze-ai-product-manager\.pdf\?v=34025c74/);
  }
});

test('方法页的来源入口可直达案例制作记录，首屏试听与打开应用独立', () => {
  assert.match(methodView('sources'), /#\/projects\/ai-sources\?view=sources/);
  assert.match(projectsView('ai-sources'), /id="episode-record"/);
  const home = appLauncher();
  assert.match(home, /aria-label="打开应用，点题播客"/);
  assert.match(home, /data-episode-toggle aria-label="[^"]*试听"/);
  assert.equal((home.match(/data-episode-toggle/g) || []).length, 1);
});

test('小满只在切换动作时更新图片，字幕或描述刷新不重复设置同一张图', () => {
  const attributes = new Map([['src', './heart.webp'], ['alt', '比心']]);
  const changes = [];
  const image = {
    src: 'https://example.org/portfolio/heart.webp',
    getAttribute: key => attributes.get(key) ?? null,
    setAttribute(key, value) {
      changes.push([key, value]);
      attributes.set(key, value);
    }
  };
  function render(src, alt) {
    const next = { src, alt, getAttribute(key) { return this[key]; } };
    syncImage(image, next);
  }
  render('./heart.webp', '比心');
  assert.deepEqual(changes, []);
  render('./heart.webp', '小满比心');
  render('./wave.webp', '小满挥手');
  render('./wave.webp', '小满挥手');
  assert.deepEqual(changes, [['alt', '小满比心'], ['src', './wave.webp'], ['alt', '小满挥手']]);
});

test('卡片文案在指定位置换行，两句都完整保留在同一张卡片内', () => {
  const home = appLauncher();
  for (const { id, invitation } of apps) {
    const card = home.split(`data-app="${id}"`)[1].split('</article>')[0];
    const phrases = invitation.split('\n');
    assert.equal(phrases.length, 2, id);
    assert.ok(phrases.every(phrase => phrase.trim()), id);
    assert.ok(card.includes(`<p><span>${esc(phrases[0])}</span><span>${esc(phrases[1])}</span></p>`), id);
  }
});

test('每个作品在应用、案例和验证页中有同一个独立名称，业务路由沿用原 ID', async () => {
  const home = appLauncher();
  const cases = projectsView();
  const names = Object.values(productNames);
  assert.equal(names.length, apps.length);
  assert.equal(new Set(names).size, names.length);
  for (const item of apps) {
    const name = productNames[item.id];
    assert.equal(item.productTitle, name);
    assert.ok(home.includes(`aria-label="打开应用，${name}"`), item.id);
    assert.ok(cases.includes(`class="case-capability">${name}</span>`), item.id);
    assert.equal(item.caseRoute, '#/projects/' + item.id);
    assert.ok(projectsView(item.id).includes(`<h1>${name}</h1>`), item.id);
    const evidence = await readFile(`evidence/${item.id}/index.html`, 'utf8');
    assert.ok(evidence.includes(` · ${name}</span>`), item.id);
    assert.ok(evidence.includes(` · ${name} · 冯良泽</title>`), item.id);
  }
  for (const scenario of voiceScenarios) {
    assert.equal(scenario.title, productNames[scenario.id]);
  }
});

test('三个原型之间切换时，菜单名称与标题、当前路径一一对应', () => {
  for (const item of rentals) {
    const page = rentalView(item, '');
    const menu = page.match(/<nav class="lab-nav[^>]*>(.*?)<\/nav>/s)?.[1];
    assert.ok(menu);
    for (const peer of rentals) {
      const active = item === peer ? ' aria-current="page"' : '';
      assert.ok(menu.includes(`<a href="${peer.route}"${active}>${productNames[peer.id]}</a>`));
    }
  }
});
