import info from './jaw.json' with { type: 'json' };
import { asset } from '../template.js';

// Pose-space coordinates for the nine views rendered by the neural head.
// Axes are jaw opening and lip rounding (negative values spread the lips).
const sites = [[0, 0], [.19, 0], [.43, 0], [.68, 0], [1, 0],
  [.10, 1], [.42, 1], [.81, .85], [.41, -1]];
const faces = [[0, 1, 5], [1, 2, 6], [1, 6, 5], [2, 3, 6], [3, 7, 6], [3, 4, 7],
  [0, 8, 1], [1, 8, 2], [2, 8, 3], [3, 8, 4]];
const clamp = x => Math.min(1, Math.max(0, x));

// Only the containing triangle contributes. Adjacent triangles meet at
// exactly the same surface. There is no threshold switch between vowels.
export function lipShape(open = 0, form = 0) {
  const x = clamp(open);
  const upper = Math.min(x / .10, 1, 1 - .15 * (x - .42) / .39, .85 * (1 - x) / .19);
  const lower = -Math.min(x / .41, (1 - x) / .59);
  const y = Math.max(lower, Math.min(upper, form));
  for (const ids of faces) {
    const [a, b, c] = ids.map(i => sites[i]);
    const dx = x - c[0], dy = y - c[1];
    const ax = a[0] - c[0], ay = a[1] - c[1], bx = b[0] - c[0], by = b[1] - c[1];
    const det = ax * by - ay * bx;
    const u = (dx * by - dy * bx) / det;
    const v = (dy * ax - dx * ay) / det;
    const w = 1 - u - v;
    if (Math.min(u, v, w) >= -1e-6) return { ids, weights: [clamp(u), clamp(v), clamp(w)] };
  }
  return { ids: [0, 1, 5], weights: [1, 0, 0] };
}

// Two cascaded low-pass stages solved over elapsed time, not over a
// count of renders. Keep independent inertia for the chin, lip corners
// and lip contact. The model gives a new target only every 20 ms.
function articulation() {
  let drive = 0;
  return (value, target, elapsed) => {
    const decay = Math.exp(-elapsed);
    const next = target + (value - target + elapsed * (drive - target)) * decay;
    drive = target + (drive - target) * decay;
    return next;
  };
}

function moveTowards(value, target, dt, close = .006) {
  return Math.max(value - dt * close, Math.min(value + dt * .006, target));
}

export function lipMixer() {
  let last, open = 0, form = 0, gap = 0, contact = 0;
  let jaw = articulation(), corners = articulation(), lipsTogether = articulation();
  function advance(pose, dt) {
    const active = pose?.energy > 0;
    const aim = active ? clamp(pose.open) : 0;
    // Taper large excursions without flattening soft syllables or
    // hard-clamping the whole upper range to a single mouth shape.
    const projected = jaw(open, aim * (1 - .23 * aim), dt / (active ? 24 : 21));
    open = active ? moveTowards(open, projected, dt) : projected;
    const width = active ? (pose.round || 0) - (pose.wide || 0) : 0;
    form = corners(form, width, dt / 34);
    if (!active && open < .005) {
      if (open || gap || form || contact) {
        jaw = articulation();
        corners = articulation();
        lipsTogether = articulation();
        gap = contact = open = form = 0;
      }
      return null;
    }
    // Keep the brief closure of /b/, /p/ and /m/, but let the lips ease
    // apart into the following vowel. Slow the approach near contact.
    const seal = active ? pose.touch || 0 : 0;
    contact = lipsTogether(contact, seal, dt / (seal > contact ? 11 : 21));
    const nextGap = open * (1 - contact);
    gap = active ? moveTowards(gap, nextGap, dt, .005 + .004 * gap) : nextGap;
    return true;
  }

  return (pose, now) => {
    const elapsed = last == null ? 1000 / 60 : Math.max(0, now - last);
    last = now;
    // Use a bounded number of scalar substeps only on slow frames. The
    // geometry, textures and the visible frame are each drawn just once.
    const duration = pose?.energy ? Math.min(elapsed, open ? 34 : 1000 / 60) : elapsed;
    const history = duration > 18 ? pose?.history : null;
    const dt = duration / (1 + (history?.length || 0));
    if (history) for (const intermediate of history) advance(intermediate, dt);
    if (!advance(pose, dt)) return null;
    const lips = lipShape(gap, form);
    // A bilabial consonant brings the lip edges into contact without
    // instantly undoing lip rounding, lifting the cheeks or closing the jaw.
    if (Math.abs(gap - open) > .0001) lips.pose = lipShape(open, form);
    return lips;
  };
}

export const roi = { x: 192, y: 416, w: 416, h: 328 };
export function region(id) {
  const tile = id - 1;
  return id ? { x: 768 + tile % 2 * 320, y: (tile >> 1) * 256, w: 320, h: 256 } : roi;
}

export const elements = new Uint16Array(info.triangle);
export const vertexCount = info.points + info.bounds.length;
const coords = info.points * 2, stride = 9 * coords;
const basisSize = stride * (info.coefficients + 1);
const frames = Object.values(info.spans).reduce((n, [, count]) => n + count, 0);
let ready;

export function loadJaw() {
  if (!ready) {
    ready = fetch(asset('assets/xiaoguan/jaw-mesh.bin?v=' + info.rev), { signal: AbortSignal.timeout(10000) })
      .then(async r => {
        if (!r.ok) throw Error('No jaw mesh');
        return new JawMesh(new Int16Array(await r.arrayBuffer()));
      }).catch(() => { ready = null; return null; });
  }
  return ready;
}

