import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createSession } from '../src/bank/session.js';
import { commit } from '../src/bank/ledger.js';

const path = 'public/evidence/bank/observations.json';
const s = createSession({now:new Date(2026,11,26,12)});
const question = async (text, kind) => {
  await s.ask(text);
  assert.equal(s.messages.at(-1).kind,kind);
};
await question('近七天的餐饮支出','bills');
const ids = s.context.ids;
assert.ok(ids.length);
assert.ok(ids.every(id => s.ledger.rows.find(row => row.id === id)?.category === '餐饮'));
await question('第一笔呢','detail');
assert.equal(s.context.ids[0],ids[0]);
const balance = () => s.ledger.balances.daily;
const before = balance(), rows = s.ledger.rows.length;
await question('给林晓转200元','draft');
const first = { ...s.context.draft };
assert.equal(first.amount,20000);
await question('改成20元','draft');
const revised = { ...s.context.draft };
assert.equal(revised.amount,2000);
assert.notEqual(revised.nonce,first.nonce);
s.review();
assert.equal(s.dialog.kind,'review');
s.confirm(first.nonce);
const pending = balance();
assert.equal(pending,before);
assert.equal(s.ledger.receipts.length,0);
const receipt = s.confirm(revised.nonce);
assert.ok(receipt.id);
assert.equal(balance(),before-2000);
s.confirm(revised.nonce);
assert.ok(commit(s.ledger,revised).error);
assert.equal(s.ledger.receipts.length,1);
assert.equal(s.ledger.rows.length-rows,1);
assert.equal(balance(),before-2000);
const evidence = {date:'2026-12-26', fixture:'local simulation', unit:'CNY cents',
  followUp:{matchingRows:ids.length, selected:ids[0]}, initialDraft:first.amount, revisedDraft:revised.amount,
  before, beforeConfirmation:pending, afterReplay:balance(), receipts:s.ledger.receipts.length, newRows:s.ledger.rows.length-rows};
if(process.argv.includes('--write')) await writeFile(path, JSON.stringify(evidence,null,2)+'\n');
assert.deepEqual(JSON.parse(await readFile(path,'utf8')),evidence);
const page=await readFile('evidence/bank/index.html','utf8');
for(const value of [before,balance()]) assert.ok(page.includes((value/100).toFixed(2)));
console.log('Verified follow-up, revised draft, confirmation and duplicate protection.');
