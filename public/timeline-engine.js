import {TimelineEngine} from '/vendor/elah-engine.js';

const fps=30;
const frames=seconds=>Math.max(0,Math.round(Number(seconds||0)*fps));
const seconds=frame=>frame/fps;
const stages={'16:9':{width:1280,height:720},'9:16':{width:720,height:1280},'1:1':{width:1080,height:1080}};

function makeEngine(project,assets,ratio) {
  const engine=new TimelineEngine({fps,stage:stages[ratio]||stages['16:9'],initialTracks:[{kind:'video',name:'Video'}]});
  const seed=engine.getProject();
  const track=seed.tracks[0];
  const byId=new Map(project.clips.map(clip=>[clip.id,clip]));
  const clips=project.clips.map(clip=>{
    const asset=assets.get(clip.asset);
    const type=asset?.kind==='image'?'image':'video';
    const startFrame=frames(clip.start),durationFrames=Math.max(1,frames(clip.length));
    const sourceStartFrame=frames(clip.offset);
    const sourceDurationFrames=Math.max(frames(asset?.duration),sourceStartFrame+durationFrames);
    return {id:clip.id,trackId:track.id,type,name:asset?.name||'Missing media',startFrame,durationFrames,
      sourceStartFrame,sourceDurationFrames,src:asset?.url||'',assetId:clip.asset};
  });
  engine.loadProject({...seed,clips:{...seed.clips,[track.id]:clips}},{history:'reset'});
  return {engine,trackId:track.id,byId};
}

function readClips(engine,trackId,byId,derived=new Map()) {
  return engine.getClipsOnTrack(trackId).map(clip=>{
    const original=byId.get(clip.id)||derived.get(clip.id)||{};
    return {...original,id:clip.id,start:seconds(clip.startFrame),length:seconds(clip.durationFrames),offset:seconds(clip.sourceStartFrame)};
  });
}

export function splitTimelineClip(project,assets,ratio,clipId,at) {
  const state=makeEngine(project,assets,ratio),clip=state.byId.get(clipId);
  if(!clip)return null;
  const parts=state.engine.splitClip(clipId,state.trackId,frames(at));
  if(!parts)return null;
  const derived=new Map([[parts[1],{...clip,id:parts[1]}]]);
  return {clips:readClips(state.engine,state.trackId,state.byId,derived),rightId:parts[1]};
}

export function insertTimelineClip(project,assets,ratio,asset,at) {
  const state=makeEngine(project,assets,ratio),atFrame=frames(at),durationFrames=Math.max(1,frames(asset.duration));
  const existing=state.engine.getClipsOnTrack(state.trackId).find(clip=>atFrame>clip.startFrame&&atFrame<clip.startFrame+clip.durationFrames);
  const derived=new Map();
  if(existing){
    const parts=state.engine.splitClip(existing.id,state.trackId,atFrame);
    if(!parts)return null;
    derived.set(parts[1],{...state.byId.get(existing.id),id:parts[1]});
  }
  const following=state.engine.getClipsOnTrack(state.trackId).filter(clip=>clip.startFrame>=atFrame);
  const shifted=state.engine.shiftClips(following.map(clip=>({clipId:clip.id,trackId:state.trackId,delta:durationFrames})),'Insert media');
  if(!shifted)return null;
  const created=state.engine.addClip({trackId:state.trackId,type:asset.kind==='image'?'image':'video',name:asset.name||'Clip',
    startFrame:atFrame,durationFrames,sourceStartFrame:0,sourceDurationFrames:durationFrames,src:asset.url||'',assetId:asset.id});
  derived.set(created.id,{id:created.id,asset:asset.id,offset:0});
  return {clips:readClips(state.engine,state.trackId,state.byId,derived),id:created.id,start:seconds(created.startFrame)};
}

