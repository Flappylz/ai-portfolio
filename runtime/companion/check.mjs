import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gestures } from '../../src/companion/motion.js';
import clips from '../../src/companion/clips.json' with { type: 'json' };

const directory = new URL('../../public/assets/xiaoguan/', import.meta.url);
const required = ['listen', 'speak', 'think', 'rest', ...Object.keys(gestures)].sort();
assert.deepEqual(Object.keys(clips).sort(), required);
assert.deepEqual((await readdir(directory)).filter(file => file.endsWith('.mp4')).sort(),
  required.map(name => name + '.mp4'));
const poster = await readFile(new URL('poster.webp', directory));
assert.equal(poster.toString('ascii', 8, 12), 'WEBP');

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
  assert.equal(data.readUInt16BE(entry + 28), 1024);
  assert.equal(data.readUInt16BE(entry + 30), 512);
  const table = data.indexOf('stts');
  assert.equal(data.readUInt32BE(table + 8), 1);
  assert.equal(data.readUInt32BE(table + 12), lengths.length);
  assert.equal(data.readUInt32BE(data.indexOf('mdhd') + 16), fps * data.readUInt32BE(table + 16));
  assert.ok(fps >= 30 && lengths.length >= fps);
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
console.log('Verified ' + required.length + ' motion tracks and ' + frames + ' synchronized portrait samples.');
