import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { apps, course } from '../src/data/projects.js';
import { architectureFor } from '../src/data/architecture.js';
import { appLauncher } from '../src/portfolio.js';
import { projectsView } from '../src/reading.js';
import { demoReturn } from '../src/site-frame.js';
import { esc } from '../src/template.js';
import { cash, commit, searchRows, totals } from '../src/bank/ledger.js';
import { createSession } from '../src/bank/session.js';
import { modelIntent } from '../src/bank/intent.js';
import { episodeDate } from '../src/ai-sources-case.js';

const itemFor = id => apps.find(item => item.id === id);
const pathsFor = id => architectureFor(itemFor(id)).paths;
const copy = path => JSON.stringify(path);

for (const app of apps) {
  test(app.productTitle + '从作品卡、应用和案例均可进入技术架构，两种流程支持直接访问', () => {
    const path = app.caseRoute + '?view=architecture';
    const demo = demoReturn(app.id, app.productTitle);
    for (const html of [appLauncher(), demo, projectsView(app.id)]) {
      assert.ok(html.includes('href="' + path + '"'));
    }
    const { paths } = architectureFor(app);
    assert.equal(new Set(paths.map(p => p.key)).size, 2);
    for (const focus of paths) {
      const page = projectsView(app.id, focus.key);
      assert.equal((page.match(/id="architecture-title"/g) || []).length, 1);
      assert.equal((page.match(/data-steps=/g) || []).length, 2);
      for (const p of paths) {
        assert.equal(p.steps.length, 4);
        assert.ok(page.includes('href="' + path + '&amp;flow=' + p.key + '"' + (p === focus ? ' aria-current="true"' : '') + '>'));
        assert.ok(page.includes('data-steps="' + p.key + '"' + (p === focus ? '>' : ' hidden>')));
        assert.ok(page.includes('href="' + esc(p.href) + '">' + esc(p.action)));
        assert.ok(p.href.startsWith(app.route.split('?')[0]));
      }
      assert.doesNotMatch(page, /undefined|\[object Object\]|NaN/);
    }
    assert.equal(projectsView(app.id, '<script>'), projectsView(app.id));
  });
}

test('课程和无效编号不能读取应用架构，未知参数不生成流程', () => {
  for (const item of [null, undefined, course, {}, { id: '__proto__' }, { id: 'constructor' }]) {
    assert.equal(architectureFor(item), null);
  }
  for (const app of apps) {
    assert.equal(projectsView(app.id, 'constructor'), projectsView(app.id));
  }
});

test('银行查询样例与真实客服规则一致，跨年追问沿用同一份账单，查询不改变账户', async () => {
  const { intro, paths: [query, transfer] } = architectureFor(itemFor('bank'));
  assert.match(intro, /岚湾银行.*本地.*意图.*模拟账本/);
  assert.deepEqual([query.key, transfer.key], ['query', 'transfer']);
  assert.equal(query.href, '#/apps/bank');
  assert.equal(transfer.href, query.href + '?flow=transfer');
  const session = createSession({ now: new Date(2027, 0, 1) });
  const before = structuredClone(session.ledger);
  for (const [question, kind] of [
    ['近七天的餐饮支出', 'bills'], ['第一笔呢', 'detail'], ['有哪些活动', 'offers'], ['查余额', 'balance']
  ]) {
    await session.ask(question);
    assert.equal(session.messages.at(-1).kind, kind, question);
    if (kind === 'bills') {
      const rows = searchRows(before, session.context.filter);
      assert.ok(rows.some(row => row.date.startsWith('2026-12-')));
      assert.ok(rows.some(row => row.date === '2027-01-01'));
      assert.ok(query.result.includes(rows.length + ' 笔'));
      assert.ok(query.result.includes(cash(totals(rows).expenses)));
    } else if (kind === 'detail') {
      const row = before.rows.find(entry => entry.id === session.messages.at(-1).txId);
      assert.ok(copy(query).includes(row.title));
    }
  }
  assert.deepEqual(session.ledger, before);
});

