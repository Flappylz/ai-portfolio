import { policy } from './policy.js';
import { advance, begin, check, clock, dateLabel, dayLabel, hourLabel, requests } from './reschedule-model.js';

function verdict(state) {
  const { event, request } = state;
  if (event === 'confirm') return ['已模拟改期', '预约已更新，同款相机已预留。取机时请出示预约码。'];
  if (event === 'handoff') return ['已转人工', '原预约仍然有效。等店员核实后，再和客户商量方案。'];
  if (event === 'decline') return ['已退回申请', '已保留原预约和免费改期次数，没有占用新时段的库存。'];
  if (event === 'race') return ['库存刚刚变动', '提交前复查发现最后一台已被订走。原预约保留，未扣改期次数。'];
  switch (check(state)) {
    case 'tooLate':
      return ['需要店员处理', `距原取机只有 ${request.pickup - clock} 小时，未满 ${policy.cutoffHours} 小时。选更晚的日期也不能延长申请期限。`];
    case 'used':
      return ['需要店员处理', `每单可免费改期 ${policy.maxChanges} 次，这笔订单已经用完。请店员核实后再答复。`];
    case 'out':
      if (!state.stock.some(units => units > 0)) return ['两个时段都已约满', '原预约没有变动。请店员联系客户，另选取机时间。'];
      return ['同款已约满', '可以改选客户接受的另一个时段，也可以交给店员处理。原预约仍然有效。'];
    default:
      return ['等待人工确认', `符合提前 ${policy.cutoffHours} 小时申请的要求，同款有货。确认后会用掉 1 次免费改期机会。`];
  }
}

function choices(state) {
  const { request, choice, stock, closed } = state;
  return request.options.map((option, i) => {
    const selected = i === choice;
    const count = stock[i];
    const reserved = selected && state.event === 'confirm';
    const label = reserved ? '已预留' : count ? `余 ${count} 台` : '已约满';
    return `<button type="button" data-rs="choose" data-index="${i}" aria-pressed="${selected}" ${closed ? 'disabled' : ''}>
      <span class="rs-slot">${dayLabel(option)} <span>${hourLabel(option)}</span></span>
      <span class="lab-label">${i ? '备选' : '首选'} · <span class="${count || reserved ? 'lab-good' : 'lab-warn'}">${label}</span></span>
    </button>`;
  }).join('');
}

function customer(state) {
  const { request } = state;
  return `<section class="lab-panel lab-stack" aria-label="客户申请">
    <div class="lab-row rs-between">
      <h2>${request.name}的申请</h2>
      <span class="lab-muted">订单 ${request.id} · ${request.camera}</span>
    </div>
    <p>“${request.message}”</p>
    <div>
      <div class="lab-label">${state.closed ? '客户接受的时段' : '选择客户接受的时段'}</div>
      <div class="rs-choices" role="group" aria-label="取机时段">${choices(state)}</div>
    </div>
    <div class="rs-facts lab-row rs-between">
      <span>申请时距取机 <strong>${request.pickup - clock} 小时</strong></span>
      <span>已改期 <strong>${state.booking.changes} / ${policy.maxChanges} 次</strong></span>
    </div>
  </section>`;
}

function action(id, label, primary = false) {
  return `<button type="button" class="${primary ? 'primary' : ''}" data-rs="${id}">${label}</button>`;
}

function pickup(title, time) {
  return `<div><div class="lab-label">${title}</div><div class="rs-day">${dayLabel(time)}</div><b>${hourLabel(time)}</b></div>`;
}

function assessmentLink(state) {
  const { request, event } = state;
  const condition = event === 'confirm' ? 'approval' : check(state);
  const topic = {
    approval: ['approval', '跳过人工确认'],
    ready: request.pickup - clock === policy.cutoffHours ? ['eligible', '提前 24 小时'] : ['approval', '跳过人工确认'],
    tooLate: ['late', '提前 18 小时'],
    used: ['repeat', '再次改期'],
    out: ['stock', '同款缺货']
  }[condition];
  return `<a class="text-link" data-eval-link href="#/apps/evaluation?sample=${topic[0]}">评测「${topic[1]}」的客服回复 →</a>`;
}

function summary(state) {
  const { closed, event, request, choice, booking } = state;
  const ready = check(state) === 'ready';
  const saved = event === 'confirm';
  const [title, note] = verdict(state);
  const times = closed && !saved
    ? pickup('保留原取机时间', booking.pickup)
    : `${pickup('原取机时间', request.pickup)}<span aria-hidden="true">→</span>${pickup(saved ? '新取机时间' : '拟改为', request.options[choice])}`;
  let actions = action('handoff', '转人工处理', true);
  if (closed) actions = action('next', '查看下一笔', true);
  else if (ready) actions = action('confirm', '确认改期', true) + action('decline', '退回申请');
  return `<section class="lab-panel lab-stack" aria-label="改期复核">
    <h2 data-rs-heading tabindex="-1"><span class="${ready || saved ? 'lab-good' : 'lab-warn'}">${title}</span></h2>
    <div class="rs-diff">${times}</div>
    <p>${note}</p>
    <div class="lab-row rs-actions">
      ${actions}
      ${!closed && ready ? '<button type="button" class="lab-link" data-rs="race">模拟确认时缺货</button>' : ''}
    </div>
    ${assessmentLink(state)}
  </section>`;
}