// Each video frame has its own projected tissue landmarks. A quantized
// low-rank basis keeps the per-frame data small. Coordinates are measured
// in the 416 × 328 lower face, not in screen or CSS pixels.
export class JawMesh {
  constructor(data) {
    if (data.length !== basisSize + frames * info.coefficients) throw Error('Incomplete jaw mesh');
    this.data = data;
    this.positions = new Float32Array(stride);
    this.previous = -1;
  }

  at(clip, index) {
    const span = info.spans[clip];
    if (!span || !Number.isFinite(index)) return;
    const frame = span[0] + Math.max(0, Math.min(span[1] - 1, Math.floor(index)));
    if (this.previous === frame) return this.positions;
    this.previous = frame;
    const { coefficients } = info;
    const { data, positions } = this;
    const offset = basisSize + frame * coefficients;
    for (let j = 0; j < stride; j++) {
      let value = data[j];
      for (let i = 0; i < coefficients; i++) value += data[offset + i] * data[(i + 1) * stride + j] / 30000;
      positions[j] = value / 64;
    }
    return positions;
  }
}

// One destination vertex, three registered source UVs and a feather value.
// All positions and samples come from the *same* decoded instant.
function axis(points, shape, index) {
  const { ids, weights } = shape;
  return points[ids[0] * coords + index] * weights[0] +
    points[ids[1] * coords + index] * weights[1] +
    points[ids[2] * coords + index] * weights[2];
}

// In the registered topology points 4 and 5 are the commissures. Use
// the surrounding vowel for their track, independently of the aperture.
// Translate the sealed lip midline with the jaw. Anchor the ends to the
// measured corner heights so /m/ after a rounded vowel cannot form a grin.
function contactTransform(points, lips) {
  const mouth = i => axis(points, lips, i);
  const pose = i => axis(points, lips.pose, i);
  const left = mouth(8), right = mouth(10);
  const a = pose(8), b = pose(10);
  const dy0 = pose(9) - mouth(9), dy1 = pose(11) - mouth(11);
  const mid = (pose(1) + pose(3) - mouth(1) - mouth(3)) / 2;
  return { left, width: right - left, a, span: b - a, dy0, dy1, mid };
}

export function project(vertices, positions, shape, skin) {
  const { ids, weights, pose } = shape;
  const seal = pose && contactTransform(positions, shape);
  const rects = ids.map(region);
  const surrounding = pose && skin ? pose.ids.map(region) : null;
  for (let v = 0; v < vertexCount; v++) {
    const base = 9 * v;
    const fixed = info.bounds[v - info.points];
    let x = 0, y = 0;
    for (let t = 0; t < 3; t++) {
      const offset = ids[t] * coords + v * 2;
      const u = fixed ? fixed[0] : positions[offset];
      const w = fixed ? fixed[1] : positions[offset + 1];
      x += u * weights[t];
      y += w * weights[t];
      if (surrounding) {
        const view = surrounding[t];
        const point = pose.ids[t] * coords + v * 2;
        const sx = fixed ? fixed[0] : positions[point];
        const sy = fixed ? fixed[1] : positions[point + 1];
        skin[v * 7 + 2 * t] = (view.x + sx * view.w / roi.w) / 1408;
        skin[v * 7 + 2 * t + 1] = (view.y + sy * view.h / roi.h) / 1024;
      }
      const rect = rects[t];
      vertices[base + 2 + 2 * t] = (rect.x + u * rect.w / roi.w) / 1408;
      vertices[base + 3 + 2 * t] = (rect.y + w * rect.h / roi.h) / 1024;
    }
    if (seal && !fixed) {
      // 0–5 and 8–41 are the inner and outer lip contours. Nose, jaw
      // and facial landmarks use the uncompressed pose at the same instant.
      if (v < 6 || (v >= 8 && v < 42)) {
        const u = clamp((x - seal.left) / seal.width);
        x = seal.a + u * seal.span;
        const edge = seal.dy0 + u * (seal.dy1 - seal.dy0);
        y += edge + 4 * u * (1 - u) * (seal.mid - edge);
      } else {
        x = axis(positions, pose, v * 2);
        y = axis(positions, pose, v * 2 + 1);
      }
    }
    vertices[base] = x / roi.w * 2 - 1;
    vertices[base + 1] = 1 - y / roi.h * 2;
    vertices[base + 8] = fixed ? 0 : clamp((y - 40) / 55);
  }
  // Interpolate distance to the outer lip edge across the triangles.
  // During a seal, use the closed rendering only on the lips, then feather
  // back to the original vowel. This keeps the dimples from flashing.
  if (surrounding) {
    for (let v = 0; v < vertexCount; v++) {
      let distance2 = 0;
      if (v === 6 || v === 7 || v >= 42) {
        distance2 = Infinity;
        for (let k = 2; k < 24; k++) {
          if (k === 6 || k === 7) continue;
          const dx = (vertices[9*v] - vertices[9*k]) * roi.w * .5;
          const dy = (vertices[9*v + 1] - vertices[9*k + 1]) * roi.h * .5;
          distance2 = Math.min(distance2, dx * dx + dy * dy);
        }
      }
      skin[7*v + 6] = Math.sqrt(distance2);
    }
  }
  return vertices;
}
