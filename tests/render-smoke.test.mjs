import assert from 'node:assert/strict';
import test from 'node:test';
import {effects,paintEffect} from '../public/effects.js';
import {editLooks,frameLooks,frameTransitions,paintFrame,paintFrameTransition,planAutoCut} from '../public/autocut.js';
import {editorialSequence,motionStyles,paintEditorial,soundBuffer,soundCue,soundStyles} from '../public/motion.js';

function fakeCanvas(width=360,height=640){
  const canvas={width,height,naturalWidth:width,naturalHeight:height,videoWidth:width,videoHeight:height};
  const gradient={addColorStop(){}};
  const context=new Proxy({canvas,createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
    getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h})},
  {get(target,key){if(key in target)return target[key];return ()=>{};},set(target,key,value){target[key]=value;return true;}});
  canvas.getContext=()=>context;
  return {canvas,context};
}

test('every video effect preset renders without throwing',()=>{
  const {context}=fakeCanvas(),source=fakeCanvas(720,1280).canvas;
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>fakeCanvas().canvas};
  try{
    for(const effect of effects){
      assert.doesNotThrow(()=>paintEffect(context,source,{id:effect.id,copy:effect.defaultText||'A title',secondary:source,
        elapsed:.4,length:2,incoming:true,outgoing:false,baseZoom:1}),effect.id);
    }
  }finally{globalThis.document=oldDocument;}
});

test('every editorial motion renders both background and foreground passes',()=>{
  const {context}=fakeCanvas(),source=fakeCanvas(720,1280).canvas;
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>fakeCanvas().canvas};
  try{
    for(const [style] of motionStyles){
      const cue={start:0,length:2,motion:style,text:'MAKE|IT|MOVE',color:'#fff'};
      assert.doesNotThrow(()=>paintEditorial(context,cue,.7,{front:false,hasSubject:true,hasMedia:true,photos:[source]}),style+' background');
      assert.doesNotThrow(()=>paintEditorial(context,cue,.7,{front:true,hasSubject:true,hasMedia:true,photos:[source]}),style+' foreground');
    }
  }finally{globalThis.document=oldDocument;}
});

test('automatic edit presets create valid frame, caption, and sound timing',()=>{
  const project={clips:[{id:'clip',start:0,length:14}],
    titles:[{id:'manual',text:'Manual title',start:0,length:2},{id:'c1',caption:true,text:'How this works',start:0,length:1},{id:'c2',caption:true,text:'Only one step',start:4,length:1},{id:'c3',caption:true,text:'Always check',start:8,length:1}],
    sounds:[{id:'manual-sound',sound:'tick',start:1,length:.075,gain:.2}]};
  for(const [look] of editLooks){
    const result=planAutoCut(project,look);
    assert.ok(result.clips.every(clip=>clip.start>=0&&clip.length>0),look);
    assert.ok(result.titles.some(cue=>cue.id==='manual'),look+' preserves manual title');
    assert.ok(result.titles.some(cue=>cue.caption&&cue.captionStyle),look+' styles captions');
    assert.ok(result.titles.some(cue=>cue.caption&&cue.captionDesign),look+' assigns a caption design');
    assert.ok(result.sounds.some(cue=>cue.id==='manual-sound'),look+' preserves manual sound');
    assert.ok(result.sounds.filter(cue=>cue.autoSound).every(cue=>cue.start>=0&&cue.start<14),look+' sound timing');
  }
  const silent=planAutoCut(project,'cinema',{sounds:false});
  assert.equal(silent.sounds.filter(cue=>cue.autoSound).length,0);
  assert.equal(silent.sounds.length,1);
});

test('all frame designs and transitions paint without throwing',()=>{
  const {context}=fakeCanvas(),background=fakeCanvas(720,1280).canvas;
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>fakeCanvas().canvas};
  try{
    for(const [style] of frameLooks)assert.doesNotThrow(()=>paintFrame(context,style,.5,0,background),style);
    for(const [transition] of frameTransitions)assert.doesNotThrow(()=>paintFrameTransition(context,{transition,start:0,length:.4},.2),transition);
  }finally{globalThis.document=oldDocument;}
});

test('reference edit sequence covers all 17 motion beats and four generated sound types',()=>{
  const sequence=editorialSequence(true);
  assert.equal(sequence.titles.length,17);
  assert.equal(sequence.titles.at(-1).start+sequence.titles.at(-1).length,34.34);
  assert.deepEqual(new Set(sequence.sounds.map(cue=>cue.sound)),new Set(['boom','hit','whoosh','tick']));
  assert.ok([...new Set(sequence.sounds.map(cue=>cue.sound))].every(kind=>soundStyles.some(([id])=>id===kind)));
  assert.ok(sequence.sounds.every(cue=>cue.length>0&&cue.start>=0&&cue.gain>0&&cue.gain<=1));
  assert.equal(soundCue('tick',1).length,.075);
});

test('generated sound buffers contain finite non-silent samples and are cached',()=>{
  const context={sampleRate:8000,createBuffer(channels,length,rate){
    const values=new Float32Array(length);
    return {channels,length,rate,getChannelData:()=>values,values};
  }};
  for(const [kind] of soundStyles){
    const first=soundBuffer(context,kind),second=soundBuffer(context,kind);
    assert.equal(first,second,kind+' cached buffer');
    assert.ok(first.values.some(value=>value!==0),kind+' is non-silent');
    assert.ok(first.values.every(Number.isFinite),kind+' contains finite samples');
  }
});