function replay(frames, cursor, open) {
  const count = frames.length;
  const frame = frames[cursor];
  const [title, reason] = verdict(frame);
  const step = { start: '读取申请', choose: '改选并复核', race: '写入前复查', confirm: '确认并改期', decline: '退回申请', handoff: '转给店员' }[frame.event];
  return `<details class="rs-replay" ${open ? 'open' : ''}>
    <summary>回看处理记录（${count} 步）</summary>
    <div class="lab-stack">
      <div class="lab-row rs-between">
        <strong>第 ${cursor + 1} 步 · ${step}</strong>
        ${count > 1 ? `<div class="lab-row" role="group" aria-label="只读回放">
          <button type="button" data-rs="prevStep" ${cursor === 0 ? 'disabled' : ''}>上一步</button>
          <button type="button" data-rs="nextStep" ${cursor === count - 1 ? 'disabled' : ''}>下一步</button>
        </div>` : ''}
      </div>
      <p>${title}。${reason}</p>
      <span class="lab-muted">拟选 ${dateLabel(frame.request.options[frame.choice])} · 当时订单 ${dateLabel(frame.booking.pickup)} · 已改期 ${frame.booking.changes} 次</span>
    </div>
  </details>`;
}

export function mount(host, query = new URLSearchParams()) {
  const histories = requests.map(request => [begin(request)]);
  let active = Math.max(0, requests.findIndex(request => request.id === query.get('order')));
  let cursor = 0;
  host.innerHTML = `<div class="reschedule-lab"><div class="lab-stack" data-rs-body></div>
    <span class="sr-only" role="status" aria-atomic="true"></span></div>`;
  const body = host.querySelector('[data-rs-body]');
  const notice = host.querySelector('[role="status"]');

  function render(open) {
    const frames = histories[active];
    const state = frames.at(-1);
    body.innerHTML = `<div class="rs-orders" role="group" aria-label="切换模拟申请">
      ${requests.map((item, i) => `<button type="button" data-rs="order" data-index="${i}" aria-pressed="${i === active}">${item.label}</button>`).join('')}
    </div>
    <div class="lab-split">${customer(state)}${summary(state)}</div>
    <div class="lab-row rs-between">
      <span class="lab-label">模拟门店时间 ${dateLabel(clock)} · 规则 ${policy.version}</span>
      <button type="button" class="lab-link" data-rs="reset">重置本单</button>
    </div>
    ${replay(frames, cursor, open)}`;
  }

  function onClick(e) {
    const button = e.target.closest('button[data-rs]');
    if (!button || button.disabled || !body.contains(button)) return;
    const event = button.dataset.rs;
    const index = Number(button.dataset.index);
    const frames = histories[active];
    let open = body.querySelector('details').open;
    let focus = '[data-rs-heading]';
    let announcement = '';
    if (event === 'order' || event === 'next') {
      if (event === 'order' && index === active) return;
      active = event === 'next' ? (active + 1) % requests.length : index;
      cursor = histories[active].length - 1;
      focus = `[data-rs="order"][data-index="${active}"]`;
      open = false;
      announcement = `已选择订单 ${requests[active].id}，${verdict(histories[active][cursor])[0]}`;
    } else if (event === 'reset') {
      histories[active] = [begin(requests[active])];
      cursor = 0;
      open = false;
      announcement = '本单已重置';
    } else if (event === 'prevStep' || event === 'nextStep') {
      cursor += event === 'prevStep' ? -1 : 1;
      focus = `[data-rs="${event}"]:not(:disabled)`;
      announcement = `记录第 ${cursor + 1} 步，${verdict(frames[cursor])[0]}`;
    } else {
      const latest = frames.at(-1);
      const next = advance(latest, event, index);
      if (next === latest) return;
      cursor = frames.push(next) - 1;
      if (event === 'choose') {
        focus = `[data-rs="choose"][data-index="${index}"]`;
        announcement = verdict(next).join('。');
      }
    }
    render(open);
    notice.textContent = announcement;
    const target = body.querySelector(focus) || body.querySelector('.rs-replay button:enabled');
    target?.focus();
  }

  render(false);
  body.addEventListener('click', onClick);
  return () => body.removeEventListener('click', onClick);
}
