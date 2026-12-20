// Shared validation and clip mapping for the MCP recipe and local editor.
import {effects,matteEffects,faceEffects} from './effects.js';
import {filmGrades} from './color.js';
export const clipEffectCatalog=effects.map(({id,name,description,defaultText})=>({
  id,name,description,defaultText,requiresMatte:matteEffects.has(id),requiresFaceTracking:faceEffects.has(id),
  supportsSecondaryMedia:['orbit','green','paper','phone'].includes(id),supportsWordTrigger:id==='blackout',
  animatedPreview:true
}));
export const colorGradeCatalog=filmGrades.map(([id])=>({id,name:id,animatedPreview:true}));
const effectMap=new Map(clipEffectCatalog.map(item=>[item.id,item]));
const gradeMap=new Map(filmGrades);
export function normalizePresetSelection(value={}){
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid preset selection.');
  const selection={};
  if(value.clipEffect!=null&&value.clipEffect!=='none'){
    if(!effectMap.has(value.clipEffect))throw new Error('Unknown clip effect.');
    selection.clipEffect=value.clipEffect;
    if(value.effectText!=null){
      if(typeof value.effectText!=='string'||value.effectText.length>140)throw new Error('Invalid effect text.');
      selection.effectText=value.effectText;
    }
    for(const key of ['effectStart','effectDuration'])if(value[key]!=null){
      if(typeof value[key]!=='number'||!Number.isFinite(value[key])||value[key]<0||value[key]>3600)throw new Error('Invalid effect timing.');
      selection[key]=value[key];
    }
    if(value.effectWord!=null&&value.effectWord!==''){
      if(value.clipEffect!=='blackout'||typeof value.effectWord!=='string'||value.effectWord.length>64)throw new Error('Word triggers require Blackout and a valid word.');
      selection.effectWord=value.effectWord.trim();
    }
  }
  if(value.colorGrade!=null&&value.colorGrade!=='none'){
    if(!gradeMap.has(value.colorGrade))throw new Error('Unknown film grade.');
    selection.colorGrade=value.colorGrade;
  }
  return selection;
}
export function presetHandoffUrl(editorUrl,selection){
  const clean=normalizePresetSelection(selection);
  if(!clean.clipEffect&&!clean.colorGrade)return editorUrl;
  const url=new URL(editorUrl);url.hash='smv-presets='+encodeURIComponent(JSON.stringify(clean));return url.href;
}
export function readPresetHandoff(hash){
  if(!hash.startsWith('#smv-presets='))return null;
  if(hash.length>4000)throw new Error('Preset link is too long.');
  return normalizePresetSelection(JSON.parse(decodeURIComponent(hash.slice('#smv-presets='.length))));
}
export function applyPresetSelection(clip,selection){
  const clean=normalizePresetSelection(selection);
  if(clean.clipEffect){
    const start=clean.effectStart??0;
    if(start>=clip.length)throw new Error('Effect start is outside this clip.');
    for(const key of ['effectText','effectBackground','effectStart','effectDuration','effectWord'])delete clip[key];
    clip.effect=clean.clipEffect;
    for(const key of ['effectText','effectStart','effectDuration','effectWord'])if(clean[key]!=null)clip[key]=clean[key];
  }
  if(clean.colorGrade)clip.grade={...gradeMap.get(clean.colorGrade)};
  return clip;
}
