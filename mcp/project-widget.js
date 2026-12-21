// Style My Video studio MCP app. Shows the project a tool returned in a pro editor layout
// and edits it by calling the same server tools Claude uses. Media never reaches this view,
// so the monitor and scopes draw from the project's own data (cues, captions, grades, gains).
import {App} from '@modelcontextprotocol/ext-apps';
import {installButtonIcons} from '../public/icons.js';
const stopButtonIcons=installButtonIcons();
import {installSignalWidget} from './signal-widget.js';
import {paintBand,paintLayout} from '../public/layers.js';
import {paintWords} from '../public/kinetic.js';
import {paintEditorial,soundBuffer} from '../public/motion.js';
import {demoAssets} from '../public/demo-project.js';
import {paintClipLooks,lookDefaults} from '../public/clipfx.js';
import {installDock} from './tool-dock.js';
import {mountPresetGallery,unmountPresetGallery,createPreviewScene,drawEffectPreview,PREVIEW_WIDTH,PREVIEW_HEIGHT} from '../public/preset-previews.js';
import {filmGrades,defaultColorGrade,previewGradePixels} from '../public/color.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children.filter(child => child != null)); return node; };
const app = new App({name:'Style My Video studio', version:'2.0.0'});
let dock, file, summary, catalog, selected, position = 0, playing = 0, history = [], edits = 0;
const swarm = {};
const demoScenes={a:createPreviewScene(undefined,{sample:'a'}),b:createPreviewScene(undefined,{sample:'b'})};
const demoCanvas=el('canvas',{width:PREVIEW_WIDTH,height:PREVIEW_HEIGHT,className:'demo-program'});demoCanvas.hidden=true;$('monitor').prepend(demoCanvas);
const programSnapshot=el('canvas',{width:PREVIEW_WIDTH,height:PREVIEW_HEIGHT});

let presetBusy=false;
const shell=installSignalWidget({
 onTool:name=>dock?.open(name),
 onImport:()=>{const input=el('input',{type:'file',accept:'.json,application/json'});input.onchange=async()=>{try{const raw=await input.files[0].text();const result=await app.callServerTool({name:'inspect_project',arguments:{project:raw}});if(result.isError)throw Error(result.content[0].text);applyResult(readResult(result),'inspect_project');}catch(e){status(e.message,true)}};input.click()},
 onDemo:async()=>{try{const r=await app.callServerTool({name:'create_sample_project',arguments:{}});applyResult(readResult(r),'create_sample_project');}catch(e){status(e.message,true)}},
 onDevice:async action=>{try{const result=await app.callServerTool({name:'open_editor_action',arguments:{action}});if(result.isError)throw Error(result.content[0].text);await app.openLink({url:readResult(result).url});}catch(e){status(e.message,true)}}
});
function renderStack(target,clip,choose){
 const node=$('stack-controls');node.replaceChildren();
 for(const item of catalog.editor.clipLooks){
  const look=clip.looks?.find(l=>l.id===item.id);
  const toggle=el('button',{className:'btn'+(look?' on':''),textContent:look?'On':'Off',title:item.name,onclick:()=>choose({stackLook:{id:item.id,enabled:!look}})});
  toggle.setAttribute('aria-pressed',String(!!look));
  const row=el('div',{className:'stack-row'},el('strong',{textContent:item.name}),toggle);
  if(look){
   const range=el('input',{type:'range',min:0,max:1,step:.01,value:look.amount??.5,title:item.name+' intensity',onchange:()=>choose({stackLook:{id:item.id,amount:Number(range.value)}})});
   range.setAttribute('aria-label',item.name+' intensity');row.append(range);
   for(const [key,value] of Object.entries(lookDefaults[item.id]||{})){const c=el('input',{type:'color',value:look[key]||value,title:key==='color'?'Shadow color':'Highlight color',onchange:()=>choose({stackLook:{id:item.id,[key]:c.value}})});row.append(c);}
  }
  node.append(row);
 }
}

function renderPresets(){
  if(!file||!catalog)return;
  const target=selected?.kind==='clip'?selected.id:'all';
  const clip=target==='all'?project().clips[0]:project().clips.find(item=>item.id===target);
  $('preset-target').textContent=target==='all'?'Applies to all clips':'Applies to selected clip';
  if(!clip){
    for(const id of ['project-effect-gallery','project-grade-gallery']){unmountPresetGallery($(id));$(id).textContent='Add a clip to use these presets.';}
    $('stack-controls').textContent='Add a clip to enable looks.';
    return;
  }
  const choose=async args=>{
    if(presetBusy)return;
    presetBusy=true;
    try{await run('edit_clip_look',{clipId:target,...args});}finally{presetBusy=false;}
  };
  renderStack(target,clip,choose);
  mountPresetGallery($('project-effect-gallery'),{
    items:[{id:'',name:'None',description:'Remove the effect.'},...(catalog.clipEffects||[])],
    selected:clip.effect||'',busy:()=>presetBusy||!!playing,onChoose:item=>void choose({effect:item.id})
  });
  mountPresetGallery($('project-person-gallery'),{items:[{id:'demo-remove',name:'Background removal'},{id:'demo-track',name:'Head tracking'}],selected:'',onChoose:item=>run('edit_person_tracking',item.id==='demo-remove'?{clipId:target,isolatePerson:true,background:'color',backgroundColor:'#223148'}:{clipId:target,headTracking:'both'})});
  mountPresetGallery($('project-motion-gallery'),{kind:'motion',items:catalog.motionGraphics,selected:'',onChoose:item=>run('edit_text_and_captions',{action:'add_motion_text',text:'WELCOME|TO|STYLEMYVIDEO',motion:item.id,start:position,length:3})});
  mountPresetGallery($('project-template-gallery'),{kind:'template',items:catalog.editor.templates,selected:project().style,onChoose:item=>run('apply_project_style',{action:'template',templateId:item.id})});
  mountPresetGallery($('project-text-gallery'),{kind:'caption',items:catalog.editor.textPresets,selected:project().captionKit?.preset,onChoose:item=>run('edit_text_and_captions',{action:'set_subtitle_style',preset:item.id})});
  const grades=Object.fromEntries(filmGrades);
  mountPresetGallery($('project-grade-gallery'),{
    kind:'grade',items:[{id:'neutral',name:'Neutral',grade:defaultColorGrade()},...(catalog.colorGrades||[]).filter(item=>grades[item.id]).map(item=>({...item,grade:grades[item.id]}))],
    selected:clip.grade?.film,busy:()=>presetBusy||!!playing,onChoose:item=>void choose({gradePreset:item.id})
  });
}

const area = {edit_timeline:['razor', 'razor'], edit_clip_look:['color', 'grade'], edit_person_tracking:['layer', 'track'], edit_text_and_captions:['caps', 'caps'],
  edit_layers:['gfx', 'gfx'], edit_audio:['sfx', 'sfx'], apply_project_style:['media', 'style'], edit_project_settings:['audio', 'mix'], create_project:['media', 'new'], inspect_project:['audio', 'scan']};