test('模拟转账改口、取消、重复确认与案例回放一致，意图识别没有执行权限', async () => {
  const [, path] = pathsFor('bank');
  for (const term of ['收款人', '付款卡', '弹窗', '不能代替用户确认', '余额和限额', '不涉及真实资金']) {
    assert.ok(copy(path).includes(term), term);
  }
  const session = createSession();
  const before = structuredClone(session.ledger);
  for (const intent of ['confirm', 'commit', 'execute']) {
    assert.equal(modelIntent({ intent }).intent, 'unknown');
  }
  await session.ask('给林晓转 200 元');
  assert.equal(session.context.draft.amount, 20000);
  await session.ask('改成 20 元');
  assert.equal(session.context.draft.amount, 2000);
  session.review();
  const cancelled = session.dialog.draft;
  session.cancel();
  session.confirm(cancelled.nonce);
  assert.deepEqual(session.ledger, before);
  await session.ask('给林晓转 20 元');
  session.review();
  const draft = session.dialog.draft;
  session.confirm(cancelled.nonce);
  assert.deepEqual(session.ledger, before);
  const receipt = session.confirm(draft.nonce);
  const { ledger } = session;
  assert.equal(ledger.rows[0].id, receipt.id);
  assert.equal(ledger.rows[0].amount, -draft.amount);
  assert.equal(ledger.balances.daily, before.balances.daily - draft.amount);
  for (const cents of [draft.amount, before.balances.daily, ledger.balances.daily]) {
    assert.ok(path.result.includes(cash(cents)));
  }
  const after = structuredClone(ledger);
  const duplicate = commit(ledger, draft);
  assert.ok(duplicate.error && path.note.includes(duplicate.error));
  assert.ok(path.note.includes(receipt.id));
  assert.deepEqual(ledger, after);
  assert.deepEqual(pathsFor('bank')[1], path);
});

test('改口前的确认编号失效，账本和公开验证记录能逐项核对', async () => {
  const record = JSON.parse(await readFile('public/evidence/bank/observations.json', 'utf8'));
  const session = createSession();
  const { ledger } = session;
  const startRows = ledger.rows.length;
  assert.equal(ledger.balances.daily, record.before);
  await session.ask('近七天的餐饮支出');
  assert.equal(session.context.ids.length, record.followUp.matchingRows);
  await session.ask('第一笔呢');
  assert.equal(session.messages.at(-1).txId, record.followUp.selected);
  await session.ask('给林晓转 200 元');
  const original = session.context.draft;
  assert.equal(original.amount, record.initialDraft);
  await session.ask('改成 20 元');
  session.review();
  const revised = session.dialog.draft;
  assert.equal(revised.amount, record.revisedDraft);
  assert.notEqual(original.nonce, revised.nonce);
  session.confirm(original.nonce);
  assert.equal(ledger.balances.daily, record.beforeConfirmation);
  assert.equal(ledger.receipts.length, 0);
  session.confirm(revised.nonce);
  session.confirm(revised.nonce);
  assert.equal(ledger.balances.daily, record.afterReplay);
  assert.equal(ledger.rows.length - startRows, record.newRows);
  assert.equal(ledger.receipts.length, record.receipts);
});

test('AI播客分开说明个人主题和固定日期的晨报，不混用来源或存储范围', () => {
  const [topic, daily] = pathsFor('ai-sources');
  assert.match(copy(topic), /D1.*Qwen.*ElevenLabs.*字幕.*没有检索/);
  assert.match(copy(daily), /原视频链接.*归档.*章节/);
  assert.ok(daily.href.endsWith('/daily/' + episodeDate));
});

test('球风分数由五道题的真实规则计算，来电确认和正式答题分开', () => {
  const [score, coach] = pathsFor('football');
  assert.match(score.note, /2 次.*2 次.*团队协作型.*稳健防守型.*混合/);
  assert.match(copy(coach), /接听.*现在方便.*不方便/);
  assert.match(copy(coach), /普通话男声.*教练确认.*题号和第一个明确动作.*静音回放.*只播一次/);
  assert.match(copy(coach), /预览.*动画加载失败.*跑位示意/);
  assert.match(copy(coach), /GPT-6\.3 Astra.*DeepSeek V4\.1 Flash/);
});

test('小关区分云端通话和本地渲染，交代模型选择、打断和口型估算的限制', () => {
  const [call, motion] = pathsFor('companion');
  assert.equal(motion.href, '#/apps/companion?flow=motion');
  assert.deepEqual([call.key, motion.key], ['call', 'motion']);
  assert.match(copy(call), /LiveKit.*主动开麦.*Nova-3.*GPT-6\.3 Astra.*直连 DeepSeek V4\.1 Flash.*ElevenLabs/);
  assert.match(copy(call), /插话.*中止.*挂断.*停止采集.*退出房间/);
  assert.match(copy(motion), /LivePortrait.*9 段动作.*9 种口型.*Web Audio.*频谱.*双唇.*逐帧混合.*停顿.*打断/);
  assert.match(copy(motion), /45 帧.*两帧之间.*同一张底图/);
  assert.match(copy(motion), /估算口型.*音素.*无需建立通话/);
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
  assert.doesNotThrow(() => linkArchitecture({ closest: () => null }, 'bank', 'transfer'));
});
