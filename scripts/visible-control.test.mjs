import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visibleControl } from '../src/visible-control.js';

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
