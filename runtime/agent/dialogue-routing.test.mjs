import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatContext, initializeLogger, llm } from '@livekit/agents';
import { astra, flash, directFlash } from './voice-profile.mjs';
import { CallModels, DialogueLLM, quotaFailure } from './dialogue-routing.mjs';

initializeLogger({ pretty: false, level: 'silent' });
test('Flash has different model identifiers at DeepSeek and at LiveKit Inference', () => {
  assert.equal(directFlash, 'deepseek-flash');
  assert.equal(flash, 'deepseek-ai/deepseek-v4.1-flash');
  assert.notEqual(directFlash, flash.split('/')[1]);
});
const sessionId = 'aa998877-1234';
const visitor = 'visitor-aa998877';
const createCtx = () => {
  const chatCtx = ChatContext.empty();
  chatCtx.addMessage({ role: 'user', content: '示例' });
  return { chatCtx };
};
const quota = { statusCode: 429, body: { message: 'not-for-room' } };
const say = content => ({ id: 'reply', delta: { role: 'assistant', content } });

function fixture(answer, overrides = {}) {
  const calls = [], errors = [], notices = [], closed = [], metrics = [];
  const plan = new CallModels({ sessionId, onFallback: data => notices.push(data), ...overrides });
  function lane(name) {
    const model = new DialogueLLM(plan, name, id => {
      class Fake extends llm.LLM {
        chat(request) {
          const number = calls.push([name, id]);
          const emitter = this;
          assert.equal(request.connOptions.maxRetry, 0);
          return {
            async *[Symbol.asyncIterator]() {
              yield* answer(id, error => emitter.emit('error', { error }), number, request);
            },
            close() { closed.push(number); },
          };
        }
      }
      return { client: new Fake() };
    }, () => 'test');
    model.on('error', e => errors.push(e.error.message));
    model.on('metrics_collected', e => metrics.push(e.metadata.modelName));
    return model;
  }
  return { plan, fast: lane('fast'), slow: lane('slow'), calls, errors, notices, closed, metrics };
}

test('只接受当前访客在首轮前确认一次的模型选择', () => {
  const plan = new CallModels({ sessionId });
  const request = { sessionId, fastModel: flash, slowModel: astra };
  const send = (data, callerIdentity = visitor) => plan.configure({ callerIdentity, payload: JSON.stringify(data) });
  assert.equal(send(request, 'visitor-other'), null);
  assert.equal(send({ ...request, sessionId: 'wrong' }), null);
  assert.equal(send({ ...request, fastModel: 'unsafe/custom' }), null);
  assert.equal(send({ ...request, slowModel: 'unsafe/custom' }), null);
  assert.equal(plan.configure({ callerIdentity: visitor, payload: '{' }), null);
  assert.deepEqual(plan.current(), { fastModel: astra, slowModel: astra });
  assert.deepEqual(send(request), { fastModel: flash, slowModel: astra });
  assert.equal(send(request), null);
});

test('识别被 SDK 包装的配额、余额与速率限制；普通网络或配置错误不换模型', () => {
  for (const error of [quota, { status: 402 }, { cause: { body: { error: { code: 'credit_balance_exhausted' } } } },
    { code: 'billing_hard_limit_reached' }, { type: 'insufficient_quota' }, { message: 'RATE_LIMIT_EXCEEDED' },
    { statusCode: 403, body: 'insufficient balance' }]) assert.ok(quotaFailure(error));
  for (const error of [null, { status: 401 }, { status: 500 }, new Error('network failure'), { status: 400, message: 'invalid token' }]) {
    assert.equal(quotaFailure(error), false);
  }
});

test('Astra 正常时只调用一次，保留原始上下文和工具选择', async () => {
  const request = { ...createCtx(), toolChoice: 'none' };
  const run = fixture(async function* (id, fail, n, actual) {
    assert.equal(actual.chatCtx, request.chatCtx);
    assert.equal(actual.toolChoice, request.toolChoice);
    yield say('正常');
  });
  run.fast.prewarm();
  assert.equal((await run.fast.chat(request).collect()).text, '正常');
  assert.deepEqual(run.calls, [['fast', astra]]);
  assert.deepEqual(run.notices, []);
  assert.deepEqual(run.errors, []);
  assert.deepEqual(run.metrics, [astra]);
  await run.fast.aclose();
});