const css = name => getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim();
const timecode = t => { const f = Math.floor((t % 1) * 30), s = Math.floor(t); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60, f].map(n => String(n).padStart(2, '0')).join(':'); };
const readResult = result => result?.structuredContent || (() => { try { return JSON.parse(result?.content?.find(item => item.type === 'text')?.text); } catch { return undefined; } })();
const project = () => file?.project;
const total = () => Math.max(1, summary?.duration || 0);
const status = (text, error = false) => { $('status').textContent = text; $('status').className = error ? 'err' : ''; };

// ---------- activity feed ----------
function logActivity(tool, message) {
  const [color, tag] = area[tool] || ['audio', 'tool'];
  swarm[tag] = (swarm[tag] || 0) + 1;
  const now = new Date();
  const row = el('div', {}, el('span', {textContent:`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`}),
    Object.assign(el('span', {className:'chip', textContent:`${tag}-${String(swarm[tag]).padStart(2, '0')}`}), {style:`background:${css(color)}`}),
    el('span', {textContent:message, title:message}));
  $('feed').prepend(row);
  $('ops').textContent = `${edits} edits`;
  renderSwarm();
}

// ---------- tool calls ----------
async function run(tool, args, {record = true} = {}) {
  if (!file) return status('No project yet.', true);
  status('working · ' + tool);
  try {
    const result = await app.callServerTool({name:tool, arguments:{project:file, ...args}});
    if (result?.isError) throw new Error(result.content?.[0]?.text || 'The tool failed.');
    const data = readResult(result);
    if (record) { history.push(file); edits++; $('undo').disabled = false; }
    load(data);
    logActivity(tool, data.message);
    status(data.message);
    void app.updateModelContext?.({content:[{type:'text', text:`The user edited the Style My Video project in the studio (${tool}: ${data.message}). Latest project file:\n${JSON.stringify(file)}`}]}).catch(() => {});
  } catch (error) { status(error.message || String(error), true); logActivity(tool, '✕ ' + (error.message || error)); }
}

function applyResult(data, tool) {
  if (file) { history.push(file); $('undo').disabled = false; }
  edits++; load(data); logActivity(tool, data.message); status(data.message);
  void app.updateModelContext?.({content:[{type:'text', text:`The user edited the Style My Video project in the studio (${tool}: ${data.message}). Latest project file:\n${JSON.stringify(file)}`}]}).catch(() => {});
}
function load(data) {
  if (!data?.project) return;
  file = data.project; summary = data.summary; $('qa-run').disabled = false; $('engine-render').disabled = false;
  if (selected && !findSelected()) selected = undefined;
  position = Math.min(position, total());
  render(); if (skills.length) renderSkills();
  dock?.refresh();
}
function findSelected() {
  if (!selected || !summary) return;
  const list = {clip:summary.clips, title:summary.titles, layer:summary.layers, sound:summary.sounds}[selected.kind];
  return list?.find(item => item.id === selected.id);
}

// ---------- rendering ----------
function render() {
  $('name').textContent = summary.name;
  $('sub').textContent = `${summary.ratio} · ${summary.duration.toFixed(1)} s · editing live · ${summary.settings.safeZone === 'none' ? 'no safe zone' : summary.settings.safeZone + ' safe zone'}`;
  for (const id of ['copy', 'export']) $(id).disabled = false;
  $('dur').textContent = '/ ' + timecode(summary.duration);
  const deliver = summary.settings.deliver, size = {'9:16':[1080, 1920], '16:9':[1920, 1080], '1:1':[1080, 1080]}[summary.ratio];
  $('res').textContent = `${deliver?.resolution && deliver.resolution !== 'timeline' ? deliver.resolution + 'p' : size.join('×')} · ${deliver?.fps || 30}p`;
  $('monitor').className = 'monitor' + (summary.ratio === '16:9' ? ' r169' : summary.ratio === '1:1' ? ' r11' : '');
  $('master').value = summary.settings.master;
  renderPool(); renderSource(); renderTimeline(); renderProgram(); drawWave(); drawVector(); renderMeters(); renderColor(); renderPresets(); renderCaptions(); renderSwarm();
}

function renderPool() {
  const items = summary.media;
  $('pool-count').textContent = `${items.length} items`;
  $('pool-items').replaceChildren(...items.map(media => {
    const audio = /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(media.name || '');
    const clip = summary.clips.find(item => item.asset === media.id) || summary.sounds.find(item => item.asset === media.id);
    const thumb = el('div', {className:'thumb' + (audio ? ' audio' : '') + (clip && selected?.id === clip.id ? ' sel' : ''), textContent:media.name || media.id, title:'Media id ' + media.id});
    const demo=demoAssets.find(a=>a.id===media.id);if(demo){thumb.style.backgroundImage='linear-gradient(0deg,#000b,transparent),url('+new URL('media/demo/'+(demo.id.endsWith('-a')?'a':'b')+'-poster.jpg',import.meta.url).href+')';thumb.style.backgroundSize='cover';}
    thumb.onclick = () => { if (clip) select(audio ? 'sound' : 'clip', clip.id, clip.start); };
    return thumb;
  }));
}

