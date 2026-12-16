import test from 'node:test';
import assert from 'node:assert/strict';
import {detectOnsets,estimateTempo,clipOnsetsToTimeline,nearestOnset,snapItems,mixToMono} from '../public/audio-analysis.js';
import {soundStyles,soundBuffer} from '../public/motion.js';

function clicks(times,rate=16000,length=4){
  const data=new Float32Array(rate*length);
  let seed=7;
  for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;data[i]=(seed/2147483648)*.004;}
  for(const t of times){const start=Math.round(t*rate);for(let i=0;i<1600;i++)data[start+i]+=Math.sin(i*.9)*Math.exp(-i/300)*.8;}
  return data;
}

test('onsets are found at each hit and nowhere else',()=>{
  const hits=[.5,1.25,2,2.6,3.3];
  const found=detectOnsets(clicks(hits),16000);
  assert.equal(found.length,hits.length,JSON.stringify(found));
  hits.forEach((t,i)=>assert.ok(Math.abs(found[i]-t)<.06,`${found[i]} vs ${t}`));
  assert.deepEqual(detectOnsets(new Float32Array(16000),16000),[]);
});

test('a regular pulse gives its tempo',()=>{
  const beats=Array.from({length:12},(_,i)=>i*.5);
  assert.equal(estimateTempo(beats),120);
  assert.equal(estimateTempo([1,2]),null);
});

test('clip onsets map to the timeline and snapping moves only nearby items',()=>{
  assert.deepEqual(clipOnsetsToTimeline([.5,1.5,9],{start:10,offset:1,length:3}),[10.5]);
  assert.equal(nearestOnset(1.1,[1,2],.15),1);
  assert.equal(nearestOnset(1.5,[1,2],.15),null);
  const items=[{start:.95},{start:1.6}];
  assert.equal(snapItems(items,[1,2],.15),1);
  assert.deepEqual(items.map(i=>i.start),[1,1.6]);
});

test('stereo buffers mix to mono',()=>{
  const left=new Float32Array([1,0]),right=new Float32Array([0,1]);
  assert.deepEqual([...mixToMono({numberOfChannels:2,length:2,getChannelData:c=>c?right:left})],[.5,.5]);
});

test('every synthesized SFX is finite and audible',()=>{
  const context={sampleRate:8000,createBuffer:(c,n,r)=>{const d=new Float32Array(n);return {getChannelData:()=>d,duration:n/r,d};}};
  for(const [kind] of soundStyles){
    const buffer=soundBuffer(context,kind);
    let peak=0;for(const v of buffer.d){assert.ok(Number.isFinite(v),kind);peak=Math.max(peak,Math.abs(v));}
    assert.ok(peak>.1&&peak<=1,kind+' '+peak);
  }
});

import {waveformPeaks} from '../public/audio-analysis.js';
test('waveformPeaks returns per-bucket peaks inside a window',()=>{
  const s=new Float32Array(1000);s[150]=.5;s[650]=-.9;
  const p=waveformPeaks(s,1000,4);
  assert.deepEqual([...p].map(v=>Math.round(v*10)/10),[.5,0,.9,0]);
  const q=waveformPeaks(s,1000,2,.5,1);
  assert.equal(Math.round(q[0]*10)/10,.9);
});
