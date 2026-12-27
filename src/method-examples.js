import { submitTextTurn, startTextDemo } from './text-demo.js';
import { bindStudy, studyView } from './motion-study.js';
import { textAction } from './football/actions.js';
import { plays } from './football/scenes.js';
import { rounds } from '../runtime/agent/football-rounds.mjs';
import { asset, esc } from './template.js';

const examples = {
  source: {
    title: '试着改一句口播',
    options: [
      ['转述标题', '「这段访谈的标题里说，写代码并非开发中最难的事。」', '能核对到标题。范围限定在这期访谈。'],
      ['接着追问', '「在这位嘉宾看来，究竟哪一步更难？」', '可以保留。听众能分辨这是主播提出的问题。'],
      ['替嘉宾作答', '「嘉宾认为，最难的其实是沟通。」', '删掉这句。简介没给出这个答案，得回到原片核对。'],
    ],
  },
  quality: {
    title: '同一句面试题，左右对照看',
    options: [
      ['整段回放', '先按正常速度看一遍。', '左边是调整前，右边是调整后。两边用同一段声音和头部动作离线重绘，先记下让你分心的时刻。', 0],
      ['外卖', '「卖」字开头，双唇该短暂合拢。', '观察嘴唇再张开时，嘴角有没有突然上扬，下巴有没有跟着猛收。', 4.2],
      ['百分之二十', '数字连着读，听声音再看嘴。', '留意「百」的闭唇与「十」的收尾。过度平滑会让嘴跟不上声音，甚至错过闭唇。', 7.2],
    ],
  },
  scene: {
    title: '同一次反击，试试四种回答',
    options: [['传还是射？'], ...rounds[1].choices.map(label => [label]), ['带球突破']],
  },
  vote: {
    title: '用第一题的计分规则试一句',
    options: [['不回防，先反抢'], ['队友上抢，我回防'], ['回防还是反抢？']],
  },
  confirm: {
    title: '模拟账本 · 对比三次提交',
    options: [['用旧卡确认'], ['确认新金额'], ['重试新卡']],
  },
};

// Begin each sample at the same possession. Use the app's scorer and
// replay mapping so mentioning both options cannot win a point.
export function possession(text) {
  const before = submitTextTurn('football', startTextDemo('football'), rounds[0].choices[0]);
  const after = submitTextTurn('football', before, text);
  const clip = textAction(before, after);
  return { clip, label: after.answers[1]?.label };
}

export function scoreExample(text) {
  const state = submitTextTurn('football', startTextDemo('football'), text);
  const choice = state.answers[0];
  if (!choice) return ['本题未计分', state.note];
  return [choice.label + ' +1', '识别到「' + choice.fragment + '」，' +
    (choice.ordinal ? '对应的动作是「' + choice.action + '」。' : '只为这一个动作计分。')];
}

// Exhaustive enumeration of button paths, not an estimate of a population.
export function outcomes() {
  let states = [startTextDemo('football')];
  for (const { choices } of rounds) {
    states = states.flatMap(state => choices.map(choice => submitTextTurn('football', state, choice)));
  }
  const totals = new Map();
  for (const { answers } of states) {
    const counts = new Map();
    for (const { label } of answers) counts.set(label, (counts.get(label) || 0) + 1);
    const high = Math.max(...counts.values());
    const leaders = [...counts].filter(([, value]) => value === high);
    const label = leaders.length > 1 ? '并列' : leaders[0][0];
    totals.set(label, (totals.get(label) || 0) + 1);
  }
  return [...totals].sort((a, b) => b[1] - a[1]);
}

export async function compareDrafts() {
  // Deliberately no storage or intent service. This uses the same public
  // interactions as the app but never reads or changes a visitor's ledger.
  const { createSession } = await import('./bank/session.js');
  const s = createSession({ now: new Date(2026, 11, 26, 12) });
  const rows = s.ledger.rows.length;
  await s.ask('给林晓转 200 元');
  const original = s.context.draft.nonce;
  await s.ask('改成 20 元');
  const updated = s.context.draft.nonce;
  s.review();
  return [original, updated, updated].map(nonce => {
    s.confirm(nonce);
    return { balance: s.ledger.balances.daily / 100, receipts: s.ledger.receipts.length,
      added: s.ledger.rows.length - rows };
  });
}

function chart() {
  const results = outcomes();
  const total = results.reduce((n, [, value]) => n + value, 0);
  return `<figure class="method-example method-chart">
    <figcaption>${total} 种组合中，各类球风单独领先或并列的次数</figcaption>
    <dl>${results.map(([label, count]) => `<div><dt>${esc(label)}</dt><dd>
      <i aria-hidden="true" style="width:${count / total * 100}%"></i><strong>${count}</strong></dd></div>`).join('')}</dl>
    <p>每种组合各计一次，包含最高分并列的情形。图中没有玩家数据。</p>
  </figure>`;
}