test('只产生元数据后收到额度错误，同轮切换并让后续核验复用 Flash，下一通恢复默认', async () => {
  const run = fixture(async function* (model, fail) {
    if (model === astra) {
      yield { id: 'ignore', delta: { role: 'assistant', extra: { marker: 'old' } } };
      fail(quota);
      return;
    }
    yield say('新回答');
  });
  const reply = await run.fast.chat(createCtx()).collect();
  assert.equal(reply.text, '新回答');
  assert.equal(reply.extra?.marker, undefined);
  await run.slow.chat(createCtx()).collect();
  assert.deepEqual(run.calls, [['fast', astra], ['fast', flash], ['slow', flash]]);
  assert.deepEqual(run.errors, []);
  assert.deepEqual(run.metrics, [flash, flash]);
  assert.deepEqual(run.notices, [{ fastModel: flash, slowModel: flash }]);
  assert.equal(new CallModels({ sessionId }).fastModel, astra);
});

test('核验先受限时也切换对话。多路并发仅通知一次', async () => {
  const run = fixture(async function* (id) {
    if (id === astra) { await new Promise(r => setImmediate(r)); throw { status: 402 }; }
    yield say('ok');
  });
  const results = await Promise.all([run.slow, run.fast].map(m => m.chat(createCtx()).collect()));
  assert.ok(results.every(x => x.text === 'ok'));
  assert.equal(run.notices.length, 1);
  assert.equal(run.calls.filter(([, m]) => m === flash).length, 2);
  assert.deepEqual(run.errors, []);
});

test('即使晚到的错误为 429，也不重播已输出的文字或工具调用', async () => {
  for (const chunk of [say('已发出'), { id: 'call', delta: { role: 'assistant', toolCalls: [
    { type: 'function_call', name: 'request_human_handoff', callId: 'demo', args: '{}' },
  ] } }]) {
    const run = fixture(async function* (id, fail) { yield chunk; fail(quota); });
    const seen = [];
    for await (const item of run.fast.chat(createCtx())) seen.push(item);
    assert.deepEqual(seen, [chunk]);
    assert.equal(run.calls.length, 1);
    assert.deepEqual(run.errors, []);
    assert.equal(run.plan.fastModel, flash);
  }
});

test('认证错误、空回答、两边额度都不足时安全失败，禁止反复重试', async () => {
  for (const [error, attempts] of [[{ statusCode: 401, message: 'private' }, 1], [null, 1], [quota, 2]]) {
    const run = fixture(async function* (id, fail) { if (error) fail(error); });
    const result = await run.fast.chat(createCtx()).collect();
    assert.equal(result.text, '');
    assert.equal(run.calls.length, attempts);
    assert.deepEqual(run.errors, ['REPLY_UNAVAILABLE']);
    assert.ok(!JSON.stringify(run.notices).includes('private'));
  }
});

test('网络抖动只重试原模型一次，手选 Flash 不会尝试 Astra', async () => {
  const run = fixture(async function* (id, fail, number) {
    if (number === 1) throw { retryable: true, statusCode: 503 };
    yield say('恢复');
  }, { fastModel: flash });
  assert.equal((await run.fast.chat(createCtx()).collect()).text, '恢复');
  assert.deepEqual(run.calls, [['fast', flash], ['fast', flash]]);
  assert.deepEqual(run.notices, []);
});

test('中断时关闭请求，迟到的配额错误不能触发补答', async () => {
  let release, markStarted;
  const started = new Promise(r => { markStarted = r; });
  const gate = new Promise(r => { release = r; });
  const run = fixture(async function* (id, fail) { markStarted(); await gate; fail(quota); yield say('迟到'); });
  const stream = run.fast.chat(createCtx());
  const collected = stream.collect();
  await started;
  stream.close();
  release();
  assert.equal((await collected).text, '');
  await new Promise(r => setImmediate(r));
  assert.equal(run.calls.length, 1);
  assert.ok(run.closed.length > 0);
  assert.deepEqual(run.notices, []);
  assert.deepEqual(run.errors, []);
});

test('已输出一部分的核验遇到限额时，标记该结果不可采纳', async () => {
  const run = fixture(async function* (_, fail) { yield say('部分'); fail(quota); });
  const reply = run.slow.chat(createCtx());
  await reply.collect();
  assert.equal(reply.failed, true);
  assert.equal(run.calls.length, 1);
  assert.equal(run.plan.fastModel, flash);
  assert.deepEqual(run.errors, ['REPLY_UNAVAILABLE']);
});
