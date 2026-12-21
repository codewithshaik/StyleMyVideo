import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/mcp.js';
import {granularProjectToolNames} from '../mcp/project-tools.js';
import {findEngine} from '../mcp/motion-engine.js';
import {editorActions} from '../public/editor-actions.js';
import {effects} from '../public/effects.js';
import {filmGrades} from '../public/color.js';
import {readPresetHandoff,applyPresetSelection} from '../public/preset-handoff.js';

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
  assert.deepEqual(list.map(tool=>tool.name).sort(),['analyze_audio_samples','apply_project_style','build_edit_recipe','build_reel_from_script','create_project','create_sample_project','describe_tools','edit_audio','edit_clip_look','edit_layers','edit_person_tracking','edit_project_settings','edit_text_and_captions','edit_timeline','export_grade_lut','get_editor_guide','apply_skill','get_motion_template','inspect_project','list_skills','list_style_catalog','make_video_from_prompt','open_editor_action','qa_project','open_studio','get_studio','change_studio','studio_pictures',...(findEngine()?['render_with_motion_engine']:[]),...granularProjectToolNames,...Object.keys(editorActions).map(id=>'device_'+id)].sort());
  assert.ok(list.filter(tool=>!['render_with_motion_engine','change_studio'].includes(tool.name)).every(tool=>tool.annotations?.readOnlyHint===true)); // the render tool needs the engine; change_studio edits the studio open on this computer
  const appTool=list.find(tool=>tool.name==='build_edit_recipe');
  assert.equal(appTool._meta.ui.resourceUri,'ui://style-my-video/edit-builder-v2.html');
  assert.deepEqual(appTool._meta['openai/ui'].entrypoints,[{type:'thread'}]);
  assert.equal(appTool._meta['openai/outputTemplate'],appTool._meta.ui.resourceUri);
  assert.equal(appTool._meta['openai/widgetAccessible'],true);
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

test('interactive MCP resource is registered with sandbox CSP and a bundled UI entry point',async()=>{
  const {response,message}=await rpc('resources/read',{uri:'ui://style-my-video/edit-builder-v2.html'});
  assert.equal(response.status,200);
  const resource=message.result.contents[0];
  assert.equal(resource.mimeType,'text/html;profile=mcp-app');
  assert.match(resource.text,/Style My Video edit builder/);
  assert.match(resource.text,/mcp-widget\.js/);
  assert.ok(resource._meta.ui.csp.resourceDomains.includes('https://stylemyvideo.vercel.app'));
  assert.match(resource.text,/https:\/\/stylemyvideo\.vercel\.app\/mcp-widget\.js/);
  assert.equal(resource._meta.ui.domain,'https://stylemyvideo.vercel.app');
  assert.deepEqual(resource._meta['openai/ui'].availableDisplayModes,['inline','fullscreen']);
  assert.equal(resource._meta['openai/ui'].preferredDisplayMode,'fullscreen');
  assert.ok(resource._meta['openai/widgetCSP'].resource_domains.includes('https://stylemyvideo.vercel.app'));
  assert.doesNotMatch(resource.text,/Connect to Claude/);
});

test('invalid recipe choices fail validation without creating a recipe',async()=>{
  const {message}=await rpc('tools/call',{name:'build_edit_recipe',arguments:{platform:'reels',style:'unlisted-style'}});
  assert.equal(message.result.isError,true);
});

test('thread entrypoint can launch with no arguments',async()=>{
  const {message}=await rpc('tools/call',{name:'build_edit_recipe',arguments:{}});
  assert.equal(message.result.isError,undefined);
  assert.equal(toolData(message.result).format,'style-my-video-edit-recipe');
});

test('all advertised editing styles and caption choices generate recipes',async()=>{
  const {message}=await rpc('tools/call',{name:'list_style_catalog',arguments:{category:'all'}});
  const catalog=toolData(message.result);
  const styles=[...new Set([...catalog.automaticEdits,...catalog.motionGraphics,...catalog.frameDesigns].map(item=>item.id))];
  const options=[...styles.map(style=>({style})),...catalog.captions.designs.map(item=>({subtitleDesign:item.id})),...catalog.captions.animations.map(item=>({subtitleAnimation:item.id}))];
  for(const args of options){
    const {message}=await rpc('tools/call',{name:'build_edit_recipe',arguments:args});
    assert.notEqual(message.result.isError,true,JSON.stringify(args));
    const recipe=toolData(message.result);
    if(args.style)assert.equal(recipe.style.id,args.style);
    if(args.subtitleDesign)assert.equal(recipe.subtitles.design,args.subtitleDesign);
    if(args.subtitleAnimation)assert.equal(recipe.subtitles.animation,args.subtitleAnimation);
  }
});

test('all supported platforms and subject/audio toggles round-trip independently',async()=>{
  const ratios={reels:'9:16',shorts:'9:16',tiktok:'9:16',youtube:'16:9',square:'1:1'};
  for(const [platform,aspectRatio] of Object.entries(ratios)){
    for(const enabled of [true,false]){
      const {message}=await rpc('tools/call',{name:'build_edit_recipe',arguments:{platform,followHead:enabled,separatePerson:enabled,addSoundCues:enabled}});
      const recipe=toolData(message.result);
      assert.equal(recipe.platform,platform);
      assert.equal(recipe.aspectRatio,aspectRatio);
      assert.equal(recipe.subject.followHead,enabled);
      assert.equal(recipe.subject.separateForegroundLayer,enabled);
      assert.equal(recipe.sound.addCues,enabled);
    }
  }
  const {message}=await rpc('resources/read',{uri:'ui://style-my-video/edit-builder-v2.html'});
  for(const platform of Object.keys(ratios))assert.ok(message.result.contents[0].text.includes(`<option value="${platform}">`));
});

