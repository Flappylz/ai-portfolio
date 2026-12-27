import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeClip } from '../src/companion/decoder.js';
import { Portrait } from '../src/companion/renderer.js';

import { readFile } from 'node:fs/promises';
import { canvasPainter } from '../src/companion/paint.js';
import { loadJaw } from '../src/companion/jaw.js';

const info = { name: 'listen', fps: 45, lengths: Array(900).fill(1), duration: 20,
  offsets: Array.from({length: 901}, (_, i) => i), data: new Uint8Array(900), config: [0,4] };
function scene(t, {notify=true, deny=false, codec=false}={}) {
  let now = 0, seq = 0, callbacks = new Map(), pixels = 0, reads = 0;
  const rates = [], painted = [], closed = [];
  function stub(k, v) {
    const old = Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{configurable:true,value:v});
    t.after(()=>old?Object.defineProperty(globalThis,k,old):delete globalThis[k]);
  }
  const el = { currentTime:0, readyState:4, paused:true, ended:false, playbackRate:1, picture:0,
    play() { this.paused=false; return Promise.resolve(); }, pause() { this.paused=true; },
    load(){},removeAttribute(){},
    getVideoPlaybackQuality(){return {totalVideoFrames:2*Math.floor(el.picture/2),droppedVideoFrames:0}},
    cancelVideoFrameCallback(id){ callbacks.delete(id); }
  };
  if (notify)el.requestVideoFrameCallback=fn=>{ callbacks.set(++seq,fn);return seq };
  stub('document',{hidden:false, createElement(name){
    if (name==='video')return el;
    assert.equal(name,'canvas');
    return {getContext(){return {
      drawImage(canvas,x,y,w,h){assert.ok(y+h<=416);pixels=canvas.pixels},
      getImageData(){reads++;if(deny)throw Error('disabled');
        return {data:new Uint8ClampedArray(80*48*4).fill(pixels)}}
    }}};
  }});
  stub('performance',{now:()=>now});
  if (codec) {
    stub('VideoDecoder',class {
      constructor({output}){this.output=output}
      configure(){}
      decode(chunk){this.output({timestamp:chunk.timestamp,close(){closed.push(chunk.timestamp)}})}
      close(){}
      flush(){return Promise.resolve()}
    });
    stub('EncodedVideoChunk',class {constructor(x){Object.assign(this,x)}});
  }
  const p=Object.create(Portrait.prototype);
  let samples=0;
  Object.assign(p,{signal:new AbortController().signal,canvas:{dataset:{}},step:0,total:0,previous:null,
    onRate:n=>rates.push(n),onGesture(){},sample(){samples++;return {energy:1}},
    paint(frame,motion,at,name,index,held=false){
      this.canvas.pixels=(frame.picture%20)*10;
      painted.push([at,index,held]);return true;
    },recover(){throw Error('unexpected recovery')}});
  const src=p.next=decodeClip(info,!codec,()=>assert.fail(),(s,n,m)=>p.videoFrame(s,n,m));
  function tick(ms) { now=ms;p.animate(ms) }
  function send(ms,idx,serial=idx+1) {
    now=ms;
    const [key,fn]=callbacks.entries().next().value;
    callbacks.delete(key);el.picture=idx;
    fn(now,{mediaTime:Math.floor(idx*1e6/45)/1e6,presentedFrames:serial});
  }
  t.after(()=>src.close());
  return {p,el,src,tick,send,rates,painted,closed,callbacks,get reads(){return reads},get samples(){return samples}};
}

test('Media PTS drives mesh and paints immediately even if playback position and quality are stale', t=>{
 const s=scene(t); s.tick(0);
 assert.equal(s.p.total,0);
 assert.equal(s.callbacks.size,1);
 s.send(1,0);s.send(22,1);s.tick(23);
 assert.equal(s.p.total,1);
 assert.equal(s.painted.at(-1)[1],1);
 assert.equal(s.reads,0);
 s.send(24,1,3);s.send(25,0,4);s.send(26,2,2);
 assert.equal(s.p.total,1);
 s.send(45,4,6);
 assert.equal(s.p.total,2);
 assert.equal(s.painted.at(-1)[1],4);
 assert.equal(s.callbacks.size,1);
});

test('45 unique pictures with a counter updated in pairs. No double credit at 120Hz', t=>{
 const s=scene(t);s.tick(0);
 let i=1,changes=0,q=0;
 for(let n=1;n<=480;n++){
   const time=n*1000/120;
   while(i*1000/45<=time){
    s.send(i*1000/45,i++);
    const next=s.el.getVideoPlaybackQuality().totalVideoFrames;
    if(q!==next)changes++;
    q=next;
   }
   s.tick(time);
 }
 assert.equal(changes,90);
 assert.equal(s.p.total,180);
 assert.deepEqual(s.rates,[45,45]);
 assert.equal(s.reads,0);
 const video=s.painted.filter(([, ,held])=>!held);
 assert.equal(video.length,181);
 assert.ok(s.samples>=480 && s.samples<=480+181);
 assert.ok(s.painted.filter(([, ,held])=>held).length>=300);
 for(let j=1;j<s.painted.length;j++){
   const [time,index,held]=s.painted[j], previous=s.painted[j-1];
   assert.ok(time-previous[0]<14);
   if(held)assert.equal(index,previous[1]);
 }
});

