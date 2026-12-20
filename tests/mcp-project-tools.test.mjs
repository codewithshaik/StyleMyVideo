import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/mcp.js';
import {parseProject} from '../public/project-io.js';

let sequence=0;
async function call(name,args){
  const response=await handler.fetch(new Request('http://127.0.0.1/api/mcp',{
    method:'POST',headers:{'content-type':'application/json','accept':'application/json, text/event-stream','mcp-protocol-version':'2025-06-18'},
    body:JSON.stringify({jsonrpc:'2.0',id:++sequence,method:'tools/call',params:{name,arguments:args}}),
  }));
  const text=await response.text();
  const line=text.split(/\r?\n/).find(item=>item.startsWith('data: '));
  return JSON.parse(line.slice(6)).result;
}
async function ok(name,args){
  const result=await call(name,args);
  assert.ok(!result.isError,`${name} failed: ${result.content?.[0]?.text}`);
  assert.equal(result.structuredContent.format,'style-my-video-tool-result');
  assert.doesNotThrow(()=>parseProject(result.structuredContent.project),'result opens in the editor');
  return result.structuredContent;
}

test('every editor panel can be driven through the project tools, and the result opens in the editor',async()=>{
  let r=await ok('create_project',{name:'Launch reel',ratio:'9:16',safeZone:'reels'});
  assert.equal(r.summary.settings.safeZone,'reels');
  let project=r.project;
  r=await ok('edit_timeline',{project,action:'add_media',assetId:'a1',assetName:'talk.mp4',kind:'video',duration:8});project=r.project;
  r=await ok('edit_timeline',{project,action:'add_media',assetId:'a2',assetName:'broll.mp4',kind:'video',duration:4});project=r.project;
  r=await ok('edit_timeline',{project,action:'add_media',assetId:'m1',assetName:'music.mp3',kind:'audio',duration:12});project=r.project;
  assert.deepEqual(r.summary.clips.map(c=>[c.start,c.length]),[[0,8],[8,4]]);
  const [first,second]=r.summary.clips.map(c=>c.id);
  r=await ok('edit_timeline',{project,action:'split',clipId:first,at:3});project=r.project;
  assert.deepEqual(r.summary.clips.map(c=>[c.start,c.length,c.offset]),[[0,3,0],[3,5,3],[8,4,0]]);
  r=await ok('edit_timeline',{project,action:'set_speed',clipId:second,speed:2});project=r.project;
  assert.equal(r.summary.clips.at(-1).length,2);
  r=await ok('edit_timeline',{project,action:'move',clipId:second,index:0});project=r.project;
  assert.equal(r.summary.clips[0].id,second);assert.equal(r.summary.clips[1].start,2);
  r=await ok('edit_timeline',{project,action:'duplicate',clipId:second});project=r.project;
  r=await ok('edit_timeline',{project,action:'remove',clipId:r.summary.clips[1].id});project=r.project;
  assert.equal(r.summary.duration,12,'ripple delete closes the gap; music still runs 12s');
  r=await ok('edit_clip_look',{project,effect:'fire',looks:[{id:'film'}],transition:{type:'flash'},gradePreset:'warm',mask:{shape:'round'},transformKeyframe:{time:1,scale:1.4}});project=r.project;
  assert.ok(r.summary.clips.every(c=>c.effect==='fire'&&c.graded));
  assert.equal(r.summary.clips[0].transition,undefined,'first clip has no transition in');
  r=await ok('edit_person_tracking',{project,isolatePerson:true,background:'blur',headTracking:'both',subtitleAnimation:'halo'});project=r.project;
  assert.ok(r.summary.clips.every(c=>c.personIsolated&&c.headMode==='both'));
  r=await ok('edit_text_and_captions',{project,action:'captions_from_text',text:'This is how we built the fastest editor on the web',start:.5,length:4});project=r.project;
  assert.equal(r.summary.titles.filter(t=>t.kind==='caption').length,3);
  r=await ok('edit_text_and_captions',{project,action:'import_srt',srt:'1\n00:00:01,000 --> 00:00:02,500\nHello there\n\n2\n00:00:03,000 --> 00:00:04,000\nSecond line'});project=r.project;
  assert.equal(r.summary.titles.filter(t=>t.kind==='caption').length,2);
  r=await ok('edit_text_and_captions',{project,action:'set_subtitle_style',preset:'karaoke-pill'});project=r.project;
  r=await ok('edit_text_and_captions',{project,action:'add_motion_text',text:'BIG|NEWS',motion:'slam',start:0});project=r.project;
  r=await ok('edit_layers',{project,action:'add_quick_look',quickLook:'film-grain'});project=r.project;
  r=await ok('edit_layers',{project,action:'add',type:'text',textPreset:'neon',start:2,props:{text:'Follow for more',z:'behind'}});project=r.project;
  const layerId=r.summary.layers.at(-1).id;
  r=await ok('edit_layers',{project,action:'keyframe',layerId,time:.5,props:{scale:1.3,opacity:.8}});project=r.project;
  r=await ok('edit_audio',{project,action:'add_sfx',sound:'whoosh',start:2.9});project=r.project;
  r=await ok('edit_audio',{project,action:'set_onsets',onsets:[1,2,3.02]});project=r.project;
  r=await ok('edit_audio',{project,action:'snap_to_onsets'});project=r.project;
  assert.ok(r.summary.sounds.some(s=>s.sound==='whoosh'&&s.start===3.02));
  r=await ok('edit_audio',{project,action:'outro_sting'});project=r.project;
  r=await ok('apply_project_style',{project,action:'auto_edit',look:'neon'});project=r.project;
  r=await ok('apply_project_style',{project,action:'template',templateId:'red-studio'});project=r.project;
  r=await ok('apply_project_style',{project,action:'brand',brand:{handle:'stylemyvideo',accent:'#ff3355'}});project=r.project;
  r=await ok('apply_project_style',{project,action:'layout',layout:{type:'before-after',cta:'DM me'}});project=r.project;
  r=await ok('edit_project_settings',{project,deliver:{resolution:'1080',fps:60}});project=r.project;
  assert.equal(r.summary.settings.deliver.fps,60);
  r=await ok('inspect_project',{project:JSON.stringify(project)});
  assert.ok(r.summary.media.some(m=>m.name==='talk.mp4'));
});

