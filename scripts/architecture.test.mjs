import test from 'node:test';
import assert from 'node:assert/strict';
import { apps } from '../src/data/projects.js';
import { architectureFor } from '../src/data/architecture.js';
import { projectsView } from '../src/reading.js';
import { demoReturn } from '../src/site-frame.js';
import { esc } from '../src/template.js';
import { defaultThreshold, samples } from '../src/labs/evaluation-model.js';
import { policy } from '../src/labs/policy.js';
import { requests } from '../src/labs/reschedule-model.js';
import { queryKnowledge, timingQuestion } from '../src/labs/knowledge-model.js';
import { COMPANION_ACTIONS } from '../src/companion/sandbox.js';
import { episodeDate } from '../src/ai-sources-case.js';

const itemFor = id => apps.find(item => item.id === id);
const pathsFor = id => architectureFor(itemFor(id)).paths;
const copy = path => JSON.stringify(path);

for (const app of apps) {
  test(app.productTitle + '的目录、应用、案例均可进入技术架构，两种流程支持直接访问', () => {
    const path = app.caseRoute + '?view=architecture';
    const demo = demoReturn(app.id, app.productTitle);
    for (const html of [projectsView(), demo, projectsView(app.id)]) {
      assert.ok(html.includes('href="' + path + '"'));
    }
    const { paths } = architectureFor(app);
    assert.equal(new Set(paths.map(p => p.key)).size, 2);
    for (const focus of paths) {
      const page = projectsView(app.id, undefined, focus.key);
      assert.equal((page.match(/id="architecture-title"/g) || []).length, 1);
      assert.equal((page.match(/data-steps=/g) || []).length, 2);
      for (const p of paths) {
        assert.equal(p.steps.length, 4);
        assert.ok(page.includes('href="' + path + '&amp;flow=' + p.key + '"' + (p === focus ? ' aria-current="true"' : '') + '>'));
        assert.ok(page.includes('data-steps="' + p.key + '"' + (p === focus ? '>' : ' hidden>')));
        assert.ok(page.includes('href="' + esc(p.href) + '">' + esc(p.action)));
        assert.ok(p.href.startsWith(app.route.split('?')[0]));
      }
      assert.doesNotMatch(page, /undefined|\[object Object\]|NaN|新版答对|八成|相机租赁/);
    }
    assert.equal(projectsView(app.id, '', '<script>'), projectsView(app.id));
  });
}

test('点题播客分开说明个人主题和固定日期的晨报，不混用来源或存储范围', () => {
  const [topic, daily] = pathsFor('ai-sources');
  assert.match(copy(topic), /D1.*Qwen.*ElevenLabs.*字幕.*没有检索/);
  assert.match(copy(daily), /原视频链接.*归档.*章节/);
  assert.ok(daily.href.endsWith('/daily/' + episodeDate));
});

test('语音、文字和数字人动作的实际能力分别说明，分数由五道题的真实规则计算', () => {
  const [call, text] = pathsFor('carrier');
  assert.match(copy(call), /LiveKit.*Silero.*Nova-3.*GPT-6\.3 Astra.*DeepSeek V4\.1 Flash.*ElevenLabs/);
  assert.match(copy(text), /红灯.*报修.*不需要人工/);
  const [score, coach] = pathsFor('football');
  assert.match(score.note, /2 次.*2 次.*团队协作型.*稳健防守型.*混合/);
  assert.match(copy(coach), /接听.*现在方便.*不方便/);
  assert.match(copy(coach), /GPT-6\.3 Astra.*DeepSeek V4\.1 Flash/);
  const { intro, paths } = architectureFor(itemFor('companion'));
  assert.ok(intro.includes(COMPANION_ACTIONS.length + ' 个预设动作'));
  assert.ok(paths[0].steps.flat().join('').includes(COMPANION_ACTIONS.find(a => a.id === 'heart').response));
  assert.match(copy(paths[1]), /清除计时器.*取消浏览器的朗读/);
});

test('两种时间条件复用真实回答和引用，地址能还原对应问题', () => {
  for (const p of pathsFor('knowledge')) {
    const hours = Number(p.href.split('hours=')[1]);
    const answer = queryKnowledge(timingQuestion(hours));
    assert.ok([18, policy.cutoffHours].includes(hours));
    assert.equal(p.note, answer.text);
    assert.equal(p.result, answer.title);
    for (const c of answer.citations) {
      assert.equal(c.version, policy.version);
      assert.ok(p.steps[3][1].includes(c.title));
    }
  }
});

test('确认时库存变化只影响演示副本，原订单和免费改期计数保持不变', () => {
  const before = structuredClone(requests);
  const [available, taken] = pathsFor('reschedule');
  assert.match(available.result, /改为.*15 日/);
  assert.match(available.note, /1 次/);
  assert.match(taken.result, /仍是.*13 日/);
  assert.match(taken.note, /0 次/);
  assert.deepEqual(requests, before);
  assert.deepEqual(pathsFor('reschedule'), [available, taken]);
});

test('两次检查均从原始 B 组开始，同为 9 条合格时按高风险规则区分建议', () => {
  const before = samples.map(s => s.b);
  const [code, approval] = pathsFor('evaluation');
  assert.match(code.result, /9 条合格，仍需暂缓试用/);
  assert.match(approval.result, /9 条合格，建议小范围试用/);
  assert.ok(code.href.endsWith('sample=code') && approval.href.endsWith('sample=approval'));
  assert.ok(code.steps[3][1].includes(defaultThreshold + '%'));
  assert.deepEqual(samples.map(s => s.b), before);
});

test('应用入口能切换为当前流程的可分享地址，访客的原话不会出现在链接中', async () => {
  const { linkArchitecture } = await import('../src/site-frame.js');
  let href;
  const anchor = { setAttribute(name, value) { if (name === 'href') href = value; } };
  const host = { closest: selector => selector === 'main' && {
    querySelector: key => key === '.architecture-shortcut' ? anchor : null,
  } };
  for (const item of apps) {
    for (const { key } of pathsFor(item.id)) {
      linkArchitecture(host, item.id, key);
      assert.equal(href, item.caseRoute + '?view=architecture&flow=' + key);
      assert.ok(demoReturn(item.id, item.productTitle, '', key).includes(esc(href)));
    }
  }
  assert.doesNotThrow(() => linkArchitecture({ closest: () => null }, 'knowledge', 'hours-24'));
});
