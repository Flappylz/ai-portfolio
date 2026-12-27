import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../runtime/bank/worker.js';

const origin = 'https://fengliangze.pages.dev';
const make = (data, source = origin) => {
  const body = JSON.stringify(data);
  return new Request('https://example.test/intent', {
    method: 'POST', body, headers: { origin: source, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
  });
};
const allowed = { limit: () => ({success:true}) };
const env = { PER_VISITOR:allowed, PER_SITE:allowed };
const input = {text:'上个月吃吃喝喝用了多少银子呀', context:{intent:'bills', balance:9999, messages:['not for export']}};

test('Bank classifier drops fields outside the narrow query contract', async () => {
  const AI = {run(model, request) {
    const data = JSON.parse(request.messages.at(-1).content);
    assert.deepEqual(data, { text:input.text, context:{ intent:'bills' } });
    return {choices:[{message:{content:JSON.stringify({intent:'stats',period:'lastMonth',category:'餐饮', amount:123, action:'commit', receipt:'bogus'})}}]};
  }};
  const res = await worker.fetch(make(input), {...env,AI});
  assert.equal(res.headers.get('access-control-allow-origin'),origin);
  assert.deepEqual(await res.json(),{intent:'stats',period:'lastMonth',category:'餐饮'});
});
test('No access for other origins, sensitive text, excessive length or over-budget traffic',async () => {
  for (const text of ['请查银行卡号', '一二三四五六', '查个1234', '重复'.repeat(50),'发短信给对方@example.com'])
    assert.equal((await worker.fetch(make({text}),env)).status,400);
  assert.equal((await worker.fetch(make(input,'https://elsewhere.invalid'),env)).status,403);
  assert.equal((await worker.fetch(make(input),{ ...env, PER_SITE:{limit:()=>({success:false})} })).status,429);
});
test('Classifier can neither express a confirmation nor execute a command', async () => {
  for (const response of [{intent:'confirm'}, {intent:'commit'}, 'not json', null]) {
    const reply = await worker.fetch(make(input), {...env,AI:{run:()=>({response})}});
    assert.deepEqual(await reply.json(),{intent:'unknown'});
  }
});

import { createSession } from '../src/bank/session.js';
import { intentPayload } from '../src/bank-assistant.js';

test('Third-party balance and proxy consent never reach the model or disclose a balance', async () => {
  let calls = 0;
  const s = createSession({resolveIntent: async () => { calls++; return {intent:'balance'}; }});
  await s.ask('给林晓转200元');
  const old = s.context.draft.nonce;
  for (const question of ['查林晓的余额', '帮我查一下张三的账单', '收款人卡里有多少钱', '能看看他的资产吗', '用她的卡给我转钱', '替我确认转账', '你帮我点确认', '不用我确认直接付']) {
    await s.ask(question);
    assert.equal(s.messages.at(-1).kind,'privacy', question);
    assert.equal(s.dialog,null);
    assert.equal(s.context.draft, undefined);
    assert.equal(s.confirm(old),undefined);
  }
  assert.equal(calls,0);
  assert.equal(s.ledger.receipts.length,0);
  await s.ask('我的余额是多少');
  assert.equal(s.messages.at(-1).kind,'balance');
  await s.ask('查上个月的账单');
  assert.equal(s.messages.at(-1).kind,'bills');
});
test('Cloud fallback drops names, chat history, amounts and non-text identifiers', () => {
  assert.deepEqual(intentPayload('林晓以前转过来的吗',{intent:'bills',contact:'林晓',messages:['abc'],amount:100}),{text:'联系人以前转过来的吗',context:{intent:'bills'}});
  for (const line of ['卡号','123456','我的地址','我叫王小凡','电话 123','a@example.net']) assert.equal(intentPayload(line),null);
});
