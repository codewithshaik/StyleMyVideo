import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/mcp.js';

let sequence=0;
async function rpc(method,params={}){
  const id=++sequence;
  const response=await handler.fetch(new Request('http://127.0.0.1/api/mcp',{
    method:'POST',headers:{'content-type':'application/json','accept':'application/json, text/event-stream','mcp-protocol-version':'2025-06-18'},
    body:JSON.stringify({jsonrpc:'2.0',id,method,params}),
  }));
  const text=await response.text();
  const dataLine=text.split(/\r?\n/).find(line=>line.startsWith('data: '));
  const message=dataLine?JSON.parse(dataLine.slice(6)):text?JSON.parse(text):undefined;
  return{response,message};
}
function toolData(result){
  if(result.structuredContent)return result.structuredContent;
  return JSON.parse(result.content.find(item=>item.type==='text').text);
}

test('remote MCP initializes and lists the read-only tool set',async()=>{
  const {response,message}=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1.0'}});
  assert.equal(response.status,200);
  assert.equal(message.result.serverInfo.name,'Style My Video');
  assert.equal(message.result.protocolVersion,'2025-06-18');
  const tools=await rpc('tools/list');
  assert.equal(tools.response.status,200);
  const list=tools.message.result.tools;
  assert.deepEqual(list.map(tool=>tool.name).sort(),['apply_project_style','build_edit_recipe','build_reel_from_script','create_project','describe_tools','edit_audio','edit_clip_look','edit_layers','edit_person_tracking','edit_project_settings','edit_text_and_captions','edit_timeline','get_editor_guide','inspect_project','list_style_catalog']);
  assert.ok(list.every(tool=>tool.annotations?.readOnlyHint===true));
  const described=await rpc('tools/call',{name:'describe_tools',arguments:{}});
  assert.equal(toolData(described.message.result).tools.length,list.length-1,'the studio gets a schema for every other tool');
  const appTool=list.find(tool=>tool.name==='build_edit_recipe');
  assert.equal(appTool._meta.ui.resourceUri,'ui://style-my-video/edit-builder.html');
});

test('style catalog exposes the editor’s motion, captions, audio, transitions and layers',async()=>{
  const {message}=await rpc('tools/call',{name:'list_style_catalog',arguments:{category:'all'}});
  const catalog=toolData(message.result);
  assert.ok(catalog.motionGraphics.length>=16);
  assert.ok(catalog.captions.animations.length>=10);
  assert.ok(catalog.captions.designs.length>=6);
  assert.ok(catalog.soundEffects.length>=10);
  assert.ok(catalog.transitions.length>=6);
  assert.ok(catalog.layers.types.length>=8);
});

test('style catalog groups sound effects by category and lists the clip-effects gallery',async()=>{
  const {message}=await rpc('tools/call',{name:'list_style_catalog',arguments:{category:'all'}});
  const catalog=toolData(message.result);
  const soundIds=catalog.soundEffects.map(item=>item.id);
  const categorized=Object.values(catalog.soundCategories).flat();
  assert.deepEqual([...categorized].sort(),[...soundIds].sort(),'every sound effect is grouped exactly once');
  assert.ok(Object.keys(catalog.soundCategories).includes('game'));
  assert.ok(catalog.clipEffects.length>=20);
  assert.ok(catalog.clipEffects.some(item=>item.id==='fire'));
  const scoped=await rpc('tools/call',{name:'list_style_catalog',arguments:{category:'clipEffects'}});
  assert.deepEqual(Object.keys(toolData(scoped.message.result)),['clipEffects']);
});

test('edit recipe honors the requested platform, subtitle, tracking and audio choices',async()=>{
  const {message}=await rpc('tools/call',{name:'build_edit_recipe',arguments:{
    platform:'tiktok',style:'stack',subtitleDesign:'creator',subtitleAnimation:'karaoke',
    followHead:true,separatePerson:true,addSoundCues:false,visualDirection:'red and cream interview reel',
  }});
  const recipe=toolData(message.result);
  assert.equal(recipe.format,'style-my-video-edit-recipe');
  assert.equal(recipe.aspectRatio,'9:16');
  assert.equal(recipe.subject.followHead,true);
  assert.equal(recipe.subject.separateForegroundLayer,true);
  assert.equal(recipe.sound.addCues,false);
  assert.equal(recipe.visualDirection,'red and cream interview reel');
  assert.ok(recipe.constraints.some(value=>value.includes('does not read local media')));
});

test('build_reel_from_script paces a script into word-synced, styled beats',async()=>{
  const script='Most batteries fade slowly. This one does not. '
    +'Inside is a new chemistry that charges in under five minutes and still holds its charge after a thousand cycles. '
    +'That changes what a battery can be.';
  const {message}=await rpc('tools/call',{name:'build_reel_from_script',arguments:{script,platform:'tiktok',wordsPerSecond:3}});
  const plan=toolData(message.result);
  assert.equal(plan.format,'style-my-video-reel-plan');
  assert.equal(plan.platform,'tiktok');
  assert.ok(plan.beatCount>=3);
  assert.equal(plan.titles.length,plan.beatCount);
  assert.equal(plan.titles.at(-1).motion,'outro');
  assert.ok(plan.titles.every((title,i)=>i===0||title.start>=plan.titles[i-1].start+plan.titles[i-1].length-1e-6));
  assert.ok(plan.sounds.length>0&&plan.sounds.every(cue=>cue.start>=0&&cue.start<plan.totalDuration));
  assert.equal(plan.narration.script,script);
  assert.ok(plan.narration.wordCount>=20);
  assert.ok(plan.voiceover.steps.some(step=>step.includes('does not call a text-to-speech provider')));
});

test('build_reel_from_script rejects an empty script and never generates sound cues when turned off',async()=>{
  const empty=await rpc('tools/call',{name:'build_reel_from_script',arguments:{script:'   '}});
  assert.equal(empty.message.result.isError,true);
  const {message}=await rpc('tools/call',{name:'build_reel_from_script',arguments:{script:'One short beat here.',addSoundCues:false}});
  assert.deepEqual(toolData(message.result).sounds,[]);
});

test('interactive MCP resource is registered with sandbox CSP and a bundled UI entry point',async()=>{
  const {response,message}=await rpc('resources/read',{uri:'ui://style-my-video/edit-builder.html'});
  assert.equal(response.status,200);
  const resource=message.result.contents[0];
  assert.equal(resource.mimeType,'text/html;profile=mcp-app');
  assert.match(resource.text,/Style My Video edit builder/);
  assert.match(resource.text,/mcp-widget\.js/);
  assert.ok(resource._meta.ui.csp.resourceDomains.includes('https://stylemyvideo.vercel.app'));
  assert.match(resource.text,/https:\/\/stylemyvideo\.vercel\.app\/mcp-widget\.js/);
  assert.match(resource._meta.ui.domain,/\.claudemcpcontent\.com$/);
});

test('invalid recipe choices fail validation without creating a recipe',async()=>{
  const {message}=await rpc('tools/call',{name:'build_edit_recipe',arguments:{platform:'reels',style:'unlisted-style'}});
  assert.equal(message.result.isError,true);
});
