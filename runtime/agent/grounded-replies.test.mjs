import assert from 'node:assert/strict';
import test from 'node:test';
import { groundedReply, isChineseLeadIn } from './grounded-replies.mjs';
import { footballAction, footballSpeech, rounds } from './football-rounds.mjs';

const reply = (scenario, ...turns) => groundedReply({ scenario, language: 'zh', turns });

test('carrier grounds common billing and troubleshooting questions', () => {
  assert.match(reply('carrier', '这个月流量用光了的话怎么收费？').text, /按量收费/);
  assert.match(reply('carrier', '账单怎么这么贵？').text, /账单明细/);
  assert.match(reply('carrier', '家里宽带断网了。').text, /光信号|光猫/);
  assert.equal(reply('carrier', '我的流量用完了，顺便我要投诉。'), null);
});

test('football gives one question per committed answer and scores at five', () => {
  assert.match(reply('football', '可以。').text, /第一题/);
  assert.match(reply('football', '先回防，跟队友商量跑位。').text, /队友.*第二题/);
  assert.match(reply('football', '不方便').text, /今天就到这里/);
  const result = reply('football', '可以', '和队友配合', '传球', '冷静', '主动进攻', '再和队友沟通');
  assert.equal(result.id, 'football.result');
  assert.match(result.text, /团队协作型/);
});

test('uncovered languages and unclear turns continue through the default model', () => {
  assert.equal(groundedReply({ scenario: 'football', language: 'en', turns: ['How do I play under pressure?'] }), null);
  assert.equal(reply('carrier', '你好。'), null);
});

test('a brief greeting does not interrupt a paused follow-up question', () => {
  assert.equal(isChineseLeadIn('你好。', 'zh'), true);
  assert.equal(isChineseLeadIn('我想咨询一下。', 'zh'), true);
  assert.equal(isChineseLeadIn('你好，我想问一下流量收费。', 'zh'), false);
});

test('普通话的口头同意都进入中场丢球，重复确认、问句和不明确选择不跳题', () => {
  for (const phrase of ['没有问题。','没问题','我没有问题啊','好','你好，可以。','我愿意','嗯，可以，开始吧。','好的，没问题。','可以啊，开始吧！','你问吧','方便的','行','我现在有空','OK','开始']) {
    const welcome = reply('football', phrase);
    assert.equal(welcome.id, 'football.consent', phrase);
    assert.match(welcome.text, /第一题.*抢走.*回防.*反抢.*队友/);
  }
  assert.equal(reply('football', '你好'), null);
  for (const phrase of ['不方便','我现在没空','我没时间','先不测了','下次再说']) {
    assert.equal(reply('football', phrase).id, 'football.declined', phrase);
  }
  const history = ['没有问题', '第一个', '啊，刚才没听清，再说一遍。'];
  for (const phrase of ['那我该传球还是射门？','这个我不知道','我选第三个','再讲一遍','都可以','你说呢？']) {
    const clarify = reply('football', ...history, phrase);
    assert.equal(clarify.id, 'football.retry_2', phrase);
    assert.match(clarify.text, /第二题.*传给队友.*自己射门/);
  }
  assert.equal(reply('football', ...history, '我选第一个').id, 'football.round_2');
  const result = reply('football', ...history, '我选第一个','我先冷静控制节奏','第二个','我想和队友配合');
  assert.equal(result.id, 'football.result');
  assert.match(result.text, /混合风格/);
  assert.equal(reply('football','好','先回防','传球','突破','稳住比分','保持冷静','为什么是防守型？'),null);
});

test('教练能听懂回防的语音同音词、否定和有顺序的回答', () => {
  assert.match(reply('football', '好的', '回房。').text, /马上回防。第二题/);
  assert.match(reply('football', '好的', '先回防，再和队友沟通').text, /先回防.*第二题/);
  assert.match(reply('football', '好', 'B', '我不传球，自己射门').text, /自己射门。第三题/);
  assert.match(reply('football', '没有问题', '就地反抢', '传').text, /传给了队友。第三题/);
  assert.match(reply('football', '好', '先回防', '第一项', 'C').text, /护住球，等对手先动。第四题/);
});

