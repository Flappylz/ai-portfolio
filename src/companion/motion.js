export const gestures = {
  wink: '眨眼', nod: '点头', smile: '笑一笑', no: '摇头', closer: '靠近一点',
};

const triggers = [
  ['wink', /眨.{0,4}眼|眨一下|抛个媚眼|wink/i],
  ['smile', /微笑|笑一笑|笑一下|笑一个|笑笑|笑起来/],
  ['nod', /点点头|点(?:一下|个|下)?头/],
  ['no', /摇摇头|摇(?:一下|个|下)?头/],
  ['closer', /(?:靠|凑|离我|往前|走)近|靠前/],
];

export function requestGesture(text) {
  const parts = text.trim().split(/[，。？！,?!；;、]/).reverse();
  for (const part of parts) {
    if (/别|不要|不想|不能|不准|不许|没有|不必|不用|停止|不需要|让他|让她|他在|她在|我在|我刚|我会|我想笑/.test(part)) continue;
    if (/什么意|为什么|怎么写|怎么读|怎么说|代表|表示|解释|翻译|区别|识别|含义|点头之交|笑话/.test(part)) continue;
    const match = triggers.find(([, re]) => re.test(part));
    if (match) return match[0];
  }
}

export function nextPose(state, last, step) {
  if (state === 'thinking' && last !== 'think') return 'think';
  if (state === 'speaking') {
    if (last !== 'speak' && step % 7 !== 4) return 'speak';
    // Change the timing of blinks and pauses during a long answer. Keep
    // listening and resting head poses articulate throughout a sentence.
    if (last !== 'rest' && [1, 3, 4].includes(step % 7)) return 'rest';
    return last === 'listen' ? 'rest' : 'listen';
  }
  if (state === 'hearing' && last !== 'nod' && step % 3 !== 2) return 'nod';
  if (last === 'listen') return step % 5 === 3 ? 'speak' : 'rest';
  if (last === 'rest' && step % 7 === 2) return 'speak';
  return 'listen';
}

export { lipShape, lipMixer } from './jaw.js';
export { canvasPainter } from './paint.js';