test('project tools explain bad input instead of throwing',async()=>{
  const result=await call('edit_timeline',{project:{clips:[]},action:'split',clipId:'nope'});
  assert.equal(result.isError,true);
  assert.match(result.content[0].text,/No clip with id/);
  const missing=await call('inspect_project',{project:''});
  assert.equal(missing.isError,true);
});

test('clip look tool applies all film presets, clip effects and word-trigger timing to supplied project data',async()=>{
  const {effects}=await import('../public/effects.js');const {filmGrades}=await import('../public/color.js');
  let r=await ok('create_project',{name:'FX test'});
  r=await ok('edit_timeline',{project:r.project,action:'add_media',assetId:'shot',assetName:'shot.mp4',kind:'video',duration:5});
  const project=r.project,id=r.summary.clips[0].id;
  for(const {id:effect} of effects){
    const result=await ok('edit_clip_look',{project,clipId:id,effect});
    assert.equal(parseProject(result.project).clips[0].effect,effect);
  }
  for(const [name,grade] of filmGrades){
    const result=await ok('edit_clip_look',{project,clipId:id,gradePreset:name});
    assert.deepEqual(parseProject(result.project).clips[0].grade,grade);
  }
  const triggered=await ok('edit_clip_look',{project,clipId:id,effect:'blackout',effectStart:1,effectDuration:.5,effectWord:'secret',gradePreset:'Sin City'});
  const clip=parseProject(triggered.project).clips[0];assert.equal(clip.effectWord,'secret');assert.equal(clip.effectDuration,.5);assert.equal(clip.grade.film,'Sin City');
  const next=await ok('edit_clip_look',{project:triggered.project,clipId:id,effect:'orbit'});
  assert.equal(parseProject(next.project).clips[0].effectWord,undefined);
  assert.equal(parseProject(project).clips[0].effect,undefined);
});