test('No rVFC. Clock and quality changes cannot prove pixels, actual changes work at fixed media time', t=>{
 const s=scene(t,{notify:false});s.tick(0);
 s.el.getVideoPlaybackQuality=()=>({totalVideoFrames:s.el.currentTime*100,droppedVideoFrames:0});
 for(let n=1;n<=100;n++){s.el.currentTime=n/100; s.tick(n*10)}
 assert.equal(s.p.total,0);
 s.el.picture=1;s.tick(1020);s.tick(1040);assert.equal(s.p.total,1);
 s.el.picture=2;s.tick(1060);assert.equal(s.p.total,2);
 assert.ok(s.reads>0);
});
test('A stalled rVFC falls back to pulls and recovers without double credit', t=>{
 const s=scene(t);s.tick(0);s.send(21,1);
 s.tick(62);s.el.picture=2;s.tick(82);s.tick(83);
 assert.equal(s.p.total,2);
 s.send(84,2);s.send(106,3);s.send(128,4);s.send(150,5);
 assert.equal(s.p.total,5);
 assert.equal(s.src.pulling,false);
 const reads=s.reads;
 s.tick(155);s.send(172,6);
 assert.equal(s.reads,reads);
 assert.equal(s.p.total,6);
});
test('Slow callback delivery (22.5 Hz) vs an actual 45 Hz element and a 60 Hz pull clock',t=>{
 const s=scene(t);s.tick(0);
 let i=2;
 for(let n=1;n<=240;n++){
   const time=n*1000/60;
   while(i*1000/45<=time){
     s.send(i*1000/45,i);
     i+=2;
   }
   s.el.picture=Math.floor(n*45/60);
   s.el.currentTime=time/1000;
   s.tick(time);
 }
 assert.ok(s.reads>0);
 assert.ok(s.p.total>=160 && s.p.total<=180,String(s.p.total));
 assert.ok(s.rates.length===2 && s.rates.every(r=>r>=30 && r<=45));
});
test('A 22.5 Hz element cannot earn credit for skipped or repeated pictures',t=>{
 const s=scene(t,{notify:false});s.tick(0);
 for(let n=1;n<=240;n++){
   s.el.picture=Math.floor(n*22.5/60);
   s.el.currentTime=n/60;
   s.tick(n*1000/60);
 }
 assert.equal(s.p.total,90);
 assert.ok(s.rates.every(r=>r<30));
});
test('Unreadable pixels leave playback alive and report zero even across a full stall', t=>{
 const s=scene(t,{notify:false,deny:true});
 for(let n=0;n<=120;n++){s.el.picture=n;s.tick(n*1000/60)}
 assert.equal(s.reads,1);
 assert.equal(s.p.canvas.dataset.live,'true');
 assert.deepEqual(s.rates,[0]);
 assert.ok(s.painted.length>100);
});
test('Pause, stale callback, resume, close and clip ownership', t=>{
 const s=scene(t);s.tick(0);
 const [fn]=s.callbacks.values();
 s.src.pause(); assert.equal(s.callbacks.size,0);
 s.tick(30);fn(33,{mediaTime:0.2,presentedFrames:5});
 assert.equal(s.callbacks.size,1);assert.equal(s.p.total,0);
 s.send(34,1);assert.equal(s.p.total,1);
 const [late]=s.callbacks.values();
 s.src.close();late(100,{mediaTime:1,presentedFrames:8});
 assert.equal(s.callbacks.size,0);assert.equal(s.p.total,1);
 s.p.videoFrame({},130,{mediaTime:1,presentedFrames:99});assert.equal(s.p.total,1);
});
test('Actual FrameQueue, 120Hz sample clock: unique 45Hz frames, release all decoder outputs', t=>{
 const s=scene(t,{codec:true});
 // End one tick beyond 4 s so the frame at exactly 4 s is eligible
 // even when accumulated deltas round to 3.999999999999 seconds.
 for(let i=0;i<=481;i++)s.tick(1000*i/120);
 assert.equal(s.callbacks.size,0);assert.equal(s.reads,0);
 // Speaker motion follows the display, only new pictures advance video.
 assert.equal(s.samples,482);
 assert.equal(s.painted.length,482);
 assert.equal(s.painted.filter(a=>a[2]).length,301);
 assert.deepEqual(s.painted.filter(a=>!a[2]).map(a=>a[1]),Array.from({length:181},(_,i)=>i));
 assert.deepEqual(s.rates,[45,45]);
 assert.equal(s.closed.length,180);
 assert.equal(new Set(s.closed).size,180);
});
test('A rate of 29.9 is below 30 and a missing queue does not keep a stale panel rate', t=>{
 const s=scene(t,{codec:true});s.tick(0);s.p.total=60;s.tick(2006);
 assert.deepEqual(s.rates,[29]);
 s.src.take=()=>null;
 s.tick(4006);s.tick(6006);assert.equal(s.rates.at(-1),0);
});

