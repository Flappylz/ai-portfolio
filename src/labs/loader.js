const entries = {
  knowledge: () => Promise.all([import('./knowledge.js'), import('./knowledge.css')]),
  reschedule: () => Promise.all([import('./reschedule.js'), import('./reschedule.css')]),
  evaluation: () => Promise.all([import('./evaluation.js'), import('./evaluation.css')])
};

export function loadLab(host, id, query) {
  let disposed = false;
  let cleanup;
  async function start() {
    host.setAttribute('aria-busy', 'true');
    try {
      const [{ mount }] = await entries[id]();
      if (disposed || !host.isConnected) return;
      host.replaceChildren();
      cleanup = mount(host, query);
    } catch {
      if (disposed || !host.isConnected) return;
      host.innerHTML = '<p role="alert">应用暂时无法载入，请检查网络后重试。</p><button type="button">重新载入</button>';
      host.querySelector('button').onclick = () => location.reload();
    } finally {
      host.removeAttribute('aria-busy');
    }
  }
  start();
  return () => {
    disposed = true;
    cleanup?.();
  };
}
