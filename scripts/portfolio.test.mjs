import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { watchNavigation, restoreCollection } from '../src/navigation.js';
import { esc } from '../src/template.js';
import { header, footer, demoReturn, podcastHeader } from '../src/site-frame.js';
import { noteText, workbook } from '../src/builder/workbook.js';
import { cover } from '../src/cover.js';
import { appLauncher, directoryFallback } from '../src/portfolio.js';
import { methods, questionCount } from '../src/data/method-index.js';
import { bindStudy } from '../src/motion-study.js';
import { notes } from '../src/data/method-notes.js';
import { outcomes, scoreExample, compareDrafts, possession } from '../src/method-examples.js';
import { projectsView, methodView, bindMethod } from '../src/reading.js';
import { apps, companionProject, course, voiceScenarios } from '../src/data/projects.js';
import { podcastName, productNames } from '../src/data/product-names.js';
import { replay } from '../src/builder/lab.js';
import { readRoute } from '../src/builder/lessons.js';
import { architectureFor } from '../src/data/architecture.js';
import { controller } from '../src/bank/app.js';
import { renderApp } from '../src/bank/views.js';

const ids = ['ai-sources', 'companion', 'football', 'bank'];
const names = ['AI播客', '小关面对面', '球风鉴定所', '对话式银行'];
const titles = html => [...html.matchAll(/data-(?:app|case)="([^"]+)"/g)].map(match => match[1]);
const articleFor = topic => methodView(topic).split('id="method-' + topic + '"')[1].split('</article>')[0];
const fallback = link => {
  const [path, params] = link.split('?');
  return directoryFallback(path.split('/').filter(Boolean).slice(1), new URLSearchParams(params));
};

test('首页说明设计方向，写实封面带有数字人标识，公开课程名称一致', () => {
  const home = appLauncher();
  assert.match(home, /我是冯良泽，专注对话式 AI 产品设计/);
  assert.equal((home.match(/class="portrait-label"/g) || []).length, 1);
  assert.match(cover('companion', 'tile'), /aria-label="小关，原创 AI 数字人"/);
  assert.match(cover('companion', 'detail'), /AI 数字人/);
  assert.ok(header('course').includes('>' + productNames.builder + '</a>'));
  assert.ok(noteText(workbook().state).startsWith(productNames.builder));
});

test('四款应用、案例、方法与下一篇的顺序相同，语音场景只保留足球教练', () => {
  assert.deepEqual(apps.map(item => item.id), ids);
  assert.deepEqual(apps.map(item => item.number), ['01', '02', '03', '04']);
  assert.deepEqual(apps.map(item => item.productTitle), names);
  assert.deepEqual(apps.map(item => item.access), ['listen', 'companion', 'call', 'bank']);
  assert.deepEqual(methods.map(method => method.id), ids);
  assert.deepEqual(voiceScenarios.map(item => item.id), ['football']);
  assert.equal(voiceScenarios[0].title, productNames.football);
  assert.equal(companionProject, apps[1]);
  assert.equal(podcastName, names[0]);
  const home = appLauncher();
  assert.equal(projectsView(), null);
  assert.deepEqual(titles(home), ids);
  assert.doesNotMatch(home, /collection-filter|collection-all|data-group|按场景筛选|case-directory/);
  for (const [i, item] of apps.entries()) {
    const detail = projectsView(item.id);
    const { topic, route, questions } = methods[i];
    const question = questions[0].title;
    assert.equal(productNames[item.id], names[i]);
    assert.equal(item.caseRoute, '#/projects/' + item.id);
    for (const html of [home, detail]) assert.ok(html.includes('href="' + item.route + '"'), item.id);
    assert.ok(home.includes('href="' + item.caseRoute + '"'), item.id);
    assert.ok(detail.includes(esc(item.question)) && detail.includes(esc(item.responsibility)), item.id);
    assert.equal((detail.match(/<h1\b/g) || []).length, 1);
    assert.ok(detail.includes('<h1>' + names[i] + '</h1>'));
    assert.ok(detail.includes('href="./evidence/' + item.id + '/"'));
    assert.ok(detail.includes('href="' + route + '"'));
    assert.ok(detail.includes('href="' + apps[(i + 1) % apps.length].caseRoute + '"'));
    assert.ok(home.includes('href="' + route + '"') && home.includes(question));
    const article = articleFor(topic);
    assert.ok(article.includes(item.productTitle) && article.includes(item.caseRoute));
    assert.ok(article.includes('<h2>' + question + '</h2>'));
    assert.ok(!article.split('>')[0].includes('hidden'));
    assert.equal((methodView(topic).match(/aria-current="page"/g) || []).length, 1);
    assert.equal((methodView(topic).match(/class="decision-card"/g) || []).length, 1);
    assert.equal((methodView(topic).match(/aria-current="step"/g) || []).length, 1);
    assert.equal(questions.length, 8);
    for (const q of questions) assert.ok(methodView(topic).includes(esc(q.title)));
  }
});

