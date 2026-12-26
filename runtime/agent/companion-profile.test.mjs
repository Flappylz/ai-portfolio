import test from 'node:test';
import assert from 'node:assert/strict';
import { spokenDialogue, companionControls, companionMetadata, companionPrompt, companionVoice, companionLimit, maxMessage } from './companion-profile.mjs';

const sessionId = 'c0ed2f80-1212';
const inbound = { sessionId, scenario: 'carrier', direction: 'inbound', voiceConfig: { systemPrompt: companionPrompt } };
test('only the explicit signed companion preset selects Xiao Guan', () => {
  const input = { ...inbound, voiceConfig: { ...inbound.voiceConfig, maxCallTime: 3600,
    speculativeLookup: true, groundedFastPath: true, slowReasoningEffort: 'low' } };
  const output = companionMetadata(input);
  assert.equal(output.scenario, 'companion');
  assert.equal(output.voiceId, companionVoice);
  assert.equal(output.voiceConfig.maxCallTime, companionLimit);
  assert.equal(output.voiceConfig.groundedFastPath, false);
  assert.equal(output.voiceConfig.speculativeLookup, false);
  assert.equal(input.scenario, 'carrier');
  assert.equal(input.voiceConfig.maxCallTime, 3600);
  for (const other of [
    { ...inbound, voiceConfig: { systemPrompt: '请参考 ' + companionPrompt } },
    { ...inbound, scenario: 'football' }, { ...inbound, direction: 'outbound' }, { scenario: 'carrier' }, {},
  ]) assert.equal(companionMetadata(other), other);
});
function fixture() {
  const events = [];
  let now = 0;
  const handler = companionControls(sessionId, {
    interrupt({ force }) { events.push(['stop', force]); },
    generateReply({ userInput }) { events.push(['text', userInput]); },
    say(text) { events.push(['hello', text]); },
  }, () => now);
  const send = (type, seq, text, overrides) => handler({
    callerIdentity: 'visitor-' + sessionId.slice(0, 8),
    payload: JSON.stringify({ type, seq, text, sessionId }), ...overrides,
  });
  return { events, send, advance: ms => { now += ms; } };
}
test('a first typed turn has no greeting and an interrupted turn never replays', async () => {
  const {events, send, advance} = fixture();
  assert.equal(await send('text', 1, '  今天过得怎么样？ '), 'accepted');
  assert.deepEqual(events, [['stop', true], ['text', '今天过得怎么样？']]);
  assert.equal(await send('text', 1, '今天过得怎么样？'), 'invalid');
  assert.equal(await send('text', 2, '你好'), 'busy');
  assert.equal(await send('interrupt', 3), 'stopped');
  assert.equal(await send('greet', 4), 'invalid');
  advance(501);
  assert.equal(await send('text', 5, '再聊一会'), 'accepted');
  assert.deepEqual(events.map(([key]) => key), ['stop','text','stop','stop','text']);
});
test('wrong visitors, session IDs, oversized and malformed turns cannot generate speech', async () => {
  const { events, send } = fixture();
  for (const change of [{ callerIdentity: 'visitor-other' }, { payload: 'nope' }, { payload: 'null' },
    { payload: JSON.stringify({ type:'text', seq:1, sessionId:'another', text:'例' }) },
    { payload: 'x'.repeat(1601) }]) assert.equal(await send('text', 1, '例', change), 'invalid');
  for (const input of ['', '   ', null, {}, '哦'.repeat(maxMessage + 1)]) {
    assert.equal(await send('text', 1, input), 'invalid');
  }
  assert.deepEqual(events, []);
  assert.equal(await send('greet', 1), 'speaking');
  assert.equal(await send('greet', 2), 'invalid');
  assert.equal(events.length, 1);
});
test('there is a per-room bound on typed requests, but stop is always available', async () => {
  const { send, advance } = fixture();
  for (let seq = 1; seq <= 32; seq++) {
    assert.equal(await send('text', seq, '想继续聊聊'), 'accepted');
    advance(1000);
  }
  assert.equal(await send('text', 33, '最后一个问题'), 'limit');
  assert.equal(await send('interrupt', 34), 'stopped');
});

test('a streamed stage direction reaches neither speech nor transcript, while ordinary parentheses survive', async () => {
  const model = text => ({ id: 'r', delta: { role: 'assistant', content: text } });
  const usage = { id: 'r', usage: { totalTokens: 9 } };
  const input = [model('（'), model('点头'), model('） '), model('先说'), model('日活（D'), model('AU）。'),
    model('我听着。'), usage];
  const stream = spokenDialogue(ReadableStream.from(input));
  assert.deepEqual(await Array.fromAsync(stream),
    [model('先说'), model('日活'), model('（DAU）。'), model('我听着。'), usage]);
  assert.equal(input[3].delta.content, '先说');
  for (const [source, expected] of [
    ['点头，先缓一下。','先缓一下。'],
    ['  眨眼。接下来想聊什么？','接下来想聊什么？'],
    ['点头之交是什么意思？','点头之交是什么意思？'],
    ['你可以点头，示意自己在听。','你可以点头，示意自己在听。'],
    ['微笑','微笑'],
    ['（轻轻点了点头） 说说你的想法。', '说说你的想法。'],
    ['好呀。*眨眼* 还想聊点什么？','好呀。还想聊点什么？'],
    ['【微笑】(摇头)你先说。','你先说。'],
    ['下面用括号（演示一次没有结束的输入', '下面用括号（演示一次没有结束的输入'],
    ['在面试中（比如讨论点头之交）需要举例。','在面试中（比如讨论点头之交）需要举例。'],
  ]) assert.equal((await Array.fromAsync(spokenDialogue(ReadableStream.from([...source])))).join(''), expected);
  assert.equal(spokenDialogue(null), null);
});
