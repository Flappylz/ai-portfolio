import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visibleControl } from '../src/visible-control.js';
import { settingsDialog } from '../src/settings-dialog.js';

const selector = '[data-open-voice-settings]';
function panel(...controls) {
  return {
    contains: candidate => controls.includes(candidate),
    querySelectorAll(query) {
      assert.equal(query, selector);
      return controls;
    }
  };
}

test('切换手机与桌面布局后，焦点跟随当前可见的设置按钮', () => {
  const phone = { offsetWidth: 64 };
  const desktop = { offsetWidth: 0 };
  const root = panel(phone, desktop);
  assert.equal(visibleControl(root, selector, phone), phone);
  phone.offsetWidth = 0;
  desktop.offsetWidth = 176;
  assert.equal(visibleControl(root, selector, phone), desktop);
  desktop.offsetWidth = 0;
  phone.offsetWidth = 64;
  assert.equal(visibleControl(root, selector, desktop), phone);
});

test('页面刷新后忽略旧控件和禁用控件，离开页面时不抢焦点', () => {
  const previous = { offsetWidth: 64 };
  const replacement = { offsetWidth: 64 };
  const root = panel({ disabled: true, offsetWidth: 64 }, replacement);
  assert.equal(visibleControl(root, selector, previous), replacement);
  assert.equal(visibleControl(panel(), selector, previous), undefined);
});

function settings() {
  const events = [];
  const initial = { offsetWidth: 96, focus: () => events.push('focus') };
  const updated = { offsetWidth: 96, focus: () => events.push('replacement') };
  const dialog = Object.assign(new EventTarget(), {
    open: false, ownerDocument: panel(initial),
    showModal() { this.open = true; },
    close() { this.open = false; } // no 'close' event until the next rendering opportunity
  });
  const view = settingsDialog(dialog, () => events.push('stop'));
  const signal = view.open(initial);
  signal.addEventListener('abort', () => events.push('abort'));
  return { events, initial, updated, dialog, view, signal };
}

test('后台关闭设置立即停止试听、取消请求，焦点回到重绘后的按钮', () => {
  const { dialog, view, updated, events } = settings();
  dialog.ownerDocument = panel(updated);
  view.close();
  assert.equal(dialog.open, false);
  assert.deepEqual(events, ['abort', 'stop', 'replacement']);
  dialog.dispatchEvent(new Event('close'));
  assert.equal(events.length, 3);
});

test('键盘取消立即清理，延迟到达的关闭事件不打断重新打开的设置', () => {
  const { dialog, view, initial, events } = settings();
  const esc = new Event('cancel', { cancelable: true });
  dialog.dispatchEvent(esc);
  assert.equal(esc.defaultPrevented, true);
  assert.equal(dialog.open, false);
  assert.deepEqual(events, ['abort', 'stop', 'focus']);
  const next = view.open(initial);
  dialog.dispatchEvent(new Event('close'));
  assert.equal(next.aborted, false);
  assert.equal(dialog.open, true);
  assert.equal(events.length, 3);
  view.close(false);
  assert.equal(next.aborted, true);
  assert.deepEqual(events, ['abort', 'stop', 'focus', 'stop']);
});

test('直接关闭系统对话框也会清理，切换路由则不抢新页面的焦点', () => {
  const first = settings();
  first.dialog.close();
  first.dialog.dispatchEvent(new Event('close'));
  assert.deepEqual(first.events, ['abort', 'stop', 'focus']);
  const next = settings();
  next.view.close(false);
  next.dialog.dispatchEvent(new Event('close'));
  assert.deepEqual(next.events, ['abort', 'stop']);
});