test('每件作品只展示一次，体验、案例和架构各有一个入口，首页不加载播放器', () => {
  const home = appLauncher();
  assert.match(home, /class="work-grid" data-collection>/);
  assert.doesNotMatch(home, /<audio|<button|data-episode|feature-episode|topic-open|player-cover|\/ai-sources\/topic/);
  for (const { id, route, caseRoute, productTitle, invitation } of apps) {
    const card = home.split('data-app="' + id + '"')[1].split('</article>')[0];
    assert.ok(card.includes('<div class="tile-image">' + cover(id, 'tile') + '</div>'));
    assert.ok(card.includes('<a class="app-open" href="' + route + '" aria-label="' + productTitle + '，立即体验">'));
    assert.ok(card.includes('<h2>' + productTitle + '</h2>'));
    assert.ok(card.includes('class="text-link architecture-open" href="' + caseRoute + '?view=architecture" aria-label="技术架构，' + productTitle + '"'));
    assert.ok(card.includes('class="text-link case-open" href="' + caseRoute + '" aria-label="查看案例，' + productTitle + '"'));
    assert.equal((card.match(/<a\b/g) || []).length, 3);
    assert.equal((card.match(/<img\b/g) || []).length, 1);
    assert.equal((card.match(/<h2\b/g) || []).length, 1);
    assert.match(invitation, /^[^。！？\r\n]+[。！？]$/);
    assert.equal((card.match(/<p>/g) || []).length, 1);
    assert.ok(card.includes('<p>' + esc(invitation) + '</p>'));
  }
});

test('首页、应用、详情与验证记录共用唯一的作品入口，方法和课程保持独立', () => {
  for (const base of ['', '../../', 'https://fengliangze.pages.dev/']) {
    for (const route of ['', 'apps', 'projects', 'method', 'course', 'contact']) {
      const html = header(route, base);
      const nav = html.split('<nav ')[1].split('</nav>')[0];
      const links = [...nav.matchAll(/<a href="([^"]+)"( aria-current="page")?>([^<]+)<\/a>/g)];
      assert.deepEqual(links.map(m => m[1]), ['#/', '#/method', '#/course', '#/contact'].map(path => base + path));
      assert.deepEqual(links.map(m => m[3]), ['作品', '方法', productNames.builder, '联系']);
      const current = ['method', 'course', 'contact'].includes(route) ? route : '';
      assert.deepEqual(links.filter(m => m[2]).map(m => m[1]), [base + '#/' + current]);
    }
    assert.ok(footer(base).includes('href="' + base + '#/">全部作品'));
    assert.doesNotMatch(footer(base) + podcastHeader(base), /#\/(apps|projects)"|全部案例|全部应用|>应用<|>案例</);
  }
  for (const app of apps) {
    for (const html of [demoReturn(app.id, app.productTitle), projectsView(app.id)]) {
      assert.ok(html.includes('data-collection-back href="#/"'));
      assert.match(html, /全部作品<\/a>/);
      assert.doesNotMatch(html, /#\/(apps|projects)"|全部案例|全部应用/);
    }
  }
});

test('从不同作品往返时，页面返回和浏览器后退各自恢复到原来的入口', t => {
  const handlers = {};
  const listen = (event, fn) => { handlers[event] = fn; };
  const history = {
    state: { existing: 1 }, scrollRestoration: 'auto',
    replaceState(state) { this.state = state; },
  };
  const visited = [];
  const win = { addEventListener: listen, scrollTo: ({ top }) => visited.push(top) };
  const doc = { hash: '#/' };
  for (const [name, value] of Object.entries({ history, window: win, location: doc, scrollY: 620, innerHeight: 800 })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name]);
  }
  function anchor(href, back = false) {
    return {
      closest(selector) {
        if (selector === 'a[href]') return this;
        return selector === '[data-collection]' && !back;
      },
      hasAttribute: key => key === 'data-collection-back' && back,
      getAttribute: key => key === 'href' ? href : null,
      getBoundingClientRect: () => ({ top: 180, bottom: 224 }),
      focus: ({ preventScroll }) => { assert.ok(preventScroll); visited.push(href); }
    };
  }
  const first = anchor(apps[2].route);
  const second = anchor(apps[3].caseRoute + '?view=architecture');
  const root = { querySelectorAll: () => [first, second] };
  watchNavigation({ addEventListener: listen });
  assert.equal(history.scrollRestoration, 'manual');
  handlers.click({ target: first });
  const firstVisit = history.state;
  assert.equal(firstVisit.existing, 1);
  handlers.click({ target: anchor('#/', true) });
  restoreCollection(root);
  assert.deepEqual(visited, [620, apps[2].route]);
  globalThis.scrollY = 960;
  handlers.click({ target: second });
  handlers.click({ target: first, metaKey: true });
  handlers.popstate({ state: history.state });
  restoreCollection(root);
  assert.deepEqual(visited.slice(-2), [960, apps[3].caseRoute + '?view=architecture']);
  handlers.popstate({ state: firstVisit });
  restoreCollection(root);
  restoreCollection(root);
  assert.deepEqual(visited.slice(4), [620, apps[2].route]);
});

test('两个旧目录与失效案例直达同一个首页，所有有效体验和架构链接继续可用', () => {
  for (const url of ['#/apps', '#/projects', '#/projects/', '#/apps/', '#/projects?view=all',
    '#/projects/airline', '#/projects?group=old&private=x', '#/apps?private=x', '#/?group=old']) {
    assert.equal(fallback(url), '#/', url);
  }
  assert.equal(fallback('#/'), null);
  for (const app of apps) {
    for (const route of [app.route, app.caseRoute, ...architectureFor(app).paths.map(p =>
      app.caseRoute + '?view=architecture&flow=' + p.key)]) assert.equal(fallback(route), null, route);
  }
});

