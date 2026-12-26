// Local rules run first. The optional classifier only sees a short, scrubbed
// utterance and allowlisted context labels, never account data or chat history.
const endpoint = 'https://flz-portfolio-bank-intent.760871196.workers.dev/intent';
export function intentPayload(text, context = {}) {
  const clean = text.normalize('NFKC').trim().replace(/林晓|陈宇|周宁/g, '联系人');
  if (!/^[\p{Script=Han}，、！。？!?,. ]{2,96}$/u.test(clean)
    || /密码|卡号|验证码|证件|住址|身份证|手机号|口令|密钥|账号|实名|我叫|我姓|地址|姓名|电话|(?:[零〇一二三四五六七八九幺]\s*){5}/u.test(clean)) return null;
  const labels = {};
  for (const key of ['intent','category','period','card','item']) {
    if (typeof context[key] === 'string' && /^[a-zA-Z]{2,12}$|^(?:餐饮|交通|购物|生活|娱乐|工资|转账|还款|其他)$/.test(context[key])) labels[key] = context[key];
  }
  return { text: clean, context:labels };
}
export async function resolveIntent({ text, context, signal }) {
  const body = intentPayload(text, context);
  if (signal.aborted || !body) return null;
  const res = await fetch(endpoint, {
    method:'POST', credentials:'omit', referrerPolicy:'no-referrer', signal,
    headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body),
  });
  return res.ok ? res.json() : null;
}