test('MCP catalogs reflect every renderer effect and cinematic grade exactly once',async()=>{
  const {message}=await rpc('tools/call',{name:'list_style_catalog',arguments:{category:'all'}});
  const catalog=toolData(message.result);
  assert.deepEqual(catalog.clipEffects.map(item=>item.id),effects.map(item=>item.id));
  assert.deepEqual(catalog.colorGrades.map(item=>item.id),filmGrades.map(([name])=>name));
  assert.equal(new Set(catalog.clipEffects.map(item=>item.id)).size,effects.length);
  assert.ok(catalog.clipEffects.every(item=>item.animatedPreview));
  assert.ok(catalog.clipEffects.find(item=>item.id==='orbit').requiresMatte);
  assert.ok(catalog.clipEffects.find(item=>item.id==='blackout').supportsWordTrigger);
  for(const category of ['clipEffects','colorGrades']){
    const {message}=await rpc('tools/call',{name:'list_style_catalog',arguments:{category}});
    assert.deepEqual(Object.keys(toolData(message.result)),[category]);
  }
});
test('every effect and film grade can be selected by the MCP recipe and applied to a local clip',async()=>{
  for(const args of [...effects.map(({id})=>({clipEffect:id})),...filmGrades.map(([name])=>({colorGrade:name}))]){
    const {message}=await rpc('tools/call',{name:'build_edit_recipe',arguments:args});
    assert.notEqual(message.result.isError,true,JSON.stringify(args));
    const recipe=toolData(message.result);
    const selection=readPresetHandoff(new URL(recipe.presetEditorUrl).hash);
    const clip=applyPresetSelection({id:'keep',asset:'media',length:5,start:0,offset:0},selection);
    if(args.clipEffect)assert.equal(clip.effect,args.clipEffect);
    if(args.colorGrade)assert.equal(clip.grade.film,args.colorGrade);
    assert.equal(clip.asset,'media');
  }
});
test('recipe handoff preserves timing and Blackout trigger without importing media',async()=>{
  const args={clipEffect:'blackout',colorGrade:'The Matrix',effectStart:1,effectDuration:.75,effectWord:'secret',effectText:'Test'};
  const {message}=await rpc('tools/call',{name:'build_edit_recipe',arguments:args});
  const recipe=toolData(message.result),clip=applyPresetSelection({id:'a',length:5,asset:'a1',effectBackground:'old'},readPresetHandoff(new URL(recipe.presetEditorUrl).hash));
  assert.equal(clip.effectStart,1);assert.equal(clip.effectDuration,.75);assert.equal(clip.effectWord,'secret');
  assert.equal(clip.grade.film,'The Matrix');assert.equal(clip.effectBackground,undefined);assert.equal(clip.asset,'a1');
  assert.throws(()=>applyPresetSelection({length:.5},recipe.presets),/outside/);
  const invalid=await rpc('tools/call',{name:'build_edit_recipe',arguments:{clipEffect:'orbit',effectWord:'secret'}});
  assert.equal(invalid.message.result.isError,true);
});
test('MCP project resources include both animated galleries and project tool schema',async()=>{
  for(const [uri,ids] of [['ui://style-my-video/edit-builder-v2.html',['effect-gallery','grade-gallery']],['ui://style-my-video/project-studio.html',['project-effect-gallery','project-grade-gallery']]]){
    const {message}=await rpc('resources/read',{uri});
    const resource=message.result.contents[0];for(const id of ids)assert.ok(resource.text.includes('id="'+id+'"'));
    assert.ok(resource._meta.ui.csp.resourceDomains.includes('https://stylemyvideo.vercel.app'));
  }
  const {message}=await rpc('tools/call',{name:'describe_tools',arguments:{}});
  const tool=toolData(message.result).tools.find(tool=>tool.name==='edit_clip_look');
  assert.ok(tool.inputSchema.properties.effectWord);
  assert.ok(tool.inputSchema.properties.gradePreset.enum.includes('Blade Runner 2049'));
});

test('make_video_from_prompt builds, checks and returns a QA report and an engine job over MCP',async()=>{
  const {message}=await rpc('tools/call',{name:'make_video_from_prompt',arguments:{prompt:'Podcast clip with captions, head tracking and an outro',
    media:[{assetId:'a',assetName:'host.mp4',kind:'video',duration:6}],script:'Today we talk about how small teams ship fast without burning out'}});
  assert.ok(!message.result.isError,JSON.stringify(message.result.content));
  const data=message.result.structuredContent;
  assert.equal(data.qa.format,'style-my-video-qa-report');
  assert.ok(['clean','needs review'].includes(data.qa.status));
  assert.ok(data.engineJob.preset);
  const qa=await rpc('tools/call',{name:'qa_project',arguments:{project:data.project}});
  assert.equal(qa.message.result.structuredContent.qa.format,'style-my-video-qa-report');
});

test('motion templates: catalog, get_motion_template with skill and references, and the studio cards', async()=>{
  const catalog=(await rpc('tools/call',{name:'list_style_catalog',arguments:{category:'motionTemplates'}})).message.result.structuredContent;
  assert.equal(catalog.motionTemplates[0].id,'studio-kinetic');
  assert.deepEqual(catalog.motionTemplates[0].themes.map(theme=>theme.id),['neon-blue','studio-red','burgundy']);
  const docs=(await rpc('tools/call',{name:'get_motion_template',arguments:{template:'studio-kinetic',theme:'studio-red'}})).message.result.structuredContent;
  assert.match(docs.skill,/name: studio-kinetic/);
  assert.match(docs.references['studio-red'],/Studio red/);
  assert.ok(docs.assets.palettes.burgundy);
});
