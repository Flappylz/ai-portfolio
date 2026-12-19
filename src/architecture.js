import { architectureFor } from './data/architecture.js';
import { icon } from './icons.js';
import { esc } from './template.js';

// The same fragment works from the directory, a demo, and an external link.
export function architectureView(item, flow) {
  const { intro, paths } = architectureFor(item);
  const selected = paths.find(path => path.key === flow) || paths[0];
  const base = item.caseRoute + '?view=architecture';
  return `<section class="case-architecture" aria-labelledby="architecture-title">
    <div class="architecture-heading">
      <h2 id="architecture-title" tabindex="-1">技术架构<span>${esc(item.productTitle)}</span></h2>
      <a href="${item.caseRoute}" class="secondary-link" data-case-start>案例开头 ${icon('up', 16)}</a>
    </div>
    <p class="architecture-intro">${esc(intro)}</p>
    <nav class="architecture-paths tab-links" aria-label="选择要看的实现流程">${paths.map(path =>
      `<a id="flow-${path.key}" data-flow="${path.key}" aria-controls="steps-${path.key}"
        href="${base}&amp;flow=${path.key}"${path === selected ? ' aria-current="true"' : ''}>${esc(path.label)}</a>`
    ).join('')}</nav>
    ${paths.map(path => `<div role="region" id="steps-${path.key}" aria-labelledby="flow-${path.key}" data-steps="${path.key}"${path === selected ? '' : ' hidden'}>
      <ol class="architecture-steps" aria-label="处理步骤">${path.steps.map(([title, text], index) =>
        `<li><span class="step-marker" aria-hidden="true">${index + 1}</span>
          <h3>${esc(title)}</h3><p>${esc(text)}</p></li>`
      ).join('')}</ol>
      <div class="architecture-outcome">
        <div><h3>${esc(path.result)}</h3><p>${esc(path.note)}</p></div>
        <a class="text-link" href="${esc(path.href)}">${esc(path.action)} ${icon('arrow', 17)}</a>
      </div>
    </div>`).join('')}
  </section>`;
}

// Keep tab changes local. Navigating the full application would tear down
// the embedded episode, restart playback state and jump to the page top.
export function bindArchitecture(host, query) {
  const section = host.querySelector('.case-architecture');
  if (!section) return;
  const paths = section.querySelectorAll('[data-flow]');
  const panels = section.querySelectorAll('[data-steps]');
  const jump = host.querySelector('[data-architecture-link]');
  const title = section.querySelector('h2');
  const focusArchitecture = () => {
    title.focus({ preventScroll: true });
    section.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  function onLink(event) {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a');
    if (!link?.matches('[data-flow], [data-case-start], [data-architecture-link]')) return;
    event.preventDefault();
    const href = link.getAttribute('href');
    if (link.dataset.flow) {
      for (const other of paths) {
        if (other === link) other.setAttribute('aria-current', 'true');
        else other.removeAttribute('aria-current');
      }
      for (const panel of panels) panel.hidden = panel.dataset.steps !== link.dataset.flow;
      jump.setAttribute('href', href);
      history.replaceState(history.state, '', href);
    } else if (link === jump) {
      if (location.hash !== href) history.pushState(null, '', href);
      focusArchitecture();
    } else {
      history.replaceState(history.state, '', href);
      host.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }
  section.addEventListener('click', onLink);
  jump.addEventListener('click', onLink);
  if (query.get('view') === 'architecture') {
    const current = section.querySelector('[aria-current]');
    jump.setAttribute('href', current.getAttribute('href'));
    focusArchitecture();
  }
}
