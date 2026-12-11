import {easingFunction} from './keyframes.js';

const defaults=Object.freeze({scale:1,x:0,y:0,rotation:0,opacity:1});
const bounded=(value,min,max,fallback)=>Number.isFinite(Number(value))?Math.min(max,Math.max(min,Number(value))):fallback;

export function interpolateTransform(clip,localTime){
  const base={...defaults,...clip?.transform};
  const keys=(clip?.transformKeyframes||[]).filter(key=>Number.isFinite(key.time)).sort((a,b)=>a.time-b.time);
  if(!keys.length)return base;
  if(localTime<=keys[0].time)return {...base,...keys[0].value};
  if(localTime>=keys.at(-1).time)return {...base,...keys.at(-1).value};
  const rightIndex=keys.findIndex(key=>key.time>=localTime),left=keys[rightIndex-1],right=keys[rightIndex];
  const mix=easingFunction(right.ease)((localTime-left.time)/Math.max(.0001,right.time-left.time));
  const values={};
  for(const name of Object.keys(defaults)){
    const a=Number(left.value?.[name]??base[name]),b=Number(right.value?.[name]??base[name]);
    values[name]=a+(b-a)*mix;
  }
  return {...base,...values};
}

export function setTransformKeyframe(clip,localTime,value,ease){
  if(!clip)return false;
  const time=Math.max(0,Number(localTime)||0);
  const current=interpolateTransform(clip,time);
  clip.transformKeyframes=(clip.transformKeyframes||[]).filter(key=>Math.abs(key.time-time)>.025);
  clip.transformKeyframes.push(ease?{time,value:{...current,...value},ease}:{time,value:{...current,...value}});
  clip.transformKeyframes.sort((a,b)=>a.time-b.time);
  return true;
}

export function normalizeTransform(value={}){
  return {
    scale:bounded(value.scale,.25,3,1),
    x:bounded(value.x,-10000,10000,0),
    y:bounded(value.y,-10000,10000,0),
    rotation:bounded(value.rotation,-3600,3600,0),
    opacity:bounded(value.opacity,0,1,1),
  };
}