test('页面中的站内链接均可直接访问，流程和章节的辅助阅读标签指向本页唯一元素', () => {
  const pages = [appLauncher(), ...methods.flatMap(m => m.questions.map(q => methodView(m.topic, q.key)))];
  for (const app of apps) {
    for (const { key } of architectureFor(app).paths) pages.push(projectsView(app.id, key));
  }
  for (const html of pages) {
    const targets = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(targets).size, targets.length);
    for (const [, label] of html.matchAll(/aria-(?:labelledby|controls)="([^"]+)"/g)) {
      for (const target of label.split(/\s+/)) assert.ok(targets.includes(target), target);
    }
    for (const [, href] of html.matchAll(/href="(#\/[^"]*)"/g)) {
      assert.equal(fallback(href.replaceAll('&amp;', '&')), null, href);
    }
  }
});

test('课程保留独立入口和实验文案，应用、案例、方法和播客中都没有课程入口', () => {
  assert.equal(course.id, 'builder');
  assert.equal(course.route, '#/course');
  assert.equal(course.productTitle, productNames.builder);
  assert.ok(course.description && course.context && course.caseStudy.decision);
  assert.equal(course.caseRoute, undefined);
  assert.equal(projectsView(course.id), null);
  assert.equal(projectsView('course'), null);
  const { before, after, replays } = replay();
  for (const value of [before, after, replays]) assert.ok(course.caseStudy.result.includes(String(value)));
  for (const html of [appLauncher(), methodView(), ...apps.map(({ id }) => projectsView(id))]) {
    assert.doesNotMatch(html, /builder|#\/course|课程|实验课|随堂题|听课|订阅课|学习进度/i);
    assert.ok(!html.includes(course.productTitle));
  }
});

test('课程旧书签只迁移合法的课号与标签，旧案例回到作品，失效方法回到方法页', () => {
  const old = '#/apps/' + course.id;
  assert.equal(fallback(old), course.route);
  assert.equal(fallback(old + '?day=09&tab=quiz&note=private'), '#/course?day=09&tab=quiz');
  assert.equal(fallback(old + '?day=00&tab=quiz'), '#/course?day=00');
  assert.equal(fallback(old + '?day=10&tab=notes'), '#/course?day=10&tab=notes');
  assert.equal(fallback(old + '?day=1&tab=exercise'), '#/course?day=1&tab=exercise');
  for (const day of ['-1', '11', '001', '1.5', '2%26note%3Dx']) {
    assert.equal(fallback(old + '?day=' + day + '&tab=unknown'), '#/course');
  }
  assert.equal(fallback('#/projects/' + course.id + '?view=architecture'), '#/');
  assert.equal(fallback('#/method?topic=' + course.id), '#/method');
});

test('旧书签与课程共用相同的选课结果，地址不携带笔记内容', () => {
  const days = new Set(['-1', '11', '', 'other', '1.0', '01\n', '0&note=x']);
  for (let day = 0; day <= 10; day++) days.add(String(day)).add(String(day).padStart(2, '0'));
  for (const day of days) {
    for (const tab of ['lab', 'exercise', 'notes', 'quiz', '', 'invalid', 'notes&private=1']) {
      const query = new URLSearchParams({ day, tab, note: 'private' });
      const result = directoryFallback(['apps', course.id], query);
      assert.doesNotMatch(result, /private|note=/);
      assert.deepEqual(readRoute(new URLSearchParams(result.split('?')[1])), readRoute(query));
    }
  }
});

test('下架链接、无效参数和多余路径回到目录，合法深链交给应用本身', () => {
  for (const id of ['retired', 'constructor', '__proto__', 'missing']) {
    assert.equal(projectsView(id), null);
    assert.equal(fallback('#/apps/' + id + '?private=1'), '#/');
    assert.equal(fallback('#/projects/' + id + '?view=architecture'), '#/');
    assert.equal(fallback('#/apps/voice?scenario=' + id + '&mode=text'), '#/');
    assert.equal(fallback('#/method?topic=' + id), '#/method');
    assert.equal(methodView(id), methodView('sources'));
  }
  assert.equal(fallback('#/apps?group=old'), '#/');
  assert.equal(fallback('#/projects?group=old'), '#/');
  assert.equal(fallback('#/apps/voice?scenario='), '#/');
  assert.equal(fallback('#/method?topic=voice'), '#/method');
  assert.equal(fallback('#/apps/bank/missing'), '#/');
  assert.equal(fallback('#/projects/ai-sources/missing'), '#/');
  for (const app of apps) {
    assert.equal(fallback(app.route), null);
    assert.equal(fallback(app.caseRoute + '?view=architecture'), null);
  }
  for (const route of ['#/', '#/contact', '#/course', '#/course?day=09&tab=quiz',
    '#/apps/voice?scenario=football', '#/apps/ai-sources/topic', '#/apps/ai-sources/daily/2026-12-15',
    '#/apps/companion?flow=motion', ...methods.map(m => m.route)]) {
    assert.equal(fallback(route), null, route);
  }
});

test('对话式银行区分查询和转账，说明拒绝越权、取消操作和模拟范围', () => {
  const detail = projectsView('bank');
  const method = articleFor('bank');
  assert.ok(detail.includes('虚构银行'));
  for (const phrase of ['岚湾银行', '样例账单', '查询余额', '优惠活动', '卡片', '收款人', '付款卡', '金额', '越权', '拒绝', '不涉及真实资金', '模拟验证结果']) {
    assert.ok(detail.includes(phrase), phrase);
  }
  assert.match(method, /放弃转账」后.*余额和账单/);
  assert.match(method, /没有代为确认或查看他人账户的权限/);
  assert.ok(method.includes('#/projects/bank?view=architecture&amp;flow=transfer'));
  assert.doesNotMatch(detail + method, /成功率|准确率|转化率|[0-9]%|平均耗时|毫秒/);
});

test('按银行案例原文逐句操作，核对页面保留修改后的金额，取消后账本不变', async () => {
  const demo = controller();
  const view = () => renderApp(demo.a, demo.ui);
  const ledger = structuredClone(demo.a.ledger);
  const proof = projectsView('bank').split('class="case-proof"')[1].split('</section>')[0];
  const [guide, dialogue] = proof.split('<dl class="case-dialogue">');
  const labels = [...guide.matchAll(/「([^」]+)」/g)].map(match => match[1]);
  assert.deepEqual(labels, ['AI 客服', '我的', '小岚 AI 客服']);
  assert.ok(view().includes(labels[0]) && view().includes(labels[1]));
  demo.dispatch('go', 'me', true);
  assert.ok(view().includes(labels[2]));
  demo.dispatch('go', 'chat');
  assert.equal(demo.ui.page, 'chat');
  const steps = [...dialogue.matchAll(/「([^」]+)」/g)].map(match => match[1]);
  const cancel = steps.pop();
  const kinds = [];
  for (const text of steps) {
    await demo.ask(text);
    kinds.push(demo.a.messages.at(-1).kind);
  }
  assert.deepEqual(kinds, ['bills', 'detail', 'offers', 'balance', 'draft', 'draft']);
  assert.ok(view().includes(cancel) && view().includes('核对信息'));
  demo.dispatch('review', demo.a.context.draft.nonce);
  assert.equal(demo.a.dialog.draft.amount, 2000);
  assert.equal(demo.a.dialog.draft.contact, '林晓');
  assert.ok(view().includes('确认办理'));
  demo.dispatch('cancel');
  assert.deepEqual(demo.a.ledger, ledger);
  demo.close();
});

test('AI播客案例保留试听、主题生成和晨报来源', () => {
  assert.match(articleFor('sources'), /#\/projects\/ai-sources\?view=sources/);
  const detail = projectsView('ai-sources');
  assert.match(detail, /id="episode-record"/);
  assert.match(detail, /data-episode-toggle/);
  assert.match(detail, /href="#\/apps\/ai-sources\/topic"/);
  assert.match(detail, /href="#\/apps\/ai-sources\/daily\/2026-12-15"/);
});

test('小关案例区分语音面试与本地动作，注明单次音轨测试的边界', async () => {
  const item = companionProject;
  assert.equal(item.access, 'companion');
  const detail = projectsView(item.id);
  const method = articleFor(item.id);
  assert.match(appLauncher(), /小关面对面，立即体验/);
  assert.match(detail, /模拟面试[\s\S]*先打字[\s\S]*不用开麦[\s\S]*中途插话[\s\S]*用户访谈/);
  for (const label of ['眨眼', '点头', '笑一笑', '摇头', '靠近一点']) {
    assert.ok(detail.includes('「' + label + '」'));
  }
  assert.match(detail, /不需要连接语音服务/);
  const record = JSON.parse(await readFile('public/evidence/companion/observations.json', 'utf8'));
  assert.ok(item.caseStudy.result.includes(record.interrupt.stopMs + ' 毫秒'));
  assert.match(item.caseStudy.result, /一次通话测试.*音轨.*扬声器延迟/);
  assert.match(method, /每秒更新 44.66 帧/);
  assert.match(method, /唇缝高度/);
  assert.ok(method.includes('href="' + item.route + '"'));
  assert.ok(method.includes('href="' + item.caseRoute + '"'));
});

for (const { id, caseRoute, productTitle } of apps) {
  test(productTitle + '的验证记录与案例双向对应，作品名称一致', async () => {
    const html = await readFile('evidence/' + id + '/index.html', 'utf8');
    assert.ok(html.includes(caseRoute), id);
    assert.ok(html.includes(' · ' + productTitle + '</span>'), id);
    assert.ok(html.includes(' · ' + productTitle + ' · 冯良泽</title>'), id);
  });
}

test('作品页和案例详情沿用同一幅封面，四幅 WebP 均可读取且不重复', async () => {
  const home = appLauncher();
  const fingerprints = new Set();
  let total = 0;
  for (const { id } of apps) {
    for (const html of [home, projectsView(id)]) {
      assert.equal(html.split('data-scene="' + id + '"').length, 2, id);
    }
    const art = cover(id);
    assert.doesNotMatch(art, /<(?:a |button|input|select)|tabindex/);
    assert.match(art, /aria-hidden="true"/);
    assert.ok(art.includes('gallery/' + id + '.webp'));
    const bytes = await readFile('public/assets/gallery/' + id + '.webp');
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.byteLength, id);
    fingerprints.add(createHash('sha256').update(bytes).digest('hex'));
    total += bytes.byteLength;
  }
  assert.equal(fingerprints.size, apps.length);
  assert.ok(total < 1024 * 1024, '四张首页主图合计 ' + total + ' 字节');
});

test('分享图使用当前文件版本', async () => {
  const head = (await readFile('index.html', 'utf8')).split('</head>')[0];
  const shareCard = await readFile('public/assets/portfolio-share.jpg');
  const version = createHash('sha256').update(shareCard).digest('hex').slice(0, 8);
  assert.ok(head.includes('portfolio-share.jpg?v=' + version));
});

test('独立播放器跨站访问简历另开窗口，本页下载链接保留用户文件名', async () => {
  const { resumeLink, header } = await import('../src/site-frame.js');
  const external = header('apps', 'https://fengliangze.pages.dev/');
  assert.match(external, /target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(resumeLink(), /target=/);
  const pdf = await readFile('public/resume/fengliangze-ai-product-manager.pdf');
  const version = createHash('sha256').update(pdf).digest('hex').slice(0, 8);
  const href = 'resume/fengliangze-ai-product-manager.pdf?v=' + version;
  for (const [view, prefix] of [
    [external, 'https://fengliangze.pages.dev/'],
    [header('apps'), ''],
    [header('projects', '../../'), '../../'],
    [resumeLink(), './'],
    [resumeLink(true), './'],
  ]) {
    assert.match(view, /download="冯良泽-AI应用产品经理-简历\.pdf"/);
    assert.ok(view.includes('href="' + prefix + href + '"'));
  }
});

test('小屏页眉保留职业说明，作品站内入口使用向右箭头', async () => {
  const css = await readFile('src/foundation.css', 'utf8');
  assert.doesNotMatch(css, /\.brand-role\s*\{[^}]*display\s*:\s*none/);
  assert.match(header('apps'), /class="brand-role">AI 产品经理</);
  for (const module of ['reading', 'portfolio', 'site-frame']) {
    const source = await readFile('src/' + module + '.js', 'utf8');
    assert.doesNotMatch(source, /icon\(['"]open['"]/);
  }
});

test('面试实录附带字幕，真实语音服务的两组测试可与画面记录对应', async () => {
  const directory = 'public/evidence/companion/';
  const proof = JSON.parse(await readFile(directory + 'observations.json', 'utf8'));
  const [mic, interruption] = proof.browserCalls.samples;
  const page = await readFile('evidence/companion/index.html', 'utf8');
  assert.ok(projectsView('companion').includes('evidence/companion/#interview'));
  // The recording link should land directly on the player, even on narrow phones.
  assert.match(page, /id="interview"[^>]*>\s*<h2[^>]*>调整前的 27 秒面试陪练实录<\/h2>\s*<video /);
  assert.match(page, /<video [^>]*controls[^>]*preload="none"/);
  assert.match(page, /<track default kind="captions"[^>]*interview\.zh\.vtt/);
  const captions = await readFile(directory + 'interview.zh.vtt', 'utf8');
  assert.match(captions, /^WEBVTT/);
  assert.equal((captions.match(/-->/g) || []).length, 9);
  assert.ok(page.includes(mic.fromStart.avg + ' 帧'));
  assert.ok(page.includes(mic.fromStart.rollingMin + ' 帧'));
  assert.equal(mic.microphone, 'ended');
  assert.equal(interruption.interruption.gain, 0);
  assert.equal(mic.recording.decodedFrames, mic.recording.sourceMatches);
  assert.equal(mic.recording.maxPtsDifferenceMs, 0);
  assert.ok(mic.recording.audioCopied);
  const bytes = await readFile(directory + mic.recording.file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), mic.recording.sha256);
  for (const sample of [mic, interruption]) {
    assert.ok(sample.fromStart.rollingMin >= 30);
    assert.ok(sample.fromFirstVoice.rollingMin >= 30);
    assert.equal(sample.endStatus, 200);
  }
});

test('四个系列中每一问都能直达，问题、试验和用于核对的材料匹配', () => {
  const urls = new Set();
  assert.equal(questionCount, 32);
  for (const { topic, route, questions, caseRoute } of methods) {
    assert.equal(fallback(route + '&q=unknown'), route);
    assert.equal(fallback(route), null);
    assert.equal(methodView(topic, '<script>'), methodView(topic));
    assert.deepEqual(Object.keys(notes[topic]), questions.map(q => q.key));
    for (const { key, href, title } of questions) {
      assert.ok(!urls.has(href));
      urls.add(href);
      assert.equal(fallback(href), null);
      const page = methodView(topic, key);
      assert.ok(page.includes('href="' + esc(href) + '" aria-current="step"'));
      assert.ok(page.includes('<h2>' + title + '</h2>'));
      assert.ok(page.includes('href="' + caseRoute + '"'));
      assert.doesNotMatch(page, /undefined|<script>|NaN|模拟本金|href="#\/course/);
      assert.equal((page.match(/class="decision-check"/g) || []).length, 1);
      assert.equal((page.match(/<h1/g) || []).length, 1);
      const { points, check } = notes[topic][key];
      assert.ok(points.length >= 2 && check);
      for (const [label, text] of points) assert.ok(page.includes(esc(label)) && page.includes(esc(text)));
    }
  }
  assert.equal(urls.size, questionCount);
  assert.equal(fallback('#/method?q=unknown'), '#/method');
});

test('方法页按真实计分计算否定、主语、追问和 108 种路径，模拟账本不写入访客账户', async () => {
  assert.equal(scoreExample('不回防，先反抢')[0], '主动进攻型 +1');
  assert.equal(scoreExample('队友上抢，我回防')[0], '稳健防守型 +1');
  assert.equal(scoreExample('回防还是反抢？')[0], '本题未计分');
  assert.deepEqual(Object.fromEntries(outcomes()), {
    主动进攻型: 44, 并列: 37, 稳健防守型: 12, 团队协作型: 12, 冷静决策型: 3,
  });
  const simulation = await compareDrafts();
  assert.deepEqual(simulation, [
    { balance: 28643.86, receipts: 0, added: 0 },
    { balance: 28623.86, receipts: 1, added: 1 },
    { balance: 28623.86, receipts: 1, added: 1 },
  ]);
  assert.deepEqual(await compareDrafts(), simulation);
});

test('方法中的反击试验与比赛共用第二题判定，询问不播，切换不累计分数', () => {
  const chapter = methodView('football', 'scene');
  assert.ok(chapter.includes('data-action-view'));
  assert.ok(chapter.includes('counter-sm.webp'));
  assert.doesNotMatch(chapter, /<video|<audio|autoplay/);
  for (const [label, filename, expected] of [
    ['传给队友', 'counter-a.mp4', '团队协作型'],
    ['自己射门', 'counter-b.mp4', '主动进攻型'],
    ['带球突破', 'counter-dribble.mp4', '主动进攻型'],
  ]) {
    assert.ok(chapter.includes('>' + label + '</button>'));
    const answer = possession(label);
    assert.equal(answer.clip?.round, 2);
    assert.ok(answer.clip.src.endsWith('/' + filename));
    assert.equal(answer.label, expected);
    assert.deepEqual(possession('传还是射？'), { clip: null, label: undefined });
    assert.deepEqual(possession(label), answer);
  }
});

test('小关的离线对照、通话实录和连续发音时的浏览器绘制数据分开呈现', async () => {
  const path = 'public/evidence/companion/';
  const record = await readFile('evidence/companion/index.html', 'utf8');
  const method = methodView('companion', 'quality');
  const proof = JSON.parse(await readFile(path + 'motion-timing.json', 'utf8'));
  for (const page of [record, method]) {
    assert.match(page, /离线重绘/);
    assert.match(page, /<video[^>]*preload="none"[^>]*motion\.mp4"/);
    assert.match(page, /<track[^>]*motion\.zh\.vtt"/);
    assert.doesNotMatch(page, /<video[^>]*autoplay/);
    for (const { p95 } of proof.runs.slice(0, 2)) assert.ok(page.includes(p95.toFixed(1) + ' 毫秒'));
  }
  assert.ok(record.includes('motion-timing.json'));
  assert.match(record, /id="interview".*?[\s\S]+?interview\.mp4/);
  const captions = await readFile(path + 'motion.zh.vtt', 'utf8');
  assert.equal((captions.match(/-->/g) || []).length, 4);
  assert.match(captions, /00:00:01\.040[\s\S]+00:00:11\.100/);
  assert.equal(proof.runs.length, 10);
  const movement = proof.movement.runs;
  assert.deepEqual(movement.map(run => run.capHz), [0, 0, 60, 60, 30, 0]);
  for (const { mesh, pairs, p95, maximum } of movement) {
    const delta = [];
    for (let i = 1; i < mesh.length; i++) {
      const [previous, t0, gap0, width0, e0] = mesh[i - 1];
      const [current, t1, gap1, width1, e1] = mesh[i];
      assert.ok(current > previous && t1 > t0 && width0 > 0 && width1 > 0);
      if (previous + 1 === current && e0 > 0 && e1 > 0) {
        delta.push(Math.abs(100 * gap1 / width1 - 100 * gap0 / width0));
      }
    }
    delta.sort((a, b) => a - b);
    const pos = (delta.length - 1) * .95;
    const at = Math.floor(pos);
    assert.equal(delta.length, pairs);
    assert.equal(Number((delta[at] + (delta[at + 1] - delta[at]) * (pos - at)).toFixed(3)), p95);
    assert.equal(Number(delta.at(-1).toFixed(3)), maximum);
  }
  for (const i of [0, 2]) {
    assert.equal(movement[i].variant, '调整后');
    assert.equal(movement[i + 1].variant, '调整前');
    assert.ok(movement[i].p95 < movement[i + 1].p95);
  }
  for (const page of [record, method]) {
    for (const run of movement.slice(0, 2)) assert.ok(page.includes(run.p95.toFixed(1) + ' 像素'));
  }
  for (const page of [record, method]) assert.ok(page.includes(movement[4].p95.toFixed(1) + ' 像素'));
  const rerun = proof.runs.filter(r => r.group === 'B' && r.path === 'webcodecs');
  assert.deepEqual(rerun.map(r => r.variant), ['调整后', '调整前', '调整后']);
  for (const row of rerun) assert.ok(record.includes(row.p95.toFixed(1)));
  const native = proof.runs.filter(r => r.group !== 'A' && r.path === 'native');
  assert.equal(native.length, 4);
  // A visible worst case must not disappear when its follow-ups are faster.
  const slowest = Math.max(...native.map(r => r.maxMs));
  for (const page of [record, method]) assert.ok(page.includes(slowest.toFixed(1) + ' 毫秒'));
  for (const { intervalsMs, intervalCount, p95, maxMs, faceFps } of proof.runs) {
    assert.equal(Math.max(...intervalsMs), maxMs);
    assert.ok(faceFps >= 30 && faceFps <= 45.1);
    assert.equal(intervalsMs.length, intervalCount);
    assert.ok(intervalsMs.every(n => n > 0));
    assert.equal(intervalsMs.sort((a,b) => a - b)[Math.floor(.95 * (intervalCount - 1))], p95);
  }
});

test('方法页指向核验记录时，视频、账本和分段转写能直接定位到文中对应小节', async () => {
  for (const [topic, q, path, section] of [
    ['sources', 'coverage', 'ai-sources', 'coverage'],
    ['companion', 'quality', 'companion', 'interview'],
    ['companion', 'interrupt', 'companion', 'interrupt'],
    ['companion', 'latency', 'companion', 'pickup'],
    ['companion', 'device', 'companion', 'recovery'],
    ['football', 'consent', 'football', 'answers'],
    ['football', 'speech', 'football', 'pass'],
    ['bank', 'retry', 'bank', 'retry'],
  ]) {
    const html = await readFile('evidence/' + path + '/index.html', 'utf8');
    assert.equal(html.split('id="' + section + '"').length, 2, section);
    assert.ok(methodView(topic, q).includes('href="./evidence/' + path + '/#' + section + '"'), q);
  }
});

test('目录和下一问的链接相同时，返回后恢复激活的那个控件和原来的阅读位置', t => {
  const history = { state: { preserved: 1 }, replaceState(value) { this.state = value; } };
  const hash = '#/method?topic=football&q=scene';
  const globals = { history, location: { hash, href: 'https://example.org/' + hash }, scrollY: 1250, innerHeight: 568 };
  const positions = [];
  const focused = [];
  const had = new Map();
  t.after(() => {
    for (const [key, descriptor] of had) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  for (const [key, value] of Object.entries({ ...globals, window: { scrollTo: pos => positions.push(pos.top) } })) {
    had.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  function visit() {
    const link = name => ({
      getAttribute: () => '#/method?topic=football&q=bias',
      addEventListener() {},
      focus() { focused.push(name); },
      getBoundingClientRect() { return { top: 200, bottom: 268 }; },
    });
    const anchors = [link('index'), link('next')];
    const passive = {
      querySelector() { return this; }, getAttribute() { return hash; }, getClientRects() { return []; },
      addEventListener() {}, focus() {},
    };
    const reader = {
      querySelector(selector) { return selector === '[data-method-example]' ? null : passive; },
      addEventListener(type, fn) { this[type] = fn; },
      querySelectorAll() { return anchors; },
    };
    bindMethod({ querySelector: () => reader });
    return index => reader.click({ target: { closest: () => anchors[index] } });
  }
  const leave = visit();
  leave(1);
  const again = visit();
  again(0);
  visit();
  assert.deepEqual(focused, ['next', 'index']);
  assert.deepEqual(positions, [1250, 1250]);
  assert.equal(history.state.preserved, 1);
});

function motionStats(values, digits) {
  values.sort((a, b) => a - b);
  function quantile(q) {
    const at = (values.length - 1) * q;
    const i = Math.floor(at);
    const number = values[i] + (values[Math.ceil(at)] - values[i]) * (at - i);
    return +number.toFixed(digits);
  }
  return { count: values.length, median: quantile(.5), p95: quantile(.95), maximum: quantile(1) };
}

test('一次实际回复的时间、嘴部更新和开合幅度可从公开原始记录复算', async () => {
  const page = await readFile('evidence/companion/index.html', 'utf8');
  const log = JSON.parse(await readFile('public/evidence/companion/reply-timing.json', 'utf8'));
  const { timeMs: t, meshSamples: samples } = log;
  assert.equal(log.sampleSize, 1);
  assert.deepEqual(log.statusCodes, { session: 201, end: 200 });
  assert.deepEqual(Object.values(t), Object.values(t).sort((a, b) => a - b));
  assert.ok(page.includes('href="./reply-timing.json" download'));
  for (const time of [t.sessionReady, t.firstThinking, t.firstVoiceSignal]) {
    assert.ok(page.includes((time / 1000).toFixed(2) + ' 秒'));
  }
  const pairs = samples.slice(1).map((b, i) => [samples[i], b])
    .filter(([[ms]]) => ms >= t.firstVoiceSignal && ms <= t.lastVoiceSignal);
  const normalized = ([, gap, width]) => 100 * gap / width;
  const intervals = motionStats(pairs.map(([[a], [b]]) => b - a), 1);
  const motion = motionStats(pairs.map(([a, b]) => Math.abs(normalized(a) - normalized(b))), 3);
  assert.deepEqual(intervals, log.meshIntervalMs);
  assert.deepEqual(motion, log.gapChangePer100);
  assert.equal(intervals.count, 1213);
  assert.equal(intervals.p95, 9.4);
  assert.equal(intervals.maximum, 542.2);
  assert.equal(motion.p95, 1.006);
});

test('逐帧对照在冷启动、连续选字、播放和错误恢复时只画最后选定的同一帧', () => {
  const draws = [], output = {};
  const ctx = { drawImage(_, ...crop) { draws.push(crop); }, clearRect() { draws.length = 0; } };
  const makeButton = dataset => Object.assign(new EventTarget(), { dataset });
  const marks = [0, 1].map(i => makeButton({ word: String(i) }));
  const steps = [-1, 1].map(i => makeButton({ step: String(i) }));
  let loadCount = 0, selection = 0, scrollCount = 0;
  const panel = Object.assign(new EventTarget(), {
    open: true,
    querySelector: name => name === 'output' ? output : { getContext: () => ctx },
    querySelectorAll: name => name === '[data-word]' ? marks : steps,
    scrollIntoView({ block }) { assert.equal(block, 'nearest'); scrollCount++; },
  });
  const film = Object.assign(new EventTarget(), {
    readyState: 0, preload: 'none', pause() { this.paused = true; },
    load() { loadCount++; this.error = null; this.readyState = 0; },
  });
  const notify = (node, event = 'click') => node.dispatchEvent(new Event(event));
  bindStudy(panel, film, () => selection, i => { selection = i; });
  notify(panel, 'toggle');
  assert.ok(film.paused);
  assert.equal(loadCount, 1);
  assert.equal(scrollCount, 1);
  assert.equal(selection, 1);
  film.readyState = 1;
  notify(film, 'loadedmetadata');
  assert.equal(Math.floor(film.currentTime * 60), 326);
  notify(marks[1]);
  notify(steps[1]);
  const requested = film.currentTime;
  assert.equal(Math.floor(requested * 60), 495);
  film.currentTime = 326 / 60;
  film.readyState = 3;
  notify(film, 'seeked');
  assert.equal(draws.length, 0);
  film.currentTime = requested;
  notify(film, 'seeked');
  notify(film, 'canplay');
  assert.equal(output.textContent, '8.250 秒');
  assert.deepEqual(draws, [[173, 405, 240, 136, 0, 0, 240, 136], [749, 405, 240, 136, 248, 0, 240, 136]]);
  notify(steps[0]);
  notify(film, 'seeked');
  assert.equal(output.textContent, '8.233 秒');
  notify(film, 'play');
  assert.equal(panel.open, false);
  notify(panel, 'toggle');
  panel.open = true;
  notify(panel, 'toggle');
  assert.equal(Math.floor(film.currentTime * 60), 494);
  film.error = new Error('offline');
  notify(film, 'error');
  assert.equal(draws.length, 0);
  assert.equal(output.textContent, '请重新定位');
  notify(marks[0]);
  assert.equal(loadCount, 2);
  film.readyState = 2;
  notify(film, 'loadedmetadata');
  notify(film, 'loadeddata');
  assert.equal(output.textContent, '5.433 秒');
  assert.equal(draws.length, 2);
});

test('卡顿恢复实验独立核算两批数据，既看均值也保留大幅跳动', async () => {
  const { batches } = JSON.parse(await readFile('public/evidence/companion/recovery-timing.json', 'utf8'));
  assert.equal(batches.length, 2);
  for (const [index, { runs, results }] of batches.entries()) {
    assert.deepEqual(runs.map(r => r.stress ? r.change : r.player),
      ['before', 'after', 'after', 'before', 'webcodecs', 'native']);
    assert.ok(runs.every(r => index ? r.refreshCallbacks > 0 : !r.refreshCallbacks));
    for (const variant of ['before', 'after']) {
      const speech = runs.filter(r => r.stress && r.change === variant).flatMap(r => r.activePairs);
      const restart = speech.filter(([ms]) => ms >= 46 && ms < 55);
      assert.equal(restart.filter(([, , count]) => count).length, results[variant].withHistory);
      for (const [group, pairs] of Object.entries({ speech, restart })) {
        const values = pairs.map(([, jump]) => jump);
        const { maximum: max, ...metrics } = motionStats(values, 3);
        const mean = +(values.reduce((a, b) => a + b) / values.length).toFixed(3);
        assert.deepEqual({ ...metrics, max, mean }, results[variant][group], variant + ' ' + group);
      }
    }
  }
  const { before, after } = batches[1].results;
  assert.deepEqual([before.restart.count, after.restart.count], [126, 125]);
  assert.deepEqual([before, after].map(x => x.restart.mean.toFixed(2)), ['2.04', '1.87']);
  assert.deepEqual([before, after].map(x => x.restart.p95.toFixed(2)), ['5.37', '5.37']);
  const html = await readFile('evidence/companion/index.html', 'utf8');
  assert.match(html, /href="\.\/recovery-timing.json" download/);
  assert.match(html, /2\.04 像素.*1\.87 像素.*5\.37 像素/);
});