function renderSource() {
  const item = findSelected();
  const actions = $('src-actions'); actions.replaceChildren();
  $('split').disabled = !(selected?.kind === 'clip');
  if (!item) { $('src-title').textContent = 'Source'; $('src-meta').textContent = '—'; $('src-view').replaceChildren('Select a clip, title, layer or sound on the timeline.'); return; }
  const button = (label, action) => actions.append(el('button', {className:'btn', textContent:label, onclick:action}));
  const pick = (label, options, value, action) => { const s = el('select', {style:'width:auto', title:label}); s.append(new Option(label, '__select__'), ...options.map(([v, n]) => new Option(n, v))); s.value = '__select__'; s.onchange = () => s.value !== '__select__' && action(s.value); actions.append(s); };
  $('src-meta').textContent = `${item.start.toFixed(2)}–${(item.start + item.length).toFixed(2)} s`;
  const view = $('src-view');
  if (selected.kind === 'clip') {
    $('src-title').textContent = 'Source · ' + (item.assetName || 'clip');
    view.replaceChildren(el('div', {className:'bracket'}), el('span', {className:'tag', textContent:item.headMode ? 'TRACKED · ' + item.headMode : 'CLIP'}),
      el('div', {textContent:[item.effect && 'fx ' + item.effect, item.graded && 'graded', item.transition && '→ ' + item.transition, item.personIsolated && 'person cut-out', item.speed && item.speed + '×'].filter(Boolean).join(' · ') || item.assetName || item.id}));
    const id = item.id;
    button('✂ Split', () => run('edit_timeline', {action:'split', clipId:id, at:Math.min(item.start + item.length - .1, Math.max(item.start + .1, position))}));
    button('Duplicate', () => run('edit_timeline', {action:'duplicate', clipId:id}));
    button('Delete', () => run('edit_timeline', {action:'remove', clipId:id}));
    button(item.muted ? 'Unmute' : 'Mute', () => run('edit_timeline', {action:'mute', clipId:id, enabled:!item.muted}));
    button(item.personIsolated ? 'Person: on' : 'Cut out person', () => run('edit_person_tracking', {clipId:id, isolatePerson:!item.personIsolated, background:item.personIsolated ? 'original' : 'blur'}));
    button(item.headMode === 'both' ? 'Tracking: on' : 'Track head', () => run('edit_person_tracking', {clipId:id, headTracking:item.headMode === 'both' ? 'off' : 'both'}));
    pick('Speed', catalog.editor.speeds.map(s => [s, s + '×']), '', value => run('edit_timeline', {action:'set_speed', clipId:id, speed:Number(value)}));
    pick('Transition in', catalog.transitions.map(t => [t.id, t.name]), '', value => run('edit_clip_look', {clipId:id, transition:{type:value}}));
    pick('Effect', [['', 'None'], ...catalog.clipEffects.map(e => [e.id, e.name])], '', value => run('edit_clip_look', {clipId:id, effect:value}));
    pick('Look', catalog.editor.clipLooks.map(l => [l.id, l.name]), '', value => run('edit_clip_look', {clipId:id, stackLook:{id:value,enabled:true}}));
    pick('Frame', catalog.frameDesigns.map(f => [f.id, f.name]), '', value => run('edit_clip_look', {clipId:id, frameStyle:value}));
  } else if (selected.kind === 'title') {
    $('src-title').textContent = 'Source · ' + item.kind;
    const input = el('input', {value:item.text || '', maxLength:240, style:'width:100%;background:#0d0d10;border:1px solid var(--line2);color:var(--text);border-radius:6px;padding:6px'});
    view.replaceChildren(input);
    button('Save text', () => run('edit_text_and_captions', {action:'update', titleId:item.id, text:input.value}));
    button('Move to playhead', () => run('edit_text_and_captions', {action:'update', titleId:item.id, start:position}));
    button('Delete', () => run('edit_text_and_captions', {action:'remove', titleId:item.id}));
    if (item.kind === 'motion') pick('Motion', catalog.motionGraphics.map(m => [m.id, m.name]), '', value => run('edit_text_and_captions', {action:'update', titleId:item.id, motion:value}));
    if (item.kind === 'caption') pick('Own style', catalog.editor.textPresets.map(p => [p.id, p.name]), '', value => run('edit_text_and_captions', {action:'update', titleId:item.id, preset:value}));
    if (item.kind === 'frame') pick('Frame', catalog.frameDesigns.map(f => [f.id, f.name]), '', value => run('edit_text_and_captions', {action:'update', titleId:item.id, frame:value}));
  } else if (selected.kind === 'layer') {
    $('src-title').textContent = 'Source · ' + item.type + ' layer';
    view.replaceChildren(el('div', {textContent:`${item.name}${item.text ? ' · “' + item.text + '”' : ''} · ${item.z || ''}`}));
    const id = item.id;
    button('Pop in', () => run('edit_layers', {action:'update', layerId:id, props:{enter:{preset:'pop', duration:.3}}}));
    button('Zoom keyframes', () => run('edit_layers', {action:'keyframe', layerId:id, time:0, props:{scale:.8}}).then(() => run('edit_layers', {action:'keyframe', layerId:id, time:Math.min(1, item.length), props:{scale:1.15}})));
    button('Follow face', () => run('edit_layers', {action:'update', layerId:id, props:{attach:'face'}}));
    button('Move to playhead', () => run('edit_layers', {action:'update', layerId:id, start:position}));
    button('Duplicate', () => run('edit_layers', {action:'duplicate', layerId:id}));
    button('Delete', () => run('edit_layers', {action:'remove', layerId:id}));
    pick('Placement', [['back', 'Behind everything'], ['behind', 'Behind person'], ['split', 'Behind head'], ['front', 'In front'], ['top', 'Top']], '', value => run('edit_layers', {action:'update', layerId:id, props:{z:value}}));
  } else {
    $('src-title').textContent = 'Source · ' + (item.assetName || item.sound + ' sound');
    const gain = el('input', {type:'range', min:0, max:1, step:.01, value:item.gain ?? .5});
    view.replaceChildren(el('div', {style:'width:100%'}, 'Gain', gain));
    gain.onchange = () => run('edit_audio', {action:'update_sound', soundId:item.id, gain:Number(gain.value)});
    button('Fade in/out', () => run('edit_audio', {action:'update_sound', soundId:item.id, fadeIn:.3, fadeOut:.5}));
    button('Duck under voice', () => run('edit_audio', {action:'update_sound', soundId:item.id, duck:true, duckLevel:.35}));
    button('Move to playhead', () => run('edit_audio', {action:'update_sound', soundId:item.id, start:position}));
    button('Delete', () => run('edit_audio', {action:'remove_sound', soundId:item.id}));
  }
}

function renderTimeline() {
  const pct = t => (t / total() * 100) + '%';
  const lanes = [
    ['Captions', summary.titles.filter(t => t.kind === 'caption'), 'title', () => 'i-caps'],
    ['Titles', summary.titles.filter(t => t.kind === 'title' || t.kind === 'motion'), 'title', t => t.kind === 'motion' ? 'i-motion' : 'i-title'],
    ['Frame cards', summary.titles.filter(t => t.kind === 'frame'), 'title', () => 'i-frame'],
    ['Graphics', summary.layers.filter(l => l.type !== 'fx'), 'layer', () => 'i-gfx'],
    ['FX', summary.layers.filter(l => l.type === 'fx'), 'layer', () => 'i-fx'],
    ['V1 · clips', summary.clips, 'clip', () => 'i-clip'],
    ['SFX', summary.sounds.filter(s => !s.asset), 'sound', () => 'i-sfx'],
    ['Music · voice', summary.sounds.filter(s => s.asset), 'sound', () => 'i-music'],
  ];
  const ruler = el('div', {className:'lane ruler'});
  const step = total() > 60 ? 10 : total() > 20 ? 4 : total() > 8 ? 2 : 1;
  for (let t = 0; t <= total(); t += step) ruler.append(Object.assign(el('span', {textContent:timecode(t).slice(3, 8)}), {style:`left:${pct(t)}`}));
  const at = (event, node) => { const box = node.getBoundingClientRect(); return (event.clientX - box.left) / box.width * total(); };
  ruler.onclick = event => seek(at(event, ruler));
  const rows = [el('span', {className:'tname', textContent:''}), ruler];
  for (const [label, items, kind, cls] of lanes) {
    const lane = el('div', {className:'lane'});
    lane.onclick = event => { if (event.target === lane) seek(at(event, lane)); };
    for (const item of items) {
      const node = el('div', {className:`item ${cls(item)}${selected?.id === item.id ? ' sel' : ''}`, textContent:item.text || item.assetName || (item.fx ? item.fx.replace(/-/g, ' ') : item.name) || item.sound || item.type || '',
        title:`${item.text || item.assetName || item.name || item.sound || ''} · ${item.start.toFixed(2)}–${(item.start + item.length).toFixed(2)} s · ${item.id}`});
      node.style.left = pct(item.start); node.style.width = `max(4px, ${pct(item.length)})`;
      node.onclick = () => select(kind, item.id);
      lane.append(node);
    }
    rows.push(el('span', {className:'tname', textContent:`${label} · ${items.length}`}), lane);
  }
  const playhead = el('div', {className:'playhead', id:'playhead'});
  $('tracks').replaceChildren(...rows, playhead);
  placePlayhead();
}
function placePlayhead() {
  const tracks = $('tracks'), head = $('playhead'); if (!head) return;
  const lane = tracks.querySelector('.ruler');
  head.style.left = (lane.offsetLeft + position / total() * lane.clientWidth) + 'px';
  $('tc').textContent = timecode(position); $('prog-tc').textContent = timecode(position);
}
function seek(time) { position = Math.max(0, Math.min(total(), time)); placePlayhead(); renderProgram(); }
function select(kind, id, at) { selected = {kind, id}; if (at !== undefined) position = at; renderPool(); renderSource(); renderTimeline(); renderProgram(); renderColor(); renderPresets(); dock?.refresh(); }