test('同一口型着色器在静听时只预热一次，显示层和语音状态保持静止', async t => {
  const originalFetch = globalThis.fetch;
  const originalDocument = globalThis.document;
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });
  const mesh = await readFile(new URL('../public/assets/xiaoguan/jaw-mesh.bin', import.meta.url));
  globalThis.fetch = async () => new Response(mesh);
  const visible = [];
  const uploads = [];
  let draws = 0, flushes = 0;
  const gl = new Proxy({
    NO_ERROR: 0,
    getProgramParameter: () => true,
    getError: () => 0,
    isContextLost: () => false,
    getExtension: () => null,
    drawElements() { draws++; },
    flush() { flushes++; },
    texImage2D(...args) { uploads.push(args.at(-1)); },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const offscreen = { getContext: kind => kind === 'webgl' ? gl : null };
  globalThis.document = { createElement: () => offscreen };
  const canvas = {
    dataset: {}, getContext: () => ({ drawImage(source) { visible.push(source); } }),
  };
  const paint = canvasPainter(canvas);
  assert.ok(await loadJaw());
  const first = {}, second = {}, spoke = {};
  assert.equal(paint(first, undefined, 0, 'listen', 0), false);
  assert.equal(paint(second, undefined, 22, 'listen', 1), false);
  assert.deepEqual(uploads, [first]);
  assert.equal(draws, 1);
  assert.equal(flushes, 1);
  assert.deepEqual(visible, [first, second]);
  assert.equal(canvas.dataset.surface, undefined);
  assert.equal(paint(spoke, { open: .55, energy: .8, round: .1, wide: 0 }, 56, 'speak', 1), true);
  assert.deepEqual(visible, [first, second, spoke, offscreen]);
  assert.deepEqual(uploads, [first, spoke]);
  assert.equal(draws, 2);
  assert.equal(flushes, 1);
  assert.equal(canvas.dataset.surface, 'mesh');
  const vowel = { open: .6, energy: .8 };
  assert.equal(paint(spoke, vowel, 64, 'speak', 1, true), true);
  assert.equal(draws, 3);
  assert.deepEqual(uploads, [first, spoke]);
  assert.deepEqual(visible.slice(-2), [spoke, offscreen]);

  // A native video can advance between rVFC and rAF. Repeated lip draws
  // must use the original clean pixels and the matching cached texture.
  const copies = [], clean = {};
  clean.getContext = () => ({ canvas: clean, drawImage: (...args) => copies.push(args) });
  globalThis.document = { createElement: () => clean };
  const player = { videoWidth: 1408 };
  paint(player, vowel, 78, 'speak', 2);
  paint(player, vowel, 86, 'speak', 2, true);
  paint(player, vowel, 94, 'speak', 2, true);
  assert.deepEqual(visible.slice(-6), [player, offscreen, clean, offscreen, clean, offscreen]);
  assert.deepEqual(copies, [[player, 192, 416, 416, 328, 0, 0, 416, 328]]);
  assert.deepEqual(uploads, [first, spoke, player]);
  paint(player, vowel, 100, 'speak', 3);
  assert.equal(copies.length, 2);
  assert.deepEqual(uploads, [first, spoke, player, player]);
  paint.close();
});

test('新片段首个原生回调未到，60 Hz 两个刷新周期内开始取画面，嘴部更新不重置等待时钟', t => {
  const s = scene(t);
  s.tick(0);
  s.tick(1000 / 60);
  assert.equal(s.painted.at(-1)[2], true);
  assert.equal(s.reads, 0);
  s.el.picture = 1;
  s.tick(2000 / 60);
  assert.equal(s.src.pulling, true);
  assert.equal(s.painted.at(-1)[2], false);
  assert.equal(s.reads, 1);
  s.el.picture = 2;
  s.tick(50);
  assert.equal(s.p.total, 1);
  s.send(52, 2);
  assert.equal(s.p.total, 1);
});

test('打断后在同一张底图上收口，静听期停止局部绘制和语音采样', t => {
  const s = scene(t, { codec: true });
  const held = [];
  s.p.paint = (frame, motion, now, key, index, retry) => {
    held.push([index, Boolean(retry)]);
    return now < 8;
  };
  for (const time of [0, 8, 16, 20, 22, 25, 33, 40]) s.tick(time);
  assert.deepEqual(held, [[0, false], [0, true], [1, false]]);
  assert.equal(s.samples, 3);
  assert.equal(s.p.total, 2);
});