test('夹抢时教练确认持球人的第一步，回传的方向和接球队员不丢失', () => {
  const history = ['没有问题。', '先回防', '传'];
  assert.equal(reply('football', ...history).text, '你把球传给了队友。' + rounds[2].question);
  assert.equal(rounds[2].question, '第三题，两名后卫同时上抢。你会先回传、向前突破，还是护住球等机会？');
  for (const [inputs, recap] of [
    [['先回传', '第一个', '我把球回传给后卫', '先向后传', '我身后有队友接应我会先回传给后卫', '回船。'], '你把球回传给了后卫。'],
    [['给队友回传', '回传给队友', '我把球回给队友', '我会先回传给身后的队友，再跑位'], '你把球回传给了队友。'],
    [['回传给门将'], '你把球回传给了门将。'],
    [['先稳住防线'], '你想先保住球权。'],
    [['向前突破', 'B', '不回传，我要突破', '不想给队友回传，我想突破', '我会往前突'], '你选择带球突破。'],
    [['护住球等机会', '第三项', '先护球再传', '我把球护住，等队友跑位', '护一下球再传',
      '我先把球护起来', '我以前喜欢射门，现在会先护球', '互助球等机会。'], '你护住球，等对手先动。'],
    [['我会冷静控制节奏', '我先冷静一下，控制比赛节奏。'], '你会先冷静下来，控制节奏。'],
  ]) {
    for (const input of inputs) {
      const next = reply('football', ...history, input);
      assert.equal(next.id, 'football.round_3', input);
      assert.equal(next.text, recap + rounds[3].question, input);
    }
  }
});

test('夹抢追问不跳题，原通话六次输入仍得到两次团队协作', () => {
  const history = ['没有问题。', '我选择稳住防线。', '我会传给队友。'];
  for (const input of ['不回传', '不护球也不回传', '队友让我回传', '先回传还是突破？', '我该护球吗？', '没听清，请再说一遍']) {
    history.push(input);
    const retry = reply('football', ...history);
    assert.equal(retry.id, 'football.retry_3', input);
    assert.ok(retry.text.endsWith(rounds[2].question));
  }
  const turns = [...history, '我会冷静控制节奏。', '我选择主动进攻。', '我会寻找队友配合。'];
  assert.ok(reply('football', ...turns.slice(0, -1)).text.endsWith(rounds[4].question));
  const result = reply('football', ...turns);
  assert.equal(result.id, 'football.result');
  assert.match(result.text, /2 次选择和队友配合.*团队协作型/);
  assert.equal(reply('football', ...turns, '我还想回传'), null);
});

test('不愿意回传或场上没空间不会挂断，明确退出仍结束测试', () => {
  const before = ['没问题', '先回防', '传'];
  for (const input of ['回船', '互助球']) {
    assert.equal(reply('football', '好', '先回防', input).id, 'football.retry_2', input);
  }
  for (const input of ['回传已经没空间了', '我不愿意回传', '我不方便回传', '没时间回传']) {
    const retry = reply('football', ...before, input);
    assert.equal(retry.id, 'football.retry_3', input);
    assert.ok(retry.text.endsWith(rounds[2].question));
    const next = reply('football', ...before, input, '先护球再传');
    assert.equal(next.text, '你护住球，等对手先动。' + rounds[3].question);
  }
  for (const input of ['我不愿意', '不愿意参加', '没空', '我没有空', '我不方便', '没时间了', '不回传，退出测试']) {
    assert.equal(reply('football', ...before, input).id, 'football.declined', input);
  }
});

test('教练能区分接球人的位置、盯防描述和球员自己的动作', () => {
  const first = ['开始吧', '我先上抢'];
  assert.match(reply('football', ...first).text, /抢回来。第二题/);
  for (const text of [
    '给无人盯防的队友', '我传给位置更好的队友。', '把球分到右路',
    '我不射，给右边那个队友', '我传给那个举手的队友', '给右侧那个没人防守的队员',
  ]) {
    assert.equal(reply('football', ...first, text).text, '你把球传给了队友。' + rounds[2].question, text);
  }
  for (const text of [
    '他身边无人盯防', '没人防守', '右边的队友在举手', '我不给无人盯防的队友',
    '传给举手的队友还是自己射', '给队友吗？', '我不想射', '我不想给右边那个队友',
  ]) {
    assert.equal(reply('football', ...first, text).id, 'football.retry_2', text);
  }
  const history = [...first, '不传给无人盯防的队友，我自己打'];
  assert.match(reply('football', ...history).text, /自己射门。第三题/);
  for (const text of ['两个人同时上抢', '两名后卫同时上抢', '我身后的队友去上抢', '我不传给后面的队友']) {
    assert.equal(reply('football', ...history, text).id, 'football.retry_3', text);
  }
  assert.match(reply('football', ...history, '传给后面的队友').text, /回传给了队友。第四题/);
  assert.match(reply('football', ...history, '两个人上抢，我选择先护球').text, /护住球.*第四题/);
  assert.match(reply('football', ...history, '先护球', '拖时间', '再来一脚').text, /3 次选择主动出击/);
});