function renderProgram() {
  if (!summary) return;
  const at = item => position >= item.start && position < item.start + item.length;
  const clip = summary.clips.find(at);
  const demo=clip&&demoAssets.find(asset=>asset.id===clip.asset);
  demoCanvas.hidden=!demo;
  if(demo){
    const current=project().clips.find(c=>c.id===clip.id),scene=demoScenes[demo.id.endsWith('-a')?'a':'b'],local=position-clip.start,sourceTime=(local*(current.speed||1)+(current.offset||0))%8;
    const g=demoCanvas.getContext('2d'),frame=scene.frame(sourceTime);
    if(current.effect)drawEffectPreview(g,scene,current.effect,local,{duration:clip.length,frameTime:sourceTime});
    else {g.clearRect(0,0,PREVIEW_WIDTH,PREVIEW_HEIGHT);if(current.person&&frame.subject&&current.personBackdrop){if(current.personBackdrop==='blur'){g.filter='blur(7px)';g.drawImage(frame.source,0,0);g.filter='none';}else {g.fillStyle=current.personBackdropColor||'#202630';g.fillRect(0,0,PREVIEW_WIDTH,PREVIEW_HEIGHT);}g.drawImage(frame.subject,0,0);}else g.drawImage(frame.source,0,0);}
    if(current.grade){const pixels=g.getImageData(0,0,PREVIEW_WIDTH,PREVIEW_HEIGHT);previewGradePixels(pixels,current.grade);g.putImageData(pixels,0,0);}
    if(current.looks?.length){programSnapshot.getContext('2d').drawImage(demoCanvas,0,0);paintClipLooks(g,programSnapshot,current.looks,{w:PREVIEW_WIDTH,h:PREVIEW_HEIGHT,t:local,createCanvas:(w,h)=>el('canvas',{width:w,height:h})});}
    const env={w:PREVIEW_WIDTH,h:PREVIEW_HEIGHT,unit:PREVIEW_WIDTH,face:frame.head,source:()=>frame.secondary,canvas:demoCanvas};
    const layers=project().layers||[];
    paintBand(g,layers,'behind',position,env);
    if(layers.some(l=>l.z==='behind'&&position>=l.start&&position<l.start+l.length)&&frame.subject)g.drawImage(frame.subject,0,0);
    const motions=project().titles.filter(t=>t.motion&&at(t));for(const cue of motions)paintEditorial(g,cue,position,{hasMedia:true,hasSubject:!!frame.subject,photos:[frame.source,frame.secondary]});
    paintBand(g,layers,'front',position,env);paintBand(g,layers,'top',position,env);
    const caption=project().titles.find(t=>t.caption&&at(t));const kit=caption?.kit||project().captionKit;
    if(caption&&kit){const words=caption.words||caption.text.split(' ').map((text,i)=>({text,start:i*.35}));g.save();g.translate(PREVIEW_WIDTH/2,PREVIEW_HEIGHT*(kit.y??.78));paintWords(g,words,kit,position-caption.start,{unit:PREVIEW_WIDTH,width:PREVIEW_WIDTH*.94});g.restore();}
    if(project().layout?.type&&project().layout.type!=='none'){programSnapshot.getContext('2d').drawImage(demoCanvas,0,0);paintLayout(g,project().layout,programSnapshot,frame.source,position,env);}
    if(current.headMode&&current.headMode!=='off'&&frame.head){const {x,y,height}=frame.head;g.strokeStyle='#d4ff4f';g.lineWidth=1;g.strokeRect(x-height*.45,y-height*.5,height*.9,height);g.fillStyle='#d4ff4f';g.font='8px system-ui';g.fillText('TRACKED',Math.max(2,x-height*.45),Math.max(9,y-height*.5-3));}
    document.querySelector('.preview-note').textContent=scene.real?'Muted sample footage · demo frames and project settings':'Loading sample footage…';
  }else document.querySelector('.preview-note').textContent='Project layout only · source media plays in the full editor.';
  const titles = project().titles.filter(at);
  const caption = titles.find(cue => cue.caption), title = titles.find(cue => !cue.caption && !cue.frame) || titles.find(cue => cue.frame);
  $('m-clip').textContent = clip ? (clip.assetName || 'clip') + (clip.effect ? ' · ' + clip.effect : '') : 'no clip at playhead';
  const layers = summary.layers.filter(at);
  $('m-count').textContent = `${layers.length} layers · ${titles.length} text`;
  $('m-layers').replaceChildren(...layers.slice(0, 5).map(layer => el('span', {textContent:layer.fx ? layer.fx.replace(/-/g, ' ') : layer.name || layer.type})));
  $('m-title').hidden = !title;
  if (title) $('m-title').replaceChildren(el('small', {textContent:(title.motion || title.frame || 'TITLE').toUpperCase()}), String(title.text || '').replace(/\|/g, ' '));
  const cap = $('m-cap'); cap.replaceChildren();
  if (caption && !(demo && (caption.kit||project().captionKit))) {
    const words = caption.words?.length ? caption.words : String(caption.text).split(/\s+/).map((text, i, all) => ({text, start:caption.length * i / all.length}));
    const local = position - caption.start;
    const active = words.reduce((index, word, i) => word.start <= local ? i : index, 0);
    const kit = caption.kit || project().captionKit;
    if (kit?.font) cap.style.fontFamily = kit.font.replace(/-/g, ' ');
    words.forEach((word, i) => cap.append(i === active ? el('em', {textContent:word.text, style:kit?.accentColor ? `background:${kit.accentColor};color:#111` : ''}) : word.text, ' '));
  }
  $('monitor').querySelector('.safe').hidden = summary.settings.safeZone === 'none';
}