function describeExample(kind, index, ledger) {
  const [label, title, explanation] = examples[kind].options[index];
  if (kind === 'vote') return scoreExample(label);
  if (kind === 'scene') {
    const result = possession(label);
    return result.clip
      ? ['已选择「' + result.clip.title + '」', result.clip.hint + '。' + result.label + '加 1 分，重播不重复计分。']
      : ['这是一句提问，球还在脚下。', '传球和射门都提到了，教练还得等你做决定。此时不计分，也不播动作。'];
  }
  if (kind === 'confirm') {
    if (!ledger) return ['正在核对账本…', ''];
    const { balance, added, receipts } = ledger[index];
    const change = ['旧金额已失效，余额没变。', '只扣了 20 元。', '同一笔操作，余额没有再变。'][index];
    return ['余额 ' + balance.toLocaleString('zh-CN', { minimumFractionDigits: 2 }) + ' 元',
      change + '累计新增 ' + added + ' 笔支出，' + receipts + ' 张回执。'];
  }
  return [title, explanation];
}

const result = ([main, text]) => `<strong>${esc(main)}</strong><span>${esc(text)}</span>`;

const field = () => `<img alt="${esc(plays[1].alt)}" width="960" height="540" src="${asset('assets/football/counter-sm.webp')}">`;

export function exampleView(kind) {
  if (!kind) return '';
  if (kind === 'distribution') return chart();
  const { title, options } = examples[kind];
  return `<section class="method-example" data-method-example="${kind}" aria-labelledby="example-title">
    <h3 id="example-title">${title}</h3>
    <div class="method-variants" role="group" aria-label="${title}">${options.map(([label], i) =>
      `<button type="button" data-variant="${i}" aria-pressed="${!i}">${label}</button>`).join('')}</div>
    ${kind === 'scene' ? `<div data-action-view class="method-film">${field()}</div>` : ''}
    ${kind === 'quality' ? `<video class="method-film" controls playsinline preload="none"
      aria-label="12 秒口型对照，左侧调整前、右侧调整后，同段音频离线重绘"
      width="1152" height="720" poster="${asset('evidence/companion/motion.jpg')}" src="${asset('evidence/companion/motion.mp4')}">
      <track default kind="captions" srclang="zh-CN" label="简体中文" src="${asset('evidence/companion/motion.zh.vtt')}">
    </video>${studyView}` : ''}
    <p aria-live="polite" aria-atomic="true">${result(describeExample(kind, 0))}</p>
  </section>`;
}

function showPossession(frame, label, live) {
  const { clip } = possession(label);
  frame.querySelector('video')?.pause();
  const still = () => { frame.innerHTML = field(); };
  if (!clip?.src) return still();
  const video = document.createElement('video');
  video.controls = video.playsInline = video.muted = true;
  video.setAttribute('aria-label', '反击 · ' + clip.hint + '，无声动作回放');
  video.poster = asset('assets/football/counter-sm.webp');
  video.onerror = () => {
    if (!frame.contains(video)) return;
    still();
    live.querySelector('span').append(' 短片加载失败，可以再点一次重试。');
  };
  frame.replaceChildren(video);
  video.src = clip.src;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    video.play().catch(() => { /* The user can press play in the native controls. */ });
  }
}

function keepInView(media) {
  const box = media.getBoundingClientRect();
  if (box.top < 0 || box.bottom > innerHeight) {
    media.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
}

export function bindExample(host) {
  const example = host.querySelector('[data-method-example]');
  if (!example) return;
  const kind = example.dataset.methodExample;
  const options = [...example.querySelectorAll('[data-variant]')];
  const live = example.querySelector('p');
  const film = example.querySelector('video');
  const fieldView = example.querySelector('[data-action-view]');
  let ledger, selected = 0;
  const update = () => { live.innerHTML = result(describeExample(kind, selected, ledger)); };
  function choose(index) {
    selected = index;
    options.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    update();
  }
  if (film) bindStudy(example.querySelector('.motion-study'), film, () => selected, choose);
  options.forEach((option, i) => option.addEventListener('click', () => {
    choose(i);
    if (fieldView) {
      showPossession(fieldView, examples.scene.options[i][0], live);
      keepInView(fieldView);
    }
    if (film) {
      keepInView(film);
      film.currentTime = examples.quality.options[i][3];
      film.play().catch(() => {
        if (film.isConnected && film.error) live.textContent = '视频暂时无法加载，可以到页面下方查看原始面试实录。';
      });
    }
  }));
  if (kind === 'confirm') {
    compareDrafts().then(data => {
      ledger = data;
      update();
    }).catch(() => {
      options.forEach(button => { button.disabled = true; });
      live.textContent = '暂时无法载入模拟账本。可以先看下方的验证记录，稍后刷新重试。';
    });
  }
}
