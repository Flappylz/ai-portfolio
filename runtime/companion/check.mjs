import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gestures } from '../../src/companion/motion.js';
import clips from '../../src/companion/clips.json' with { type: 'json' };

import jaw from '../../src/companion/jaw.json' with { type: 'json' };

const directory = new URL('../../public/assets/xiaoguan/', import.meta.url);
const required = ['listen', 'speak', 'think', 'rest', ...Object.keys(gestures)].sort();
assert.deepEqual(Object.keys(clips).sort(), required);
assert.deepEqual((await readdir(directory)).filter(file => file.endsWith('.mp4')).sort(),
  required.map(name => name + '.mp4'));
const poster = await readFile(new URL('poster.webp', directory));
assert.equal(poster.toString('ascii', 8, 12), 'WEBP');

const weights = await readFile(new URL('mandarin-v2.bin', directory));
assert.equal(weights.length, 2 * 30102 * 4);
assert.equal(createHash('sha256').update(weights).digest('hex'), 'f95c252ecd9dc8dcbf52f4688fbd7392d9f9838ba6245be4dcdd5ecf6cf6cc03');
const mesh = await readFile(new URL('jaw-mesh.bin', directory));
assert.equal(createHash('sha256').update(mesh).digest('hex').slice(0, 12), jaw.rev);
assert.deepEqual(Object.keys(jaw.spans), Object.keys(clips));
assert.equal(jaw.points, 68);
assert.equal(jaw.coefficients, 16);
assert.equal(jaw.triangle.length % 3, 0);
assert.ok(jaw.triangle.every(i => Number.isInteger(i) && i >= 0 && i < jaw.points + jaw.bounds.length));

// Verify the actual H.264 length-prefixed samples, keyframes, timebase and
// canvas size. An MP4 duration or a high nominal frame rate alone isn't proof.
let frames = 0;
for (const [name, { rev, fps, start, config, lengths }] of Object.entries(clips)) {
  const data = await readFile(new URL(name + '.mp4', directory));
  assert.equal(createHash('sha256').update(data).digest('hex').slice(0, 12), rev, name);
  assert.equal(data.toString('ascii', start - 4, start), 'mdat');
  const [avc, bytes] = config;
  assert.equal(data.toString('ascii', avc - 4, avc), 'avcC');
  assert.equal(data.readUInt32BE(avc - 8), bytes + 8);
  assert.equal(data[avc], 1);
  assert.equal(data[avc + 4] & 3, 3);
  const entry = data.indexOf('avc1', data.indexOf('stsd'));
  assert.equal(data.readUInt16BE(entry + 28), 1408);
  assert.equal(data.readUInt16BE(entry + 30), 1024);
  const table = data.indexOf('stts');
  assert.equal(data.readUInt32BE(table + 8), 1);
  assert.equal(data.readUInt32BE(table + 12), lengths.length);
  assert.equal(data.readUInt32BE(data.indexOf('mdhd') + 16), fps * data.readUInt32BE(table + 16));
  assert.equal(fps, 45);
  assert.ok(lengths.length >= fps);
  assert.deepEqual(jaw.spans[name], [frames, lengths.length], name);
  assert.equal(data.subarray(0, start).indexOf('ctts'), -1);
  let offset = start;
  for (const [i, size] of lengths.entries()) {
    const end = offset + size;
    let idr = false, hasVideo = false;
    while (offset < end) {
      const length = data.readUInt32BE(offset);
      assert.ok(length > 0 && offset + length + 4 <= end);
      const type = data[offset + 4] & 31;
      idr ||= type === 5;
      hasVideo ||= type === 5 || type === 1;
      offset += length + 4;
    }
    assert.equal(offset, end);
    assert.ok(hasVideo);
    assert.equal(idr, i % fps === 0, name + ' sample ' + i);
  }
  assert.equal(offset, data.length);
  frames += lengths.length;
}
assert.equal(frames, 900);
assert.equal(mesh.length, 2 * (jaw.points * 2 * 9 * (jaw.coefficients + 1) + frames * jaw.coefficients));
console.log('Verified ' + required.length + ' motion tracks and ' + frames + ' synchronized portrait samples.');
