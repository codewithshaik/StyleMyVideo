import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {effects,paintEffect,effectWindow,frameHistory} from '../public/effects.js';
import {filmGrades,bakeCube} from '../public/color.js';

let createCanvas;
try { ({createCanvas}=createRequire(import.meta.url)('@napi-rs/canvas')); }
catch(error){ if(error.code!=='MODULE_NOT_FOUND')throw error; }
const pixelTest=(name,fn)=>test(name,{skip:!createCanvas && 'requires @napi-rs/canvas'},fn);
const ids='orbit through vertigo rack reveal blackout spotlight depth green break phone wall headlines clone shatter paper doodle sticky scene ui'.split(' ');
function frame(color){
  const c=createCanvas(180,320),ctx=c.getContext('2d');
  if(color){ctx.fillStyle=color;ctx.fillRect(0,0,180,320);}
  ctx.fillStyle='#ff8833';ctx.fillRect(70,65,40,220);
  return c;
}
function render(id,elapsed,x=90){
  const ctx=createCanvas(180,320).getContext('2d'),source=frame('#275591'),secondary=frame('#117733');
  assert.ok(paintEffect(ctx,source,{id,elapsed,length:3,outgoing:true,baseZoom:1,
    secondary,subject:frame(),head:{x,y:90,height:42},nextFrame:secondary}));
  return Buffer.from(ctx.getImageData(0,0,180,320).data);
}
for(const id of ids)pixelTest(id+' renders pixels',()=>{
  assert.ok(effects.some(e=>e.id===id));
  const raw=Buffer.from(frame('#275591').getContext('2d').getImageData(0,0,180,320).data);
  const frames=[.2,1.2,2.15,2.9].map(t=>render(id,t));
  assert.ok(frames.every(f=>f.some((v,i)=>i%4===3&&v===255)));
  assert.ok(frames.some(f=>!f.equals(raw)));
  if(!['blackout','spotlight','green','paper','sticky','scene'].includes(id))
    assert.ok(frames.some(f=>!f.equals(frames[0])));
});
pixelTest('tracking and matte preserve foreground',()=>{
  assert.ok(!render('sticky',1,45).equals(render('sticky',1,135)));
  const f=render('green',1),i=(90*180+90)*4;
  assert.equal(f.subarray(i,i+3).toString('hex'),'ff8833');
  assert.equal(f.subarray(0,3).toString('hex'),'117733');
});
pixelTest('clone history delays and resets on seek',()=>{
  const history=frameHistory(createCanvas);
  const sample=t=>history(frame(),1,t,[.4])[0];
  const first=sample(0);sample(.2);assert.equal(sample(.4),first);
  assert.notEqual(sample(.1),first);
});
test('caption word gates blackout inside clip',()=>{
  const clip={start:3,length:4,effect:'blackout',effectWord:'secret'};
  const cues=[{caption:true,start:4,words:[{text:'Secret!',start:.5}]}];
  assert.equal(effectWindow(clip,4,cues),null);
  assert.equal(effectWindow(clip,4.5,cues).length,.65);
  assert.equal(effectWindow(clip,5.2,cues),null);
  assert.equal(effectWindow(clip,4.5,[]),null);
});
const cubes=new Set();
for(const [name,grade] of filmGrades)test(name+' has a distinct finite color transform',()=>{
  const cube=bakeCube(grade,null,5);
  const values=cube.trim().split('\n').slice(4).join(' ').split(' ').map(Number);
  assert.equal(values.length,375);
  assert.ok(values.every(Number.isFinite));
  assert.ok(!cubes.has(cube));cubes.add(cube);
});
pixelTest('Frame Break places the cutout above the top edge',()=>{
  const f=render('break',1),i=(85*180+90)*4;
  assert.equal(f.subarray(i,i+3).toString('hex'),'ff8833');
});