function drawWave() {
  const canvas = $('wave'), g = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  g.strokeStyle = '#22222a'; for (let y = 0; y < h; y += h / 5) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  const t = x => x / w * total();
  const captions = summary.titles.filter(c => c.kind === 'caption'), sfx = summary.sounds.filter(s => !s.asset), beds = summary.sounds.filter(s => s.asset);
  for (let x = 0; x < w; x += 2) {
    const time = t(x), within = list => list.filter(item => time >= item.start && time < item.start + item.length);
    let amp = within(captions).length ? .35 + .3 * Math.abs(Math.sin(time * 9.1) * Math.cos(time * 3.7)) : .05;
    amp += within(beds).reduce((sum, cue) => sum + (cue.gain ?? .8) * .25, 0);
    for (const cue of sfx) { const d = time - cue.start; if (d >= 0 && d < cue.length) amp += (cue.gain ?? .2) * 2.4 * Math.exp(-d * 6); }
    amp = Math.min(.95, amp);
    for (let i = 0; i < 6; i++) { const y = h * (1 - amp * Math.random()); g.fillStyle = `rgba(92,224,138,${.25 + Math.random() * .5})`; g.fillRect(x, y, 1.5, 1.5); }
  }
  g.fillStyle = '#f0e04a'; const px = position / total() * w; g.fillRect(px, 0, 1.5, h);
}

function drawVector() {
  const canvas = $('vector'), g = canvas.getContext('2d'), s = canvas.width, c = s / 2, r = s * .44;
  g.clearRect(0, 0, s, s);
  g.strokeStyle = '#34343d'; g.lineWidth = 1;
  for (const k of [1, .66, .33]) { g.beginPath(); g.arc(c, c, r * k, 0, Math.PI * 2); g.stroke(); }
  g.font = '9px monospace'; g.fillStyle = '#8a8a94';
  [['R', 103], ['MG', 61], ['B', 347], ['CY', 283], ['G', 241], ['YL', 167]].forEach(([label, deg]) => { const a = deg * Math.PI / 180; g.fillText(label, c + Math.cos(a) * r * .9 - 5, c - Math.sin(a) * r * .9 + 3); });
  g.strokeStyle = '#f0e04a88'; g.beginPath(); g.moveTo(c, c); const skin = 123 * Math.PI / 180; g.lineTo(c + Math.cos(skin) * r, c - Math.sin(skin) * r); g.stroke();
  for (const clip of project().clips) {
    const grade = clip.grade || {};
    const sat = (grade.saturation ?? 1) * (1 + (grade.vibrance || 0) * .4);
    const angle = (123 + (grade.hue || 0) - (grade.temperature || 0) * 50 + (grade.tint || 0) * 40) * Math.PI / 180;
    for (let i = 0; i < 160; i++) {
      const spread = (Math.random() - .5) * .9, dist = Math.random() ** 1.6 * r * .55 * sat;
      g.fillStyle = selected?.id === clip.id ? 'rgba(240,224,74,.6)' : 'rgba(255,255,255,.35)';
      g.fillRect(c + Math.cos(angle + spread) * dist, c - Math.sin(angle + spread) * dist, 1.4, 1.4);
    }
  }
}

function renderMeters() {
  const level = (list, scale) => Math.min(1, list.reduce((sum, cue) => sum + (cue.gain ?? .5), 0) * scale);
  const master = {natural:1, punchy:1.15, hot:1.3, off:.85}[summary.settings.master] || 1;
  $('mv').style.height = Math.min(100, (summary.titles.some(c => c.kind === 'caption') ? 72 : 18) * master) + '%';
  $('mm').style.height = Math.min(100, 100 * level(summary.sounds.filter(s => s.asset), .6) * master + 6) + '%';
  $('ms').style.height = Math.min(100, 100 * level(summary.sounds.filter(s => !s.asset), .25) * master + 6) + '%';
  const lufs = {natural:-14, punchy:-11, hot:-9, off:-16}[summary.settings.master] ?? -14;
  $('lufs').textContent = `INTEGRATED ${lufs.toFixed(1)} LUFS ${lufs <= -14 ? '✓' : '▲'}`;
  $('master-label').textContent = summary.settings.master;
}

