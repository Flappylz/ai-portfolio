import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { conversationHeading, reviseFootballAnswer, startTextDemo, submitTextTurn, textDemoView } from '../src/text-demo.js';
import { plays, fullTime, coachTips } from '../src/football/scenes.js';

function render(session) {
  return textDemoView({
    scenario: { id: 'football', agentName: 'Leo · 足球教练' },
    session, notice: '文字体验',
    messages: [{ role: 'assistant', text: session.text, time: '10:00' }],
  });
}

test('五次临场选择逐题换镜头、教练提示和战术路线，旧题只在记录内出现', () => {
  const scenes = [
    ['turnover', '12′', '0 : 0', /抢走/],
    ['counter', '34′', '0 : 0', /反击/],
    ['press', '58′', '1 : 1', /夹上来/],
    ['lead', '84′', '2 : 1', /领先一球/],
    ['miss', '90+3′', '2 : 3', /扳平/],
  ];
  let state = startTextDemo('football');
  for (const [i, [shot, minute, score, prompt]] of scenes.entries()) {
    const stage = render(state).split('<details')[0];
    const play = plays[i];
    assert.ok(stage.includes(`data-round="${i + 1}" data-shot="${shot}"`));
    assert.ok(stage.includes(`/football/${shot}.webp"`));
    assert.ok(stage.includes(`/football/${shot}-sm.webp 836w`));
    assert.equal(stage.match(/class="match-still"/g)?.length, 1);
    assert.ok(stage.includes(`alt="${play.alt}"`));
    assert.ok(stage.includes(minute) && stage.includes(score));
    assert.match(stage.match(/<h2>([^<]+)<\/h2>/)[1], prompt);
    assert.ok(stage.includes(play.cue));
    assert.match(stage, /data-voice-read[^>]*>.*<span>听教练读题<\/span>/s);
    assert.match(stage, /id="match-tactics" aria-controls="match-picture match-choices"/);
    assert.match(stage, /id="voice-input"[^>]*enterkeyhint="send"/);
    assert.doesNotMatch(stage, /加 1 分|\+1|gallery\/football|football-leaders|undefined/);
    assert.deepEqual([...stage.matchAll(/data-voice-sample="([^"]+)"/g)].map(m => m[1]), state.choices);
    assert.equal(stage.match(/class="match-route route-/g)?.length, state.choices.length);
    play.moves.forEach(({ action, hint, x, y, path }, index) => {
      assert.ok(stage.includes(`aria-label="${action}" aria-describedby="move-hint-${index}"`));
      assert.ok(stage.includes(`id="move-hint-${index}">${hint}</small>`));
      assert.ok(stage.includes(`aria-keyshortcuts="${'ABC'[index]} ${index + 1}"`));
      assert.ok(stage.includes(`cx="${x}" cy="${y}"`));
      // Even the larger touch markers must stay in the frame and apart.
      assert.ok(x > 45 && x < 955 && y > 45 && y < 518);
      for (const other of play.moves.slice(index + 1)) {
        assert.ok(Math.hypot(x - other.x, y - other.y) > 90, shot);
      }
      if (path) assert.ok(path.endsWith(` ${x} ${y}`) && stage.includes(`d="${path}"`));
    });
    for (const previous of plays.slice(0, i)) {
      assert.ok(!stage.includes(previous.cue) && !stage.includes(previous.shot + '.webp'));
    }
    state = submitTextTurn('football', state, state.choices[0]);
  }
  const result = render(state);
  assert.ok(result.includes(fullTime.alt));
  assert.equal(result.match(/loading="lazy"/g)?.length, 5);
  for (const { shot } of plays) assert.ok(result.includes('/football/' + shot + '-thumb.webp'));
  assert.doesNotMatch(result, /match-tactics|data-voice-sample|match-prompt/);
});

test('直接输入任一战术提示都和相应选项同分，保留用户输入和可核对的原文片段', () => {
  const submit = (state, value) => submitTextTurn('football', state, value);
  let state = startTextDemo('football');
  for (const [index, { moves }] of plays.entries()) {
    for (const { action, hint } of moves) {
      const clicked = submit(state, action);
      const typed = submit(state, hint);
      assert.equal(typed.answers.length, index + 1, hint);
      const answer = typed.answers[index];
      assert.equal(answer.label, clicked.answers[index].label, hint);
      assert.equal(answer.text, hint);
      assert.ok(answer.fragment && hint.includes(answer.fragment));
    }
    state = submit(state, moves[0].action);
  }
});

test('五个回合、终场和通话球场使用独立素材，大小图都保留完整构图', () => {
  const images = [];
  function check(name, width, height) {
    const image = readFileSync(new URL(`../public/assets/football/${name}.webp`, import.meta.url));
    assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8 ', name);
    assert.equal(image.readUInt32LE(4) + 8, image.length, name);
    assert.equal(image.readUInt16LE(26) & 0x3fff, width, name);
    assert.equal(image.readUInt16LE(28) & 0x3fff, height, name);
    assert.ok(!images.some(previous => previous.equals(image)), name);
    images.push(image);
  }
  for (const { shot } of [...plays, fullTime]) {
    check(shot, 1672, 941);
    check(shot + '-sm', 836, 471);
  }
  for (const { shot } of plays) check(shot + '-thumb', 252, 142);
  check('stadium', 1280, 720);
  assert.equal(images.length, 18);
});

test('文字和通话共用简洁导航，模式、回退说明和不可信标题都正确显示', () => {
  const scenario = {
    id: 'football', title: '球风鉴定所<img>', agentName: 'Leo · 足球教练',
    avatar: { image: 'portrait" onerror="alert(1)' },
  };
  for (const writing of [true, false]) {
    const nav = conversationHeading(scenario, writing);
    assert.match(nav, /球风鉴定所&lt;img&gt;/);
    assert.doesNotMatch(nav, /<img|gallery\/football/);
    assert.equal(nav.match(/aria-current="page"/g)?.length, 1);
    assert.match(nav, writing ? /scenario=football&amp;mode=text" aria-current/ : /scenario=football" data-voice-return aria-current/);
  }
  const notice = '语音通话未能接通，可以直接输入文字。';
  const html = textDemoView({ scenario, session: startTextDemo('football'), notice });
  assert.ok(html.includes(notice));
  assert.doesNotMatch(html, /" onerror="/);
  assert.match(html, /portrait&quot; onerror=&quot;alert/);
  assert.match(html, /class="demo-alert" role="status" tabindex="-1"/);
});

test('足球拒答不计分，退出无报告，新会话不继承进度', () => {
  const initial = startTextDemo('football');
  for (const text of ['可以', '不知道', '   ', '你好']) {
    assert.equal(submitTextTurn('football', initial, text).answers.length, 0);
  }
  const first = submitTextTurn('football', initial, '就地反抢');
  assert.equal(first.answers[0].label, '主动进攻型');
  const retry = submitTextTurn('football', first, '不知道');
  assert.equal(retry.text, first.text);
  assert.equal(retry.answers.length, 1);
  for (const text of ['退出', '不想答']) {
    const end = submitTextTurn('football', retry, text);
    assert.equal(end.id, 'football.declined');
    assert.ok(end.done);
    assert.equal(end.choices.length, 0);
    assert.doesNotMatch(render(end), /football-leaders|data-voice-revise|data-voice-sample|id="voice-input"/);
  }
  assert.equal(initial.answers.length, 0);
  assert.equal(startTextDemo('football').answers.length, 0);
});

test('否定的选择不计入，改选后只保留最新一次的归类', () => {
  let session = startTextDemo('football');
  session = submitTextTurn('football', session, '不传球，自己射门');
  assert.equal(session.answers[0].label, '主动进攻型');
  for (const answer of ['传球', '突破', '防守', '传球']) session = submitTextTurn('football', session, answer);
  assert.match(session.text, /混合风格/);
  session = reviseFootballAnswer(session);
  assert.equal(session.answers.length, 4);
  assert.match(session.text, /第五题/);
  session = submitTextTurn('football', session, '选择射门');
  assert.match(session.text, /主动进攻型/);
  assert.doesNotMatch(session.text, /混合风格/);
  assert.equal(session.answers.length, 5);
});

test('全部可选路径均为五轮，各回答只计一次，平局保留两个维度', () => {
  let results = 0;
  function walk(session) {
    if (session.done) {
      assert.equal(session.answers.length, 5);
      assert.equal(session.choices.length, 0);
      assert.equal(session.id, 'football.result');
      assert.match(session.note, /仅供娱乐，不能用来判断你的性格/);
      const labels = session.answers.map(a => a.label);
      const counts = [...new Set(labels)].map(label => [label, labels.filter(item => item === label).length]);
      const max = Math.max(...counts.map(([, count]) => count));
      const html = render(session);
      assert.equal(html.match(/demo-reply/g)?.length, 1);
      assert.match(html, /match-verdict demo-reply"[^>]*tabindex="-1"/);
      assert.match(html, /data-shot="whistle"/);
      assert.match(html, /data-voice-read[^>]*>.*<span>听教练点评<\/span>/s);
      const winners = counts.filter(([, n]) => n === max);
      const tip = coachTips[winners.length === 1 ? winners[0][0] : 'mixed'];
      assert.ok(tip && html.includes(tip));
      assert.equal(html.match(/<li>/g)?.length, 5);
      const report = html.match(/<dl class="football-leaders">(.*?)<\/dl>/s)[1];
      for (const [label, count] of counts) {
        assert.equal(session.text.includes(label), count === max);
        assert.equal(report.includes(label), count === max);
        if (count === max) {
          const rounds = labels.flatMap((value, i) => value === label ? [i + 1] : []);
          assert.ok(report.includes(`<dt>${label}</dt><dd><b>${count} 次</b> <span>第 ${rounds.join('、')} 题</span>`));
        }
      }
      results++;
      return;
    }
    assert.ok(session.answers.length < 5 && session.choices.length);
    for (const choice of session.choices) {
      const next = submitTextTurn('football', session, choice);
      assert.equal(next.answers.length, session.answers.length + 1);
      assert.equal(next.answers.at(-1).text, choice);
      walk(next);
    }
  }
  walk(startTextDemo('football'));
  assert.equal(results, 108);
});

test('报告展示实际计分动作，改选第五题后收起旧明细并更新并列结论', () => {
  const submit = (session, choice) => submitTextTurn('football', session, choice);
  const tied = ['先回防后传球', '第一项', 'Ｃ', '第二项', '２'].reduce(submit, startTextDemo('football'));
  const html = render(tied);
  assert.match(html, /球风报告 · 混合风格/);
  assert.match(html, /第 2 题 · 反击机会<\/span>\s*<span class="match-action">「第一项」对应传给队友<\/span>/);
  assert.match(html, /第 5 题 · 错失良机<\/span>\s*<span class="match-action">「２」对应和队友配合<\/span>/);
  assert.doesNotMatch(html, /回防后传球|id="voice-input"|match-choices|match-tactics/);
  assert.match(html, /data-detail-key="report" open/);
  assert.deepEqual([...html.matchAll(/data-voice-revise="(\d)"/g)].map(match => match[1]), ['1','2','3','4','5']);

  const previous = reviseFootballAnswer(tied);
  const reopened = render(previous);
  assert.doesNotMatch(reopened, /<details|data-voice-revise|data-voice-exit/);
  assert.match(reopened, /data-voice-cancel-revision>取消改选/);
  assert.match(reopened, /data-round="5" data-shot="miss"/);
  assert.match(reopened, /原选「２」对应和队友配合，其余 4 题已保留/);
  assert.match(reopened, /match-prompt demo-reply"[^>]*tabindex="-1"/);
  assert.match(reopened, /enterkeyhint="send"[^>]*aria-label="改选第 5 题，你的回答"/);
  assert.doesNotMatch(reopened, /football-leaders|混合风格|错失良机/);
  assert.equal(reopened.match(/data-voice-sample=/g).length, 3);
  const updated = render(submit(previous, '回防'));
  assert.match(updated, /稳健防守型.*3 次.*第 1、4、5 题/);
  assert.doesNotMatch(updated, /混合风格|和队友配合/);
});

test('报告直改第 2 题，原有四题和原文不变，取消或无效输入不破坏报告', () => {
  const submit = (session, input) => submitTextTurn('football', session, input);
  const inputs = ['先回防再传球', '选第二个', 'Ｃ', '稳住比分', '我会和队友配合'];
  const report = inputs.reduce(submit, startTextDemo('football'));
  for (const bad of [0, -1, 6, 1.5, NaN, '2', null]) assert.equal(reviseFootballAnswer(report, bad), report);
  const edit = reviseFootballAnswer(report, 2);
  assert.match(edit.text, /第 2 题原选「自己射门」.*你会马上回防。第二题/);
  assert.deepEqual(edit.choices, ['传给队友', '自己射门']);
  assert.match(render(edit), /改选第 2 题/);
  assert.match(render(edit), /其余 4 题已保留/);
  const ambiguous = submit(edit, '传球还是射门');
  const retry = submit(ambiguous, '第三项');
  assert.equal(retry.report, report);
  assert.equal(reviseFootballAnswer(retry, 1), retry);
  assert.deepEqual(retry.choices, edit.choices);
  for (const cancel of ['取消改选', '不改了', '退出']) assert.equal(submit(retry, cancel), report);
  const updated = submit(retry, '第一项');
  assert.equal(updated.id, 'football.result');
  assert.match(updated.note, /第 2 题.*「第一项」对应「传给队友」/);
  assert.deepEqual(updated.answers.map(a => a.text), [inputs[0], '第一项', ...inputs.slice(2)]);
  assert.deepEqual(report.answers.map(a => a.text), inputs);
  assert.equal(updated.report, undefined);
  const result = render(updated);
  assert.match(result, /混合风格/);
  assert.match(result, /稳健防守型.*第 1、4 题/);
  assert.match(result, /团队协作型.*第 2、5 题/);
  assert.doesNotMatch(result, /自己射门|主动进攻型/);
});

test('全部 108 份报告可直改任一题，重算与完整作答一致', () => {
  let checked = 0;
  const submit = (session, input) => submitTextTurn('football', session, input);
  function walk(session) {
    if (!session.done) {
      for (const choice of session.choices) walk(submit(session, choice));
      return;
    }
    for (let i = 0; i < session.answers.length; i++) {
      const edit = reviseFootballAnswer(session, i + 1);
      const replacement = edit.choices.find(choice => choice !== session.answers[i].action);
      const result = submit(edit, replacement);
      const replay = session.answers.map((a, j) => j === i ? replacement : a.text)
        .reduce(submit, startTextDemo('football'));
      assert.deepEqual(result.answers, replay.answers);
      assert.equal(result.text, replay.text);
      assert.equal(result.done, true);
      checked++;
    }
  }
  walk(startTextDemo('football'));
  assert.equal(checked, 540);
});

test('第三题改选从回传改为护球，只重算这一票，记录和读题使用当前回合', async () => {
  const { coachTrack } = await import('../src/coach-audio.js');
  const submit = (state, input) => submitTextTurn('football', state, input);
  const inputs = ['先回防', '传给队友', '我把球回传给后卫', '主动进攻', '保持冷静'];
  const left = inputs.reduce(submit, startTextDemo('football'));
  assert.equal(left.answers[2].fragment, inputs[2]);
  assert.equal(coachTrack(left), 'defense');
  assert.match(render(left), /稳健防守型.*第 1、3 题/);
  const edit = reviseFootballAnswer(left, 3);
  assert.equal(coachTrack(edit), 'play-3');
  const pitch = render(edit);
  assert.match(pitch, /原选我把球回传给后卫，其余 4 题已保留/);
  assert.match(pitch, /data-voice-sample="先回传"[\s\S]*回传给身后的队友/);
  assert.match(pitch, /data-voice-sample="护球等机会"[\s\S]*侧身护住球/);
  assert.doesNotMatch(pitch, /回撤保护身后空间|先稳住防线/);
  const retry = submit(edit, '我该回传还是护球？');
  assert.equal(coachTrack(retry), 'play-3');
  assert.equal(submit(retry, '取消改选'), left);
  const next = submit(retry, '先护球再传');
  assert.equal(coachTrack(next), 'pressure');
  assert.match(render(next), /冷静决策型.*第 3、5 题/);
  assert.doesNotMatch(render(next), /我把球回传给后卫/);
  assert.equal(next.answers[2].fragment, '先护球');
  assert.equal(next.answers[2].text, '先护球再传');
  for (const i of [0, 1, 3, 4]) assert.equal(next.answers[i], left.answers[i]);
});

test('文字答案只能以文本出现在选择记录、改选提示和报告里', () => {
  const first = submitTextTurn('football', startTextDemo('football'), '射门<img>');
  const final = Array.from({ length: 4 }).reduce(state => submitTextTurn('football', state, '射门'), first);
  for (const state of [first, reviseFootballAnswer(first), final]) {
    const html = render(state);
    assert.match(html, /射门&lt;img&gt;/);
    assert.doesNotMatch(html, /射门<img>/);
  }
  assert.match(render(final), /5 次.*第 1、2、3、4、5 题/);
});

test('长输入的计分提示只取可核对的原文片段，对话原文和时间均转义', () => {
  const text = '先回防</p><img src=x onerror=alert(1)>'.padStart(360, 'x');
  const first = submitTextTurn('football', startTextDemo('football'), text);
  assert.equal(first.answers[0].text, text);
  assert.equal(first.answers[0].fragment, '回防');
  assert.match(first.note, /「回防」/);
  const html = textDemoView({
    scenario: { id: 'football', agentName: 'Leo · 足球教练' }, session: first,
    notice: '<svg/onload=alert(1)>',
    messages: [{ role: 'user', text, time: '<b>10:00</b>' }, { role: 'assistant', text: first.text }],
  });
  assert.match(html, /先回防&lt;\/p&gt;&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /&lt;b&gt;10:00&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<img src=x|<svg\/onload/);
});

test('教练先说出球员的具体选择，五道题答完才解释整体球风和并列次数', () => {
  const answer = (state, text) => submitTextTurn('football', state, text);
  const first = answer(startTextDemo('football'), '就地反抢');
  assert.match(first.text, /把球抢回来.*第二题/);
  assert.doesNotMatch(first.text, /你的球风|你倾向/);
  const pass = answer(first, '我不自己射门，传给队友');
  assert.match(pass.text, /传给了队友.*第三题/);
  const tied = ['先稳住防线', '稳住比分', '和队友配合'].reduce(answer, pass);
  assert.match(tied.text, /五道题.*2 次选择和队友配合.*2 次选择优先防守/);
  assert.match(tied.text, /团队协作型.*稳健防守型.*混合风格/);
  const result = ['自己射门', '向前突破', '主动进攻', '和队友配合'].reduce(answer, first);
  assert.match(result.text, /五道题.*4 次选择主动出击.*主动进攻型/);
});

test('按画面描述接球人时，报告保留玩家原话，不能把无人盯防记作防守', () => {
  const play = (state, answer) => submitTextTurn('football', state, answer);
  const first = play(startTextDemo('football'), '我先上抢');
  assert.equal(first.answers[0].label, '主动进攻型');
  for (const text of ['给无人盯防的队友', '传给右边那个举手的队友', '右侧队友身边没人盯防，我会分给他', '传给位置更好的队友', '给右路', '分到右边']) {
    const second = play(first, text);
    assert.equal(second.answers[1]?.label, '团队协作型', text);
    assert.equal(second.answers[1].text, text);
    assert.ok(text.includes(second.answers[1].fragment));
    assert.match(second.text, /你把球传给了队友。第三题/);
  }
  const pass = '右侧的队友举手要球，我把球给右侧无人盯防的队友';
  const game = [pass, '先传给身后的队友', '继续压上', '找队友配合'].reduce(play, first);
  assert.equal(game.answers[1].fragment, '我把球给右侧无人盯防的队友');
  assert.deepEqual(game.answers.map(a => a.label), ['主动进攻型','团队协作型','稳健防守型','主动进攻型','团队协作型']);
  assert.match(game.text, /混合风格/);
  const edited = play(reviseFootballAnswer(game, 2), '不传给那个举手的队友，我想自己射');
  assert.equal(edited.answers[1].fragment, '我想自己射');
  assert.deepEqual(edited.answers.filter((_, i) => i !== 1), game.answers.filter((_, i) => i !== 1));
  assert.match(edited.text, /3 次选择主动出击.*主动进攻型/);
});
