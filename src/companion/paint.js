import { lipMixer, lipShape, loadJaw, region, roi } from './jaw.js';
import { createSurface } from './surface.js';

// Lower-cost Canvas path if WebGL cannot import a decoded frame. Preserve
// the inner and outer lip boundaries and the chin, with a shared target for
// all three projections. A missing mesh uses the neutral-pose calibration.
const calibration = [
  [141, 288, 108, 125, 127, 150, 234], [143, 287, 107, 126, 134, 157, 237],
  [145, 285, 106, 124, 141, 167, 242], [145, 285, 105, 125, 150, 177, 247],
  [145, 284, 104, 123, 162, 191, 254], [153, 283, 107, 128, 130, 154, 234],
  [157, 282, 104, 124, 141, 168, 238], [155, 281, 105, 124, 155, 184, 248],
  [142, 287, 102, 121, 141, 166, 241],
];
function boundaries(points, id) {
  if (!points) return calibration[id];
  const j = id * points.length / 9;
  return [8, 10, 5, 1, 3, 7, 13].map(i => points[j + i]);
}

function bands() {
  // Import a decoded YUV frame once. Cropping directly from a video for
  // every patch can trigger dozens of identical conversions per frame.
  const atlas = document.createElement('canvas');
  atlas.width = 1408;
  atlas.height = 1024;
  const source = atlas.getContext('2d', { alpha: false });
  let cached, seal, lips;
  const tile = document.createElement('canvas');
  const mask = document.createElement('canvas');
  tile.width = mask.width = roi.w;
  tile.height = mask.height = roi.h;
  const patch = tile.getContext('2d');
  const brush = mask.getContext('2d');
  brush.setTransform(roi.w / 2, 0, 0, roi.h / 2, roi.w / 2, roi.h / 2);
  const edge = brush.createRadialGradient(0, 0, .60, 0, 0, 1);
  edge.addColorStop(0, '#000');
  edge.addColorStop(1, 'transparent');
  brush.fillStyle = edge;
  brush.fillRect(-1, -1, 2, 2);
  function blend(patch, { ids, weights }, groups, target) {
    const dx = [0, ...target.slice(0, 2), roi.w];
    const dy = [0, ...target.slice(2), roi.h];
    let total = 0;
    patch.globalCompositeOperation = 'source-over';
    for (let n = 0; n < 3; n++) {
      if (weights[n] < .001) continue;
      total += weights[n];
      patch.globalAlpha = weights[n] / total;
      const rect = region(ids[n]);
      const sx = [0, ...groups[n].slice(0, 2), roi.w].map(x => rect.x + x * rect.w / roi.w);
      const sy = [0, ...groups[n].slice(2), roi.h].map(y => rect.y + y * rect.h / roi.h);
      for (let j = 0; j < dy.length - 1; j++) {
        for (let i = 0; i < dx.length - 1; i++) {
          patch.drawImage(atlas, sx[i], sy[j], sx[i+1] - sx[i], sy[j+1] - sy[j],
            dx[i], dy[j], dx[i+1] - dx[i], dy[j+1] - dy[j]);
        }
      }
    }
    patch.globalAlpha = 1;
  }
  return (frame, positions, { ids, weights, pose }, held) => {
    if (cached !== frame || (frame.videoWidth && !held)) {
      source.drawImage(frame, 0, 0);
      cached = frame;
    }
    const groups = ids.map(id => boundaries(positions, id));
    const target = groups[0].map((_, i) => Math.round(
      groups[0][i] * weights[0] + groups[1][i] * weights[1] + groups[2][i] * weights[2]));
    // Use the same independent jaw and lip-centre tracks in 2D.
    if (pose) {
      const sections = pose.ids.map(id => boundaries(positions, id));
      const point = i => sections.reduce((sum, pts, k) => sum + pts[i] * pose.weights[k], 0);
      const shift = Math.round((point(3) + point(4) - target[3] - target[4]) / 2);
      for (const i of [0, 1, 6]) target[i] = Math.round(point(i));
      for (let i = 2; i <= 5; i++) target[i] += shift;
    }
    if (!pose) {
      blend(patch, { ids, weights }, groups, target);
    } else {
      // Without WebGL, restrict the seal to a soft ellipse over the mouth.
      // Render the outer face from the vowel, using the same jaw landmarks.
      blend(patch, pose, pose.ids.map(id => boundaries(positions, id)), target);
      if (!seal) {
        seal = document.createElement('canvas');
        seal.width = roi.w;
        seal.height = roi.h;
        lips = seal.getContext('2d');
      }
      blend(lips, { ids, weights }, groups, target);
      const [left, right, top, , , bottom] = target;
      const w = (right - left) * .5 + 9;
      const h = (bottom - top) * .5 + 8;
      lips.globalCompositeOperation = 'destination-in';
      lips.setTransform(w, 0, 0, h, (left + right) / 2, (top + bottom) / 2);
      const feather = lips.createRadialGradient(0, 0, .80, 0, 0, 1);
      feather.addColorStop(0, '#000');
      feather.addColorStop(1, 'transparent');
      lips.fillStyle = feather;
      lips.fillRect(-roi.w / w, -roi.h / h, 2 * roi.w / w, 2 * roi.h / h);
      lips.setTransform(1, 0, 0, 1, 0, 0);
      patch.drawImage(seal, 0, 0);
    }
    patch.globalCompositeOperation = 'destination-in';
    patch.drawImage(mask, 0, 0);
    return tile;
  };
}