const sliderDefs = [['temperature', 'Temp', -1, 1, .01], ['tint', 'Tint', -1, 1, .01], ['contrast', 'Contrast', 0, 2, .01], ['saturation', 'Saturation', 0, 2, .01], ['exposure', 'Exposure', -4, 4, .05]];
function gradeTarget() { return selected?.kind === 'clip' ? project().clips.find(c => c.id === selected.id) : project().clips[0]; }
function renderColor() {
  const clip = gradeTarget(), grade = clip?.grade || {};
  $('grade-target').textContent = selected?.kind === 'clip' ? 'selected clip' : 'all clips';
  $('sliders').replaceChildren(...sliderDefs.map(([key, label, min, max, step]) => {
    const value = grade[key] ?? ({contrast:1, saturation:1}[key] ?? 0);
    const input = el('input', {type:'range', min, max, step, value});
    const out = el('output', {textContent:Number(value).toFixed(2)});
    input.oninput = () => { out.textContent = Number(input.value).toFixed(2); };
    input.onchange = () => run('edit_clip_look', {clipId:selected?.kind === 'clip' ? selected.id : 'all', grade:{[key]:Number(input.value)}});
    return el('label', {className:'slider'}, label, input, out);
  }));
  for (const wheel of document.querySelectorAll('.wheel')) {
    const key = wheel.dataset.wheel, hex = grade[key + 'Color'], tint = grade[key + 'Tint'] ?? .35;
    const dot = wheel.querySelector('i');
    if (hex && !/^#(808080|ffffff)$/i.test(hex)) { const hue = hexHue(hex); const d = Math.min(1, tint) * 50; dot.style.left = 50 + Math.cos(hue) * d + '%'; dot.style.top = 50 + Math.sin(hue) * d + '%'; }
    else { dot.style.left = '50%'; dot.style.top = '50%'; }
  }
}
function hexHue(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min || 1;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 - 90) * Math.PI / 180;
}
function hueHex(angle) {
  const h = ((angle * 180 / Math.PI + 90) % 360 + 360) % 360 / 60, x = 1 - Math.abs(h % 2 - 1);
  const [r, g, b] = h < 1 ? [1, x, 0] : h < 2 ? [x, 1, 0] : h < 3 ? [0, 1, x] : h < 4 ? [0, x, 1] : h < 5 ? [x, 0, 1] : [1, 0, x];
  return '#' + [r, g, b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}
for (const wheel of document.querySelectorAll('.wheel')) wheel.addEventListener('click', event => {
  if (!file) return;
  const box = wheel.getBoundingClientRect(), dx = event.clientX - box.left - box.width / 2, dy = event.clientY - box.top - box.height / 2;
  const key = wheel.dataset.wheel, distance = Math.min(1, Math.hypot(dx, dy) / (box.width / 2));
  run('edit_clip_look', {clipId:selected?.kind === 'clip' ? selected.id : 'all', grade:{[key + 'Color']:hueHex(Math.atan2(dy, dx)), [key + 'Tint']:Math.round(distance * 100) / 100}});
});

function renderCaptions() {
  const kit = project().captionKit;
  $('cap-count').textContent = `${summary.titles.filter(t => t.kind === 'caption').length} cues`;
  const modes = [{id:'classic', name:'Classic'}, ...catalog.editor.textPresets];
  $('cap-modes').replaceChildren(...modes.map(mode => el('button', {className:'pill' + ((kit?.preset || (kit ? '' : 'classic')) === mode.id ? ' on' : ''), textContent:mode.name.split(' · ')[0],
    onclick:() => run('edit_text_and_captions', {action:'set_subtitle_style', preset:mode.id})})));
  $('fonts').replaceChildren(...catalog.editor.fonts.map(font => el('button', {className:kit?.font === font ? 'on' : '', textContent:font.replace(/-/g, ' '), style:`font-family:"${font.replace(/-/g, ' ')}"`,
    onclick:() => run('edit_text_and_captions', {action:'set_subtitle_style', style:{font}})})));
  $('swatches').replaceChildren(...['#ffffff', '#f0e04a', '#5ce08a', '#ff6fb5', '#4da3ff', '#111111'].map(color => el('button', {className:kit?.accentColor === color ? 'on' : '', style:`background:${color}`, title:'Keyword colour ' + color,
    onclick:() => run('edit_text_and_captions', {action:'set_subtitle_style', style:{accentColor:color}})})));
}

function renderSwarm() {
  const tags = ['caps', 'razor', 'gfx', 'sfx', 'grade', 'track', 'style', 'mix'];
  const colors = {caps:'caps', razor:'razor', gfx:'gfx', sfx:'sfx', grade:'color', track:'layer', style:'media', mix:'audio'};
  const max = Math.max(1, ...tags.map(tag => swarm[tag] || 0));
  $('swarm').replaceChildren(...tags.map(tag => el('div', {}, tag, Object.assign(el('i'), {style:`background:${css(colors[tag])};width:${8 + 92 * (swarm[tag] || 0) / max}%`}))));
  $('swarm-count').textContent = `${Object.values(swarm).reduce((a, b) => a + b, 0)} tool runs`;
}

function renderGfx() {
  const names = {'face-brackets':'Face brackets', 'tracker-box':'Tracker box', 'outro-card':'Outro card', 'glow-burst':'Glow burst', 'red-underline':'Underline', 'exclamation':'Exclamation',
    'phone-pip':'Phone PiP', 'polaroid':'Polaroid', 'film-grain':'Film grain', 'vignette':'Vignette', 'light-leak':'Light leak', 'dip-to-black':'Dip to black', 'white-flash':'Flash', 'letterbox':'Letterbox'};
  const extra = [['Stat card', () => run('edit_layers', {action:'add', type:'card', start:position})], ['List', () => run('edit_layers', {action:'add', type:'list', start:position})],
    ['Headline', () => run('edit_text_and_captions', {action:'add_motion_text', text:'YOUR HEADLINE', start:position})], ['Whoosh', () => run('edit_audio', {action:'add_sfx', sound:'whoosh', start:position})]];
  $('gfx').replaceChildren(...catalog.editor.quickLooks.map(id => el('button', {onclick:() => run('edit_layers', {action:'add_quick_look', quickLook:id, start:position})}, el('i'), names[id] || id)),
    ...extra.map(([label, action]) => el('button', {onclick:action}, el('i', {style:'background:var(--caps)'}), label)));
}

// ---------- transport and top bar ----------
$('play').onclick = () => {
  if (!summary) return;
  if (playing) { cancelAnimationFrame(playing); playing = 0; $('play').textContent = '▶ Play'; return; }
  let last = performance.now();
  if (position >= total() - .05) position = 0;
  $('play').textContent = '❚❚ Pause';
  const tick = now => { position += (now - last) / 1000; last = now; if (position >= total()) { position = total(); $('play').click(); } placePlayhead(); renderProgram(); if (playing) playing = requestAnimationFrame(tick); };
  playing = requestAnimationFrame(tick);
};
$('split').onclick = () => { const clip = summary?.clips.find(c => c.id === selected?.id); if (clip) run('edit_timeline', {action:'split', clipId:clip.id, at:position}); };
$('master').onchange = () => run('edit_audio', {action:'set_master', master:$('master').value});
$('grade-preset').onchange = () => { const value = $('grade-preset').value; $('grade-preset').value = ''; if (value) run('edit_clip_look', {clipId:selected?.kind === 'clip' ? selected.id : 'all', gradePreset:value}); };
$('undo').onclick = async () => {
  const previous = history.pop(); $('undo').disabled = !history.length;
  if (!previous) return;
  const result = await app.callServerTool({name:'inspect_project', arguments:{project:previous}});
  load(readResult(result)); logActivity('inspect_project', 'Undo · restored previous version'); status('Last change undone.');
};
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(file, null, 2)); status('Project copied. Open it in the editor: Graphics → Open project file.'); } catch { status('Copy was blocked here; use Export.', true); } };
$('export').onclick = async () => {
  const name = (project()?.name || 'project').replace(/[^a-z0-9-_ ]+/gi, '').trim().replace(/\s+/g, '-') + '.smv.json';
  try {
    const saved = await app.downloadFile({contents:[{type:'resource', resource:{uri:'file:///' + name, mimeType:'application/json', text:JSON.stringify(file, null, 2)}}]});
    if (!saved?.isError) return status(`Saved ${name}. Open it in the editor: Graphics → Open project file.`);
  } catch {}
  const link = el('a', {href:'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(file, null, 2)), download:name});
  document.body.append(link); link.click(); link.remove(); status(`Saved ${name}. Open it in the editor: Graphics → Open project file.`);
};
$('open').onclick = () => { const url = new URL('studio.html', import.meta.url).href; void app.openLink({url}).catch(() => window.open(url, '_blank', 'noopener,noreferrer')); };
const menuTools = {pool:'create_project', source:'edit_timeline', color:'edit_clip_look', captions:'edit_text_and_captions', loud:'edit_audio', feed:'apply_project_style'};
for (const button of document.querySelectorAll('#menu button')) button.onclick = () => {
  const tool = button.textContent === 'Clip' ? 'edit_person_tracking' : button.textContent === 'Edit' ? 'edit_timeline' : menuTools[button.dataset.focus];
  dock?.open(tool); $('dock').scrollIntoView({behavior:'smooth', block:'start'});
};
$('full').onclick = async () => {
  try { const {mode} = await app.requestDisplayMode({mode:document.body.dataset.mode === 'fullscreen' ? 'inline' : 'fullscreen'}); document.body.dataset.mode = mode; $('full').textContent = mode === 'fullscreen' ? '⤡ Exit fullscreen' : '⤢ Fullscreen'; }
  catch { status('This host has no fullscreen mode.', true); }
};
document.addEventListener('keydown', event => {
  if (event.target.closest('input,select,textarea') || !selected) return;
  if (event.key === 'Delete' || event.key === 'Backspace') {
    const item = findSelected(); if (!item) return;
    const call = {clip:['edit_timeline', {action:'remove', clipId:item.id}], title:['edit_text_and_captions', {action:'remove', titleId:item.id}], layer:['edit_layers', {action:'remove', layerId:item.id}], sound:['edit_audio', {action:'remove_sound', soundId:item.id}]}[selected.kind];
    run(...call);
  }
  if (event.key.toLowerCase() === 's' && selected.kind === 'clip') $('split').click();
  if (event.key === ' ') { event.preventDefault(); $('play').click(); }
});
new ResizeObserver(() => summary && placePlayhead()).observe($('tracks'));


// ---------- one prompt and QA ----------
let lastQa, lastEngineJob;
function renderQa(qa, engine) {
  if (!qa) return;
  lastQa = qa; if (engine) lastEngineJob = engine;
  const cls = {clean:'clean', 'needs review':'review', blocked:'blocked'}[qa.status];
  const rows = [el('div', {className:'head'}, el('span', {className:'badge ' + cls, textContent:qa.status.toUpperCase()}), el('b', {textContent:`${qa.score}/100`}),
    el('span', {style:'color:var(--dim)', textContent:`${qa.framesChecked} frames · ${qa.passes.length} pass${qa.passes.length === 1 ? '' : 'es'} · ${qa.fixed.length} fixed`})),
    el('div', {className:'checks'}, ...qa.checks.map(check => el('span', {className:check.passed ? 'ok' : 'bad', textContent:(check.passed ? '✓ ' : '✕ ') + check.label})))];
  for (const issue of qa.remaining) rows.push(el('div', {className:'issue'}, el('span', {textContent:issue.timecode}), el('b', {textContent:`${issue.severity}: ${issue.message}`})));
  const fixedByCheck = {};
  for (const item of qa.fixed) fixedByCheck[item.check] = (fixedByCheck[item.check] || 0) + 1;
  for (const [check, count] of Object.entries(fixedByCheck)) rows.push(el('div', {className:'issue fixed'}, el('span', {textContent:'fixed'}), el('span', {textContent:`${check.replace(/_/g, ' ')} × ${count}`})));
  if (engine) rows.push(el('div', {className:'issue'}, el('span', {textContent:'engine'}), el('span', {textContent:`motion-engine ${engine.preset} · ${(engine.effects || []).length} effects${engine.grade ? ' · ' + engine.grade : ''} · ${engine.aspectRatios.join(', ')} · job ${engine.id}`})));
  if (qa.rendered) rows.push(el('div', {className:'issue' + (qa.rendered.ok ? ' fixed' : '')}, el('span', {textContent:'render'}), el('span', {textContent:`${qa.rendered.output || ''}${qa.rendered.sheet ? ' · contact sheet ' + qa.rendered.sheet : ''}`})));
  $('qa').replaceChildren(...rows);
  for (const issue of qa.remaining) if (issue.at !== undefined) { position = Math.min(total(), issue.at); placePlayhead?.(); break; }
}
$('make').onclick = async () => {
  const prompt = $('prompt').value.trim();
  if (prompt.length < 3) return status('Type what you want first.', true);
  const onsets = $('prompt-beats').value.split(/[\s,]+/).map(Number).filter(Number.isFinite);
  const args = {prompt, ...(file ? {project:file} : {}), ...($('prompt-script').value.trim() ? {script:$('prompt-script').value.trim()} : {}), ...(onsets.length ? {onsets} : {})};
  status('working · make_video_from_prompt'); $('make').disabled = true;
  try {
    const result = await app.callServerTool({name:'make_video_from_prompt', arguments:args});
    if (result?.isError) throw new Error(result.content?.[0]?.text || 'The tool failed.');
    const data = readResult(result);
    applyResult(data, 'make_video_from_prompt');
    for (const step of data.steps || []) logActivity(stepTool(step.panel), `${step.panel}: ${step.skipped ? 'skipped · ' + step.skipped : step.result}`);
    renderQa(data.qa, data.engineJob);
  } catch (error) { status(error.message || String(error), true); }
  finally { $('make').disabled = false; }
};
$('qa-run').onclick = async () => {
  if (!file) return;
  status('working · qa_project');
  try {
    const result = await app.callServerTool({name:'qa_project', arguments:{project:file}});
    if (result?.isError) throw new Error(result.content?.[0]?.text || 'The tool failed.');
    const data = readResult(result); applyResult(data, 'qa_project'); renderQa(data.qa);
  } catch (error) { status(error.message || String(error), true); }
};
// Render in the motion engine (local MCP only) and show the measured beat sync and loudness; elsewhere show the job to run.
// Motion templates (list_style_catalog → motionTemplates): one card per theme; the pick goes to render_with_motion_engine.
let pickedTemplate = null;
function renderMotionTemplates(list = []) {
  const box = $('mtpl-cards'); if (!box) return;
  const cards = [];
  for (const template of list) for (const theme of template.themes) {
    const on = pickedTemplate?.template === template.id && pickedTemplate?.theme === theme.id;
    const pick = () => { pickedTemplate = on ? null : {template:template.id, theme:theme.id, name:`${template.name} · ${theme.name}`}; renderMotionTemplates(list);
      status(pickedTemplate ? `template · ${pickedTemplate.name}: give the footage path and press Render & verify` : 'template cleared'); };
    // a div, not a button: the studio decorates every button with an icon and a flex layout
    cards.push(el('div', {role:'button', tabIndex:0, ariaPressed:String(on), onkeydown:event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(); } }, className:'mtpl-card' + (on ? ' on' : ''), title:`${template.summary}\n\nSkill: ${template.skill}\nReference: ${theme.reference}`,
      onclick:pick},
      el('span', {className:'mtpl-sw'}, ...theme.swatches.map(color => el('i', {style:`background:${color}`}))),
      el('b', {textContent:`${template.name} · ${theme.name}`}), el('small', {textContent:theme.description})));
  }
  box.replaceChildren(...cards);
  $('mtpl-picked').textContent = pickedTemplate ? `picked: ${pickedTemplate.name}` : 'none picked: the engine chooses a style';
}
// ---------- skills: "/" menu ----------
// Every skill by name (list_skills); typing "/tier" filters, Enter or a click adds the highlighted one at the
// playhead (or "at 2.5s" typed after it). Engine skills render in the motion engine with their own sounds;
// editor skills run their editor tool on the selected clip.
let skills = [], skillPick = 0;
const skillQuery = () => { const raw = $('skill-q').value.trim(); const at = raw.match(/\bat\s+(\d+(?:\.\d+)?)\s*s?\b/i); return {q:raw.replace(/\bat\s+\d+(?:\.\d+)?\s*s?\b/i, '').trim(), at:at ? Number(at[1]) : null}; };
function skillMatches() {
  const {q} = skillQuery(), words = q.toLowerCase().replace(/^\//, '').split(/[\s-]+/).filter(Boolean);
  if (!q) return [];
  return skills.filter(item => words.every(word => `${item.slash} ${item.label} ${item.group}`.toLowerCase().includes(word))).slice(0, 40);
}
function renderSkills() {
  const list = skillMatches(), box = $('skill-list');
  skillPick = Math.min(skillPick, Math.max(0, list.length - 1));
  box.replaceChildren(...list.map((item, index) => el('div', {role:'option', ariaSelected:String(index === skillPick), className:'skill-row' + (index === skillPick ? ' on' : ''),
    title:`${item.desc || ''}${item.params ? `\nparams: ${item.params}` : ''}${item.sounds?.length ? `\nsounds: ${item.sounds.join('; ')}` : ''}`,
    onclick:() => { skillPick = index; addSkill(); }},
    el('b', {textContent:item.slash}), el('span', {}, item.label, el('small', {textContent:item.desc ? ' · ' + item.desc : ''})), el('em', {textContent:item.runs === 'engine' ? 'engine' : item.group}))));
  $('skill-add').disabled = !list.length || !file;
  const on = summary?.effectSkills || [];
  $('skill-on').replaceChildren(...on.map(item => el('div', {role:'button', tabIndex:0, className:'pill on', title:'Remove', textContent:`/${item.effect} ${item.at}s ✕`,
    onclick:() => run('apply_skill', {skill:item.effect, remove:item.id})})));
}
async function addSkill() {
  const item = skillMatches()[skillPick];
  if (!item || !file) return;
  const {at} = skillQuery(), when = at ?? Math.round(position * 100) / 100;
  await run('apply_skill', {skill:item.slash, ...(item.runs === 'engine' ? {at:when} : {start:when, ...(selected?.kind === 'clip' ? {clipId:selected.id} : {})})});
  $('skill-q').value = ''; renderSkills();
}
$('skill-q').oninput = () => { skillPick = 0; renderSkills(); };
$('skill-q').onkeydown = event => {
  const n = skillMatches().length;
  if (event.key === 'ArrowDown' && n) { event.preventDefault(); skillPick = (skillPick + 1) % n; renderSkills(); }
  else if (event.key === 'ArrowUp' && n) { event.preventDefault(); skillPick = (skillPick - 1 + n) % n; renderSkills(); }
  else if (event.key === 'Enter') { event.preventDefault(); addSkill(); }
  else if (event.key === 'Escape') { $('skill-q').value = ''; renderSkills(); }
};
$('skill-add').onclick = addSkill;
function loadSkills(list = []) { skills = list; $('skills-count').textContent = `${list.length} skills · type / to search`; renderSkills(); }

$('engine-render').onclick = async () => {
  if (!file) return;
  const video = $('engine-video').value.trim();
  const args = {project:file, ...(video ? {media:[{assetId:'footage', path:video, kind:'video'}]} : {}), ...(pickedTemplate ? {template:pickedTemplate.template, theme:pickedTemplate.theme} : {})};
  status('working · render_with_motion_engine (analyse, render, measure: this takes a few minutes)'); $('engine-render').disabled = true;
  try {
    const result = await app.callServerTool({name:'render_with_motion_engine', arguments:args});
    if (result?.isError) {
      const text = result.content?.[0]?.text || '';
      if (/not found|unknown tool/i.test(text) && lastEngineJob) { renderQa(lastQa, lastEngineJob); return status(`The motion engine runs on your Mac only. Job ${lastEngineJob.id}: cd motion-engine && npm run build-job -- --job=${lastEngineJob.id}`, true); }
      throw new Error(text || 'The tool failed.');
    }
    const data = readResult(result); applyResult(data, 'render_with_motion_engine'); renderQa(data.qa, data.engineJob);
    if (data.rendered) logActivity('render_with_motion_engine', `Rendered ${data.outputs.join(', ')}`);
  } catch (error) { status(error.message || String(error), true); }
  finally { $('engine-render').disabled = false; }
};
const stepTool = panel => /caption|title|subtitle/i.test(panel) ? 'edit_text_and_captions' : /audio|beat/i.test(panel) ? 'edit_audio' : /person/i.test(panel) ? 'edit_person_tracking'
  : /color/i.test(panel) ? 'edit_clip_look' : /graphic/i.test(panel) ? 'edit_layers' : /timeline|media/i.test(panel) ? 'edit_timeline' : 'apply_project_style';
Object.assign(area, {make_video_from_prompt:['accent', 'agent'], qa_project:['ok', 'qa'], render_with_motion_engine:['accent', 'render']});

// ---------- host wiring ----------
let pending;
app.ontoolresult = result => {
  if (result?.isError) return status(result.content?.[0]?.text || 'The tool failed.', true);
  const data = readResult(result);
  if (data?.format !== 'style-my-video-tool-result') return;
  if (!catalog) { pending = data; return; }
  load(data); logActivity(data.tool, data.message);
  if (data.qa) renderQa(data.qa, data.engineJob);
  if (dock?.current() === 'create_project') dock.open('edit_timeline');
};
app.onhostcontextchanged = context => { if (context?.theme) document.documentElement.dataset.theme = context.theme; };
app.onteardown = async () => {clearInterval(demoRefresh);stopButtonIcons();unmountPresetGallery($('project-effect-gallery'));unmountPresetGallery($('project-grade-gallery'));for(const id of ['project-person-gallery','project-motion-gallery','project-template-gallery','project-text-gallery'])unmountPresetGallery($(id));return {};};

const demoRefresh=setInterval(()=>{if(file&&!playing&&!demoCanvas.hidden)renderProgram();},500);
await app.connect();
try { catalog = readResult(await app.callServerTool({name:'list_style_catalog', arguments:{category:'all'}})); renderGfx(); shell.loadDevices(catalog.editor.deviceActions); shell.loadSounds(catalog.soundEffects, async id=>{try{const audio=new AudioContext();await audio.resume();const source=audio.createBufferSource();source.buffer=soundBuffer(audio,id);source.connect(audio.destination);source.onended=()=>audio.close();source.start();}catch(e){status(e.message,true)}},id=>run('edit_audio',{action:'add_sfx',sound:id,start:position})); for(const item of catalog.colorGrades||[])$('grade-preset').append(new Option(item.name,item.id)); renderMotionTemplates(catalog.motionTemplates); loadSkills(catalog.skills); }
catch (error) { status('Could not load the style lists: ' + (error.message || error), true); }
dock = installDock({app, el, readResult, apply:applyResult, log:logActivity, status,
  state:{file:() => file, summary:() => summary, selected:() => selected, position:() => position, catalog:() => catalog}});
try { await dock.load(); } catch (error) { status('Could not load the tool list: ' + (error.message || error), true); }
if (pending) { load(pending); logActivity(pending.tool, pending.message); if (pending.qa) renderQa(pending.qa, pending.engineJob); pending = undefined; }
if (file) dock.open('edit_timeline');
