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

const smooth = n => {
  const t = Math.max(0, Math.min(1, n));
  return t * t * (3 - 2 * t);
};

// Indices refer to the six alternate renders in the atlas. Negative means
// the neutral face. Use adjacent poses so teeth stay sharp in transitions.
export function lipShape({ open, round, wide, energy } = {}) {
  if (!(energy > .04)) return [-1, -1, 0];
  if (round > .23 && round > wide && round > .46 * energy) {
    if (open < .2) return [-1, 4, smooth(energy * 1.7)];
    return [4, 5, smooth((open - .2) / .46)];
  }
  if (wide > .21 && wide > .45 * energy && open < .58) {
    if (open < .32) return [-1, 3, smooth(energy * 1.55)];
    return [3, 1, smooth((open - .32) / .26)];
  }
  if (open < .26) return [-1, 0, smooth(open / .26)];
  if (open < .61) return [0, 1, smooth((open - .26) / .35)];
  return [1, 2, smooth((open - .61) / .39)];
}

export function nextPose(state, last, step) {
  if (state === 'thinking' && last !== 'think') return 'think';
  if (state === 'speaking' && last !== 'speak') return 'speak';
  if (state === 'hearing' && last !== 'nod') return 'nod';
  if (last === 'listen') return step % 4 === 1 ? 'rest' : 'speak';
  return 'listen';
}

export function canvasPainter(canvas) {
  const out = canvas.getContext('2d', { alpha: false });
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 168;
  const patch = tile.getContext('2d');
  const mask = document.createElement('canvas');
  mask.width = tile.width;
  mask.height = tile.height;
  const brush = mask.getContext('2d');
  brush.setTransform(121, 0, 0, 82, 132, 83);
  const edge = brush.createRadialGradient(0, 0, .62, 0, 0, 1);
  edge.addColorStop(0, '#000');
  edge.addColorStop(1, 'transparent');
  brush.fillStyle = edge;
  brush.fillRect(-1, -1, 2, 2);
  const draw = (frame, i) => patch.drawImage(frame, 512 + (i % 2) * 256, Math.floor(i / 2) * 168,
    256, 168, 0, 0, 256, 168);
  return (frame, pose) => {
    out.drawImage(frame, 0, 0, 512, 512, 0, 0, 512, 512);
    const [a, b, t] = lipShape(pose);
    if (b < 0) return;
    patch.globalCompositeOperation = 'source-over';
    if (a >= 0) {
      draw(frame, a);
      patch.globalAlpha = t;
    }
    draw(frame, b);
    patch.globalAlpha = 1;
    patch.globalCompositeOperation = 'destination-in';
    patch.drawImage(mask, 0, 0);
    out.globalAlpha = a < 0 ? t : 1;
    out.drawImage(tile, 128, 208);
    out.globalAlpha = 1;
  };
}
