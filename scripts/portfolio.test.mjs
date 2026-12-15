import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { appLauncher } from '../src/portfolio.js';
import { projectsView, methodView } from '../src/reading.js';
import { apps } from '../src/data/projects.js';
import { rentals, rentalView } from '../src/labs/projects.js';
import { samples, grade, evaluate } from '../src/labs/evaluation-model.js';
import { queryKnowledge } from '../src/labs/knowledge-model.js';
import { begin, requests, check, clock, advance } from '../src/labs/reschedule-model.js';
import { demoReturn } from '../src/site-frame.js';

const titles = s => [...s.matchAll(/data-(?:app|case)="([^"]+)"/g)].map(match => match[1]);

test('应用和案例使用同一顺序，三个筛选和未知参数都保留正确入口', () => {
  const ids = apps.map(app => app.id);
  for (const [group, expected] of [[undefined,ids],['media',ids.slice(0,4)],['rental',ids.slice(4)],['bad',ids]]) {
    for (const html of [appLauncher(group), projectsView(null,group)]) {
      assert.deepEqual(titles(html), expected);
      assert.equal((html.match(/aria-current="page"/g)||[]).length, 1);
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

test('首页和案例采用同一组实物封面，六个动作帧均为可解码的 WebP 文件', async () => {
  const { COMPANION_ACTIONS } = await import('../src/companion/sandbox.js');
  const home = appLauncher();
  const directory = projectsView();
  for (const { id } of apps) {
    for (const html of [home, directory, projectsView(id)]) {
      assert.ok(html.includes('assets/gallery/' + id + '.webp'), id);
    }
  }
  assert.equal(COMPANION_ACTIONS.length, 6);
  const fingerprints = new Set();
  for (const { id } of [...apps, ...COMPANION_ACTIONS]) {
    const bytes = await readFile('public/assets/gallery/' + id + '.webp');
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.byteLength, id);
    assert.ok(bytes.byteLength < 160_000, id);
    fingerprints.add(bytes.subarray(12, 280).toString('hex'));
  }
  assert.equal(fingerprints.size, apps.length + COMPANION_ACTIONS.length);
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
  assert.match(home, /aria-label="打开应用，AI 信息源"/);
  assert.match(home, /data-episode-toggle aria-label="[^"]*试听"/);
  assert.equal((home.match(/data-episode-toggle/g) || []).length, 1);
});
