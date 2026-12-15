import { icon } from '../icons.js';
import { policy } from './policy.js';
import { advance, begin, check, clock, dateLabel, dayLabel, hourLabel, requests } from './reschedule-model.js';

function verdict(state) {
  const { event, request } = state;
  if (event === 'confirm') return ['已模拟改期', '预约已更新，同款相机已预留。取机时请出示预约码。'];
  if (event === 'handoff') return ['已转人工', '原预约仍然有效。等店员核实后，再和客户商量方案。'];
  if (event === 'decline') return ['已退回申请', '已保留原预约和免费改期次数，没有占用新时段的库存。'];
  switch (check(state)) {
    case 'tooLate':
      return ['需要店员处理', `距原取机只有 ${request.pickup - clock} 小时，未满 ${policy.cutoffHours} 小时。选更晚的日期也不能延长申请期限。`];
    case 'used':
      return ['需要店员处理', `每单可免费改期 ${policy.maxChanges} 次，这笔订单已经用完。请店员核实后再答复。`];
    case 'out':
      if (!state.stock.some(units => units > 0)) return ['两个时段都已约满', '原预约保留，未扣改期次数。请转人工联系客户，另选取机时间。'];
      if (event === 'race') return ['库存刚刚变动', '最后一台已被订走，原预约保留，未扣改期次数。可以改选另一个时段。'];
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
      <span class="rs-slot">${dayLabel(option)} <b>${hourLabel(option)}</b></span>
      <span class="rs-availability">${i ? '备选' : '首选'} · ${label}${selected ? icon('check',17) : ''}</span>
    </button>`;
  }).join('');
}

function action(id, label, primary = false) {
  return `<button type="button" class="${primary ? 'button primary' : ''}" data-rs="${id}">${label}</button>`;
}

function pickup(title, time) {
  return `<div><div class="lab-label">${title}</div><div class="rs-day">${dayLabel(time)} <b>${hourLabel(time)}</b></div></div>`;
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
  return `<a class="text-link" data-eval-link href="#/apps/evaluation?sample=${topic[0]}">评测「${topic[1]}」的客服回复 ${icon('arrow')}</a>`;
}

function summary(state) {
  const { closed, event, request, choice, booking } = state;
  const ready = !closed && check(state) === 'ready';
  const saved = event === 'confirm';
  const [title, note] = verdict(state);
  const times = closed && !saved
    ? pickup('保留原取机时间', booking.pickup)
    : `${pickup('原取机时间', request.pickup)}${icon('arrow',22)}${pickup(saved ? '新取机时间' : '拟改为', request.options[choice])}`;
  let actions = action('handoff', '转人工处理', true);
  if (closed) actions = action('next', '查看下一笔 ' + icon('arrow'), true);
  else if (ready) actions = action('confirm', '确认改期', true) + action('decline', '退回申请');
  const tone = saved ? 'lab-good' : closed ? 'lab-muted' : 'lab-warn';
  return `<section class="rs-summary lab-feedback" aria-label="改期方案">
    <h3 data-rs-heading tabindex="-1" class="lab-status ${tone}">${title}</h3>
    <div class="rs-diff">${times}</div>
    <p>${note}</p>
  </section>
  <div class="lab-row rs-actions">
    ${actions}
    ${ready ? '<button type="button" class="lab-link" data-rs="race">模拟确认时缺货</button>' : ''}
    ${assessmentLink(state)}
  </div>`;
}

function customer(state) {
  const { request } = state;
  return `<section class="lab-panel lab-stack" aria-labelledby="rs-title">
    <div class="lab-row lab-between">
      <h2 id="rs-title">改期申请</h2>
      <button type="button" class="lab-link" data-rs="reset">${icon('refresh',16)} 重置本单</button>
    </div>
    <div class="lab-presets rs-orders" role="group" aria-label="切换模拟申请">
      ${requests.map((item, i) => `<button type="button" data-rs="order" data-index="${i}"
        aria-pressed="${item === request}" aria-label="${item.label}，${item.name}的申请">${item.label.replace(/^(提前|只剩) /,'剩 ').replace('已改过一次','已改一次')}</button>`).join('')}
    </div>
    <div class="rs-customer">
      <div class="lab-row lab-between">
        <h3>${request.name} · ${request.camera}</h3>
        <span class="lab-muted">订单 ${request.id}</span>
      </div>
      <p>“${request.message}”</p>
    </div>
    <div class="rs-choices" role="group" aria-label="选择客户接受的取机时段">${choices(state)}</div>
    ${summary(state)}
  </section>`;
}

function review(state) {
  const { request, choice, stock, booking, event } = state;
  const hours = request.pickup - clock;
  const reserved = event === 'confirm';
  const changes = reserved ? `本次已用 ${booking.changes} 次` : `已用 ${booking.changes} 次`;
  const inventory = reserved ? '已预留 1 台' : stock[choice] ? `可订 ${stock[choice]} 台` : '已约满';
  const facts = [
    ['申请时限', `至少提前 ${policy.cutoffHours} 小时`, `提前 ${hours} 小时`, hours >= policy.cutoffHours],
    ['免费次数', `每单最多 ${policy.maxChanges} 次`, changes, request.changes < policy.maxChanges],
    ['同款库存', dateLabel(request.options[choice]), inventory, reserved || stock[choice] > 0]
  ];
  return `<div class="lab-row lab-between">
    <h2 class="lab-title" id="rs-review-title">${icon('list',24)} 订单复核</h2>
    <span class="lab-muted">规则 v${policy.version}</span>
  </div>
  <dl class="rs-facts">${facts.map(([title, rule, detail, valid], i) => `<div>
    <dt><span aria-hidden="true">0${i + 1}</span>${title}<small>${rule}</small></dt>
    <dd class="lab-status ${valid ? 'lab-good' : 'lab-warn'}"><span class="sr-only">${valid ? '通过' : '需复核'}，</span>${detail}</dd>
  </div>`).join('')}</dl>`;
}

function replay(frames, cursor, open) {
  const count = frames.length;
  const frame = frames[cursor];
  const [title, reason] = verdict(frame);
  const step = { start: '读取申请', choose: '改选并复核', race: '提交前复查', confirm: '确认并改期', decline: '退回申请', handoff: '转给店员' }[frame.event];
  return `<details class="lab-details rs-replay" ${open ? 'open' : ''}>
    <summary>${icon('refresh',20)} 回看处理记录 <span class="lab-muted">${count} 步</span></summary>
    <div class="lab-stack">
      <div class="lab-row lab-between">
        <strong>第 ${cursor + 1} 步 · ${step}</strong>
        ${count > 1 ? `<div class="lab-row" role="group" aria-label="只读回放">
          <button type="button" data-rs="prevStep" ${cursor === 0 ? 'disabled' : ''}>上一步</button>
          <button type="button" data-rs="nextStep" ${cursor === count - 1 ? 'disabled' : ''}>下一步</button>
        </div>` : ''}
      </div>
      <p>${title}。${reason}</p>
      <dl class="rs-history">
        <div><dt>拟选时段</dt><dd>${dateLabel(frame.request.options[frame.choice])}</dd></div>
        <div><dt>当时预约</dt><dd>${dateLabel(frame.booking.pickup)}</dd></div>
        <div><dt>已改次数</dt><dd>${frame.booking.changes} 次</dd></div>
      </dl>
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
    body.innerHTML = `<div class="lab-split">
      ${customer(state)}
      <section class="lab-panel lab-stack" aria-labelledby="rs-review-title">
        ${review(state)}
        ${replay(frames, cursor, open)}
        <p class="lab-muted">模拟门店时间 ${dateLabel(clock)}</p>
      </section>
    </div>`;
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
      focus = `[data-rs="order"][data-index="${active}"]`;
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
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'nearest' });
  }

  render(false);
  body.addEventListener('click', onClick);
  return () => body.removeEventListener('click', onClick);
}
