import assert from 'node:assert/strict';
import test from 'node:test';
import { groundedReply, isChineseLeadIn } from './grounded-replies.mjs';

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
  assert.match(reply('football', '好', '先回防', '第一项', 'C').text, /控制节奏。第四题/);
});