test('教练用一次发言的完整转写，传球和护球各记一个回合', () => {
  const turns = ['没问题。', '我选择稳住防线,', '我把球传给右 无人盯防的队友,', '两名后卫同时上抢, 我会先呼求。', '我选择主动进攻。', '我会寻找队友配合,'];
  const decisions = turns.map((_, i) => reply('football', ...turns.slice(0, i + 1)));
  assert.deepEqual(decisions.map(x => x.id), ['football.consent', 'football.round_1', 'football.round_2',
    'football.round_3', 'football.round_4', 'football.result']);
  assert.match(decisions[2].text, /^你把球传给了队友。第三题/);
  assert.match(decisions[3].text, /^你护住球，等对手先动。第四题/);
  assert.match(decisions[5].text, /2 次选择和队友配合.*团队协作型/);
});

test('语音纠错只在对应回合和动作范围内生效，描述、否定和反问不投票', () => {
  for (const side of ['左', '右']) {
    const words = '我把球传给' + side + ' 无人盯防的队友';
    assert.equal(footballSpeech(words, 1), '我把球传给' + side + '侧无人盯防的队友');
    assert.equal(footballAction(words, 1, false).action, undefined);
    assert.equal(footballAction('不传给' + side + ' 无人盯防的队友，我自己射', 1, true).action, '我自己射');
    for (const phrase of ['我把球传给' + side, '无人盯防的队友', words + '吗？', '不传给' + side + ' 无人盯防的队友']) {
      assert.equal(footballAction(phrase, 1, true).action, undefined, phrase);
    }
  }
  assert.equal(footballAction('我会先呼求。', 2, true).action, '我会先护球');
  assert.equal(footballAction('我会先呼求。', 2, false).action, undefined);
  assert.equal(footballAction('我会先呼求。', 1, true).action, undefined);
  for (const phrase of ['我会先呼求帮助', '听见有人呼求。', '不知道', '不打算呼求', '呼求是什么意思', '我会先呼求吗？']) {
    assert.equal(footballSpeech(phrase, 2), phrase);
    assert.equal(footballAction(phrase, 2, true).action, undefined, phrase);
  }
});

test('口误只在动作边界纠正，房间、队友和询问动作的说法不替玩家作答', () => {
  for (const phrase of ['回房。', '我先回房吧', '丢球先回房', '我先回房，然后再商量', '丢球先回 房。']) {
    assert.match(reply('football', '好的', phrase).text, /马上回防。第二题/, phrase);
    assert.equal(footballAction(phrase, 0).action, phrase.includes('商量') ? '商量' : undefined, phrase);
  }
  for (const phrase of ['我回房间', '回房休息', '我先回房子里', '回房睡觉', '这球怎么回防', '我想让队友去防守', '我认为对方会主动进攻']) {
    assert.equal(reply('football', '好的', phrase).id, 'football.retry_1', phrase);
  }
  const first = ['好的', '我觉得队友应该回防，我上抢'];
  assert.match(reply('football', ...first).text, /^你想马上把球抢回来。第二题/);
  for (const phrase of ['我不太想射门，传给举手的', '把球分给右侧举手的那个', '传给左边那个举手要球的']) {
    assert.match(reply('football', ...first, phrase).text, /^你把球传给了队友。第三题/, phrase);
  }
  for (const phrase of ['那个举手的', '传给举手的吗', '不想传给右侧举手的那个']) {
    assert.equal(reply('football', ...first, phrase).id, 'football.retry_2', phrase);
  }
});
