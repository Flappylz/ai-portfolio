import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { setImmediate as settle } from 'node:timers/promises';

// Exercise the real form, room and message transitions without network access
// or any audio/canvas devices. Each session may finish *after* it is closed.
const fakes = {
  'audio.js': 'export class ReplyAudio { resume() {} close() {} }',
  'renderer.js': 'export class Portrait {}',
  'speech-motion.js': 'export function warmSpeech() {}',
  'session.js': `
    export const sessions = [];
    export async function prepareCompanion() { return 'local'; }
    export function openMicrophone() { throw new Error('Unexpected microphone access'); }
    export class CompanionSession {
      connectResult = Promise.withResolvers();
      commands = [];
      constructor() { sessions.push(this); }
      connect() { return this.connectResult.promise; }
      command(kind, text) {
        const reply = Promise.withResolvers();
        this.commands.push({ kind, text, reply });
        return reply.promise;
      }
      close() { this.closed = true; }
    }`,
};
const hooks = registerHooks({
  load(url, context, next) {
    const source = url.includes('/src/companion/') && fakes[url.split('/').pop()];
    return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
  },
});
const { bindCompanionEvents } = await import('../src/companion/dialogue.js');
const { sessions } = await import('../src/companion/session.js');
hooks.deregister();

function form(t, phone = false) {
  function element() {
    return {
      children: [], value: '', dataset: {}, setAttribute() {}, toggleAttribute() {},
      focus() { document.activeElement = this; },
      get childElementCount() { return this.children.length; },
      get firstElementChild() { return this.children[0]; },
      get lastElementChild() { return this.children.at(-1); },
      append(...rows) { for (const row of rows) { row.parent = this; this.children.push(row); } },
      remove() { this.parent.children = this.parent.children.filter(el => el !== this); },
      replaceChildren() { this.children = []; },
    };
  }
  const body = element();
  const globals = {
    window: {}, document: { body, activeElement: body, hasFocus: () => true, createElement: element },
    matchMedia: rule => ({ matches: phone && rule === '(max-width: 567px)' }), innerHeight: 568,
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (before) Object.defineProperty(globalThis, name, before);
      else delete globalThis[name];
    });
  }
  const fields = {}, stage = element(), button = element();
  const get = name => fields[name] ??= element();
  get('form').querySelector = () => button;
  stage.querySelector = selector => get(selector.slice('[data-xm-'.length, -1));
  stage.querySelectorAll = () => [];
  const destroy = bindCompanionEvents(stage);
  t.after(destroy);
  return {
    get, button, stage,
    label: () => get('log').lastElementChild?.firstElementChild.textContent,
    submit(text) {
      get('input').value = text;
      get('input').oninput();
      get('form').onsubmit({ preventDefault() {} });
      return sessions.at(-1);
    },
  };
}

test('接通之前取消，保留原句；重发后旧连接不能补发或覆盖新气泡', async t => {
  const { get, submit, label, button } = form(t);
  const first = submit('第一句');
  assert.equal(label(), '你 · 接通后发送');
  assert.equal(get('end-label').textContent, '取消');
  assert.ok(button.disabled);
  get('end').onclick();
  assert.ok(first.closed);
  assert.equal(get('input').value, '第一句');
  assert.equal(document.activeElement, get('input'));
  assert.equal(get('log').childElementCount, 0);
  assert.equal(button.disabled, false);
  const second = submit('换句话');
  first.connectResult.resolve();
  second.connectResult.resolve();
  await settle();
  assert.equal(first.commands.length, 0);
  assert.deepEqual(second.commands.map(c => [c.kind, c.text]), [['text', '换句话']]);
  assert.equal(label(), '你 · 发送中');
  assert.equal(get('end-label').textContent, '结束通话');
  second.commands[0].reply.resolve();
  await settle();
  assert.equal(label(), '你');
  assert.equal(get('log').childElementCount, 1);
});

test('连接失败保留新草稿，已接通但被拒绝的原句可以直接重试', async t => {
  const { get, submit, label, button } = form(t);
  const first = submit('待发送');
  get('input').value = '新草稿';
  first.connectResult.reject(new Error('NO_ROOM'));
  await settle();
  assert.equal(get('input').value, '新草稿');
  assert.equal(label(), '你 · 未发送');
  const second = submit('新草稿');
  second.connectResult.resolve();
  await settle();
  second.commands[0].reply.reject(new Error('BUSY'));
  await settle();
  assert.equal(get('input').value, '新草稿');
  assert.equal(get('log').childElementCount, 0);
  assert.equal(button.disabled, false);
  assert.equal(submit('新草稿'), second);
  await settle();
  assert.equal(second.commands.length, 2);
  second.commands[1].reply.resolve();
  await settle();
  assert.equal(label(), '你');
});

test('提交后挂断保留送达未确认，迟来的回执不得改成成功', async t => {
  const { get, submit, label } = form(t);
  const attempt = submit('发出去了吗');
  attempt.connectResult.resolve();
  await settle();
  get('end').onclick();
  attempt.commands[0].reply.resolve();
  await settle();
  assert.equal(label(), '你 · 送达未确认');
  assert.equal(get('input').value, '发出去了吗');
  assert.equal(get('status').textContent, '对话已结束');
});

test('紧凑手机按需露出首句和失败后的输入框，保留通话控件', async t => {
  const { get, submit } = form(t, true);
  const moves = [];
  window.scrollBy = ({ top }) => moves.push(top);
  get('log').getBoundingClientRect = () => ({ bottom: 632 });
  get('status').getBoundingClientRect = () => ({ top: 410 });
  get('form').getBoundingClientRect = () => ({ bottom: 582 });
  const first = submit('短屏');
  assert.deepEqual(moves, [72]);
  first.connectResult.reject(new Error('NO_ROOM'));
  await settle();
  assert.deepEqual(moves, [72, 22]);
  get('status').getBoundingClientRect = () => ({ top: 12 });
  const second = submit('保留取消按钮');
  assert.deepEqual(moves, [72, 22]);
  get('end').onclick();
  second.connectResult.resolve();
  await settle();
  assert.equal(second.commands.length, 0);
});
