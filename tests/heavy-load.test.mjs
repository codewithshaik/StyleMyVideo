import assert from 'node:assert/strict';
import test from 'node:test';
import {paintEffect} from '../public/effects.js';
import {paintFrameTransition} from '../public/autocut.js';
import {motionStyles,paintEditorial} from '../public/motion.js';
import {interpolateTransform,setTransformKeyframe} from '../public/compositing.js';

function fakeCanvas(width,height){
  const canvas={width,height,naturalWidth:width,naturalHeight:height};
  const gradient={addColorStop(){}};
  const context=new Proxy({canvas,createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},
    {get(target,key){return key in target?target[key]:()=>{};},set(target,key,value){target[key]=value;return true;}});
  canvas.getContext=()=>context;return {canvas,context};
}

test('heavy layered preview survives 300 frames of effects, titles, transitions and keyframes',()=>{
  const {context}=fakeCanvas(1280,720),source=fakeCanvas(1920,1080).canvas;
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>fakeCanvas(640,360).canvas};
  const effects=['orbit','headlines','phone','chart'],frames=300,started=performance.now();
  const clip={transformKeyframes:[]};
  try{
    for(let frame=0;frame<frames;frame++){
      const time=frame/30,style=motionStyles[frame%motionStyles.length][0];
      setTransformKeyframe(clip,time,{scale:1+Math.sin(time)*.15,x:Math.cos(time)*40,rotation:Math.sin(time*.5)*6,opacity:.85});
      const transform=interpolateTransform(clip,time);
      assert.ok(Number.isFinite(transform.scale)&&Number.isFinite(transform.x));
      context.clearRect(0,0,1280,720);
      for(const id of effects)paintEffect(context,source,{id,copy:'TRACK | CUT | MOVE',elapsed:time,length:10,incoming:false,outgoing:false,baseZoom:1.04});
      paintEditorial(context,{start:0,length:10,motion:style,text:'MAKE|IT|MOVE',color:'#fff'},time,{front:false,hasSubject:true,hasMedia:true,photos:[source]});
      paintEditorial(context,{start:0,length:10,motion:style,text:'MAKE|IT|MOVE',color:'#fff'},time,{front:true,hasSubject:true,hasMedia:true,photos:[source]});
      paintFrameTransition(context,{transition:frame%2?'flash':'push',start:time-.16,length:.4},time);
    }
    assert.equal(clip.transformKeyframes.length,frames);
    assert.ok(performance.now()-started<30_000,'stress workload should complete in under 30 seconds');
  }finally{globalThis.document=oldDocument;}
});
