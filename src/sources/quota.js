function validQuota(value) {
  return Number.isInteger(value?.remaining) && value.remaining >= 0 && value.remaining <= 5 &&
    (value.code === null || (value.remaining === 0 && ['daily_limit', 'rate_limit'].includes(value.code))) &&
    Number.isSafeInteger(value.resetAt) && value.resetAt > Date.now();
}

// POST can report a limit even when the read endpoint is unreachable.
function nextBeijingMidnight() {
  const hour = 3600000;
  return (Math.floor((Date.now() + 8 * hour) / (24 * hour)) * 24 + 16) * hour;
}

export function watchQuota(origin, doc, render) {
  let pending, timeout, expiry, last;
  function cancel() {
    clearTimeout(timeout);
    clearTimeout(expiry);
    pending?.abort();
    pending = null;
  }
  function publish(value) {
    last = value;
    render(value, false);
    if (value) expiry = setTimeout(refresh, Math.min(2147483647, value.resetAt - Date.now()));
  }
  async function refresh(limitCode) {
    cancel();
    if (last?.resetAt <= Date.now()) last = null;
    // Honor a just-rejected POST even if the accompanying GET fails. A later
    // refresh can reflect a different network before the daily reset.
    const rejected = limitCode && { remaining: 0, code: limitCode, resetAt: last?.resetAt || nextBeijingMidnight() };
    render(rejected || (last?.remaining === 0 ? last : undefined), true);
    const controller = pending = new AbortController();
    timeout = setTimeout(() => {
      cancel();
      publish(rejected || null);
    }, 2500);
    let value;
    try {
      const response = await fetch(origin + '/api/podcast/quota', {
        method: 'GET', credentials: 'omit', cache: 'no-store', signal: controller.signal,
      });
      if (response.status === 200) value = await response.json();
    } catch { /* A missing quota endpoint must not block generation. */ }
    if (controller.signal.aborted) return;
    clearTimeout(timeout);
    pending = null;
    if (!validQuota(value)) value = null;
    publish(rejected && rejected.resetAt > Date.now() && value?.remaining !== 0 ? rejected : value);
  }
  function resume() {
    if (!doc.hidden) void refresh();
  }
  doc.addEventListener?.('visibilitychange', resume);
  doc.defaultView?.addEventListener('online', resume);
  void refresh();
  return { refresh, destroy() {
    cancel();
    doc.removeEventListener?.('visibilitychange', resume);
    doc.defaultView?.removeEventListener('online', resume);
  } };
}