export function trimTimelineClip(project,assets,ratio,clipId,edge,delta) {
  const state=makeEngine(project,assets,ratio),clip=state.engine.getClipsOnTrack(state.trackId).find(item=>item.id===clipId);
  if(!clip)return null;
  let change=Math.round(delta*fps);
  if(edge==='right'){
    const maxDuration=Math.max(1,clip.sourceDurationFrames-clip.sourceStartFrame);
    change=Math.max(1-clip.durationFrames,Math.min(maxDuration-clip.durationFrames,change));
  } else {
    const earliest=Math.max(0,clip.startFrame-clip.sourceStartFrame);
    const nextStart=Math.max(earliest,Math.min(clip.startFrame+clip.durationFrames-1,clip.startFrame+change));
    change=nextStart-clip.startFrame;
  }
  if(change===0)return readClips(state.engine,state.trackId,state.byId);
  const oldEnd=clip.startFrame+clip.durationFrames;
  const following=state.engine.getClipsOnTrack(state.trackId).filter(item=>item.id!==clipId&&item.startFrame>=oldEnd-1);
  let accepted=true;
  state.engine.batch(()=>{
    if(edge==='right'&&change>0)accepted=state.engine.shiftClips(following.map(item=>({clipId:item.id,trackId:state.trackId,delta:change})),'Ripple trim');
    if(!accepted)return;
    const start=edge==='left'?clip.startFrame+change:clip.startFrame;
    const length=edge==='left'?clip.durationFrames-change:clip.durationFrames+change;
    state.engine.trimClip(clipId,state.trackId,start,length);
    if(edge==='right'&&change<0)accepted=state.engine.shiftClips(following.map(item=>({clipId:item.id,trackId:state.trackId,delta:change})),'Ripple trim');
  },'Trim clip');
  if(!accepted)return null;
  return readClips(state.engine,state.trackId,state.byId);
}

export function moveTimelineClip(project,assets,ratio,clipId,newStart) {
  const state=makeEngine(project,assets,ratio);
  const moving=state.byId.get(clipId);
  if(!moving)return null;
  const others=project.clips.filter(clip=>clip.id!==clipId).sort((a,b)=>a.start-b.start);
  const target=Math.max(0,newStart);
  const insertion=others.findIndex(clip=>target<clip.start+clip.length/2);
  const ordered=[...others];
  ordered.splice(insertion<0?ordered.length:insertion,0,moving);
  let cursor=0;
  const moves=ordered.map(clip=>{
    const move={clipId:clip.id,toTrackId:state.trackId,startFrame:cursor};
    cursor+=frames(clip.length);
    return move;
  });
  const result=state.engine.placeClips(moves,{mode:'reject',description:'Move clips'});
  return result.ok?readClips(state.engine,state.trackId,state.byId):null;
}

export function duplicateTimelineClip(project,assets,ratio,clipId) {
  const state=makeEngine(project,assets,ratio),original=state.engine.getClipsOnTrack(state.trackId).find(clip=>clip.id===clipId);
  const template=state.byId.get(clipId);
  if(!original||!template)return null;
  const start=original.startFrame+original.durationFrames;
  const following=state.engine.getClipsOnTrack(state.trackId).filter(clip=>clip.id!==clipId&&clip.startFrame>=start);
  if(!state.engine.shiftClips(following.map(clip=>({clipId:clip.id,trackId:state.trackId,delta:original.durationFrames}))))return null;
  const id=state.engine.cloneClip(clipId,state.trackId,start);
  if(!id)return null;
  return {clips:readClips(state.engine,state.trackId,state.byId,new Map([[id,{...template,id}]])),id,start:seconds(start)};
}

export function removeTimelineClip(project,assets,ratio,clipId) {
  const state=makeEngine(project,assets,ratio),clip=state.engine.getClipsOnTrack(state.trackId).find(item=>item.id===clipId);
  if(!clip)return null;
  const end=clip.startFrame+clip.durationFrames;
  const following=state.engine.getClipsOnTrack(state.trackId).filter(item=>item.id!==clipId&&item.startFrame>=end-1);
  state.engine.batch(()=>{
    state.engine.removeClip(clipId,state.trackId);
    state.engine.shiftClips(following.map(item=>({clipId:item.id,trackId:state.trackId,delta:-clip.durationFrames})),'Ripple delete');
  },'Remove clip');
  return readClips(state.engine,state.trackId,state.byId);
}