export function canvasPainter(canvas) {
  const out = canvas.getContext('2d', { alpha: false });
  const mix = lipMixer();
  let mesh, surface, paintBands, primed = false, closed = false;
  void loadJaw().then(result => {
    if (closed || !result) return;
    mesh = result;
    try { surface = createSurface(); } catch { /* use Canvas */ }
  });

  // VideoFrame objects are immutable. A native <video> is not, so keep
  // the clean patch that matches the last video callback's calibration.
  // Always restore the original pixels before feathering a new lip shape.
  let patch;
  const { x, y, w, h } = roi;
  function paint(frame, pose, now = performance.now(), name, index, held = false) {
    const shape = mix(pose, now);
    if (held && frame.videoWidth && patch) out.drawImage(patch.canvas, x, y);
    else if (held) out.drawImage(frame, x, y, w, h, x, y, w, h);
    else {
      out.drawImage(frame, 0, 0, 768, 1024, 0, 0, 768, 1024);
      if (shape && frame.videoWidth) {
        if (!patch) {
          const base = document.createElement('canvas');
          base.width = w;
          base.height = h;
          patch = base.getContext('2d', { alpha: false });
        }
        patch.drawImage(frame, x, y, w, h, 0, 0, w, h);
      }
    }
    // Upload a real decoded atlas and issue one draw while still listening.
    // The shader runs offscreen; no warm-up pixels or fake motion reach the
    // portrait, and the first syllable does not wait on a cold GPU pipeline.
    if (!shape && (primed || !surface)) return false;
    const positions = mesh?.at(name, index);
    let layer;
    if (surface && positions) {
      try {
        layer = surface.draw(frame, positions, shape || lipShape(), held);
        primed = true;
      } catch { surface.close(); surface = null; }
    }
    if (!shape) return false;
    if (canvas.dataset) {
      const path = layer ? 'mesh' : positions ? 'bands' : 'basic';
      if (canvas.dataset.surface !== path) canvas.dataset.surface = path;
    }
    if (!layer) {
      paintBands ||= bands();
      layer = paintBands(frame, positions, shape, held);
    }
    out.drawImage(layer, roi.x, roi.y);
    return true;
  }
  paint.close = () => { closed = true; surface?.close(); };
  return paint;
}
