import {paintHeadHalo} from './halo.js';
import {editLooks,frameLooks,frameTransitions,planAutoCut,paintFrame,paintFrameTransition} from './autocut.js';
import {loadHeadTracker,trackHead,clipFrame,captionStyles,captionAnimation,clamp} from './tracking.js';
import {effects,paintEffect} from './effects.js';
import {loadPersonModel,personLayer,drawPersonCircle,drawPersonOutline} from './person.js';
import {editorialSequence,motionStyles,soundStyles,soundCue,soundBuffer,paintEditorial,motionUsesPlate,motionPunch} from './motion.js';

const $ = id => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const pixels = 50;
const sample = [
  {id:'cliffs', name:'Emerald cliffs', url:'/media/cliffs.jpg', duration:5, kind:'image'},
  {id:'island', name:'Headland', url:'/media/island.jpg', duration:5, kind:'image'},
  {id:'ocean', name:'Atlantic swell', url:'/media/ocean.jpg', duration:5, kind:'image'},
];
let project = {
  name:'Edge of the Atlantic', ratio:'16:9',
  clips:sample.map((asset, index) => ({id:asset.id, asset:asset.id, start:index * 5, length:5, offset:0})),
  titles:[{id:'opening', text:'EDGE OF THE ATLANTIC', start:.25, length:4, color:'#ffffff'}],
};
const assets = new Map(sample.map(asset => [asset.id, asset]));
const sources = new Map();
const history = [];
let db, previousCut, position = 0, selected = 'cliffs', origin, animation, exporting = false;
let audioContext, audioOutput, audioMaster, activeVideo;
const scheduledSounds = new Set();
const voiceRoutes=new WeakMap();
const sounds = () => project.sounds || [];
let personReady = false, trackingError = false;
const backgroundPlate = document.createElement('canvas');
const cameraPlate = document.createElement('canvas');
let headReady=false, headError=false, headLoading, previewCrop, previewFrame, pickMode;
function prepareHead() {
  headLoading ||= loadHeadTracker().then(()=>{headReady=true;headError=false;}).catch(error=>{
    headLoading=undefined;headError=true;throw error;
  });
  return headLoading;
}
const tracked = clip => clip?.person === true || clip?.effect === 'doodle';
function preparePerson() {
  return loadPersonModel().then(() => { personReady = true; }).catch(error => { trackingError = true; throw error; });
}
const total = () => Math.max(0, ...[...project.clips, ...project.titles, ...sounds()].map(item => item.start + item.length));
const timecode = time => [Math.floor(time / 60), (time % 60).toFixed(2)].map((part, i) => String(part).padStart(i ? 5 : 2,'0')).join(':');
const report = message => { $('status').textContent = message; };

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('reelcraft', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('studio');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function stored(mode, operation) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('studio',mode);
    const request = operation(transaction.objectStore('studio'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}
async function save() {
  if (!db) return;
  try {
    await stored('readwrite', store => store.put(project, 'project'));
    $('save').textContent = 'Saved on this device';
  } catch { $('save').textContent = 'Save failed'; }
}
function change(edit) {
  if (exporting) return;
  history.push(structuredClone(project));
  if (history.length > 50) history.shift();
  edit();
  refresh();
  void save();
}
function load(asset) {
  const node = document.createElement(asset.kind === 'video' ? 'video' : 'img');
  const ready = new Promise((resolve, reject) => {
    node.addEventListener(asset.kind === 'video' ? 'loadeddata' : 'load', resolve, {once:true});
    node.addEventListener('error', () => reject(new Error('Could not open ' + asset.name)), {once:true});
  });
  node.src = asset.url;
  if (asset.kind === 'video') {
    node.preload = 'auto';
    node.playsInline = true;
    node.muted = true;
    node.onseeked = () => { if (!animation) draw(); };
  }
  sources.set(asset.id, node);
  return ready;
}
function setActiveVideo(video) {
  if (activeVideo === video) return;
  activeVideo?.pause();
  activeVideo = video;
}
function audio() {
  if (!audioContext) {
    audioContext = new AudioContext();
    audioOutput = audioContext.createMediaStreamDestination();
    audioMaster=audioContext.createDynamicsCompressor();
    audioMaster.threshold.value=-12;audioMaster.knee.value=16;audioMaster.ratio.value=3;
    audioMaster.attack.value=.005;audioMaster.release.value=.16;
    audioMaster.connect(audioOutput);
    audioMaster.connect(audioContext.destination);
  }
  return audioContext.resume();
}
function routeAudio(video,muted) {
  let route=voiceRoutes.get(video);
  if(!route){
    const source=audioContext.createMediaElementSource(video);
    const gain=audioContext.createGain();
    source.connect(gain);gain.connect(audioMaster);
    route={source,gain,muted:undefined};
    voiceRoutes.set(video,route);
    video.muted=false;
  }
  if(route.muted!==muted){
    route.muted=muted;
    route.gain.gain.setTargetAtTime(muted?0:1,audioContext.currentTime,.01);
  }
}
function syncSounds() {
  for (const source of scheduledSounds) {
    source.stop();
    source.disconnect();
  }
  scheduledSounds.clear();
  if (!animation || audioContext?.state !== 'running') return;
  const now=audioContext.currentTime;
  for (const cue of sounds()) {
    if (cue.start+cue.length<=position) continue;
    const source=audioContext.createBufferSource(), gain=audioContext.createGain();
    source.buffer=soundBuffer(audioContext,cue.sound);
    const skip=Math.max(0,position-cue.start);
    const remaining=Math.min(cue.length,source.buffer.duration)-skip;
    if (remaining<=0) continue;
    gain.gain.value=cue.gain;
    source.connect(gain);
    gain.connect(audioMaster);
    scheduledSounds.add(source);
    source.onended=()=>{
      scheduledSounds.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(now+Math.max(0,cue.start-position),skip,remaining);
  }
}
function draw() {
  const {width:w, height:h} = canvas;
  ctx.fillStyle = '#090a0d';
  ctx.fillRect(0,0,w,h);
  const motion = project.titles.find(cue=>cue.motion && position>=cue.start && position<cue.start+cue.length);
  const clipIndex = project.clips.findIndex(item => position >= item.start && position < item.start + item.length);
  const clip = project.clips[clipIndex];
  const asset = clip && assets.get(clip.asset);
  const source = asset && sources.get(asset.id);
  const video = asset?.kind === 'video' ? source : undefined;
  setActiveVideo(video);
  if (video?.readyState >= 2) {
    const target = clip.offset + position - clip.start;
    if (Math.abs(video.currentTime - target) > (animation ? .3 : .025)) video.currentTime = target;
    if (animation && audioContext?.state === 'running') routeAudio(video,Boolean(clip.muteSource));
    if (animation && video.paused) {
      void video.play().catch(() => {});
    }
  }
  const sw = source?.videoWidth || source?.naturalWidth;
  const sh = source?.videoHeight || source?.naturalHeight;
  const punch=motion ? motionPunch(motion.motion) : 1;
  const active=project.titles.filter(cue=>position>=cue.start&&position<cue.start+cue.length);
  const haloCue=active.reduce((latest,cue)=>{
    if(!cue.caption || (cue.captionStyle || clip?.captionStyle)!=='halo')return latest;
    return !latest || cue.start>=latest.start ? cue : latest;
  },null);
  const haloWanted=Boolean(haloCue);
  const frameCue=project.titles.find(cue=>cue.frame && position>=cue.start && position<cue.start+cue.length);
  let layers,headPoint;
  previewCrop=undefined;previewFrame=undefined;
  if (sw && sh && (!video || video.readyState >= 2)) {
    const mode=clip.headMode;
    const following=haloWanted || (mode && mode!=='off');
    if (following && !headReady && !headError && !headLoading) {
      void prepareHead().then(draw).catch(()=>report('Head tracker could not load.'));
    }
    const sourceTime=video ? video.currentTime : 0;
    let face;
    if (following && headReady) {
      try {face=trackHead(source,clip,sourceTime,Boolean(animation));}
      catch {if(!headError) report('Head tracking could not read this frame.');headError=true;}
    }
    const zoom = video ? punch : 1.03 + .10 * (clip.offset + position - clip.start) / asset.duration;
    const lock=mode==='camera'||mode==='both';
    const lockZoom=(clip.headZoom ?? 1.35);
    const crop=clipFrame(w,h,sw,sh,lock && face ? Math.max(zoom,lockZoom) : zoom,face,
      lock ? (clip.headAnchor || {x:.5,y:.39}) : undefined);
    previewCrop=crop;
    if(face) headPoint={x:crop.x+face.x*crop.w,y:crop.y+face.y*crop.h,height:face.height*crop.h};
    const indicator=$('head-status');
    if(indicator && clip.id===selected) {
      const destination=clip.headAnchor || {x:.5,y:.39};
      const pinned=face && (!lock || Math.hypot(headPoint.x/w-destination.x,headPoint.y/h-destination.y)<.022);
      const status=face?(pinned?'Head tracked':'Head tracked · crop limit'):headError?'Tracker unavailable':!headReady?'Loading head tracker…':'Searching for a face…';
      if(indicator.textContent!==status) indicator.textContent=status;
    }
    if (tracked(clip) || haloWanted) {
      if (!personReady && !trackingError) void preparePerson().then(draw).catch(()=>report('Person detection could not load.'));
      if (personReady && !trackingError) {
        try { layers = personLayer(source,w,h,sourceTime,crop); }
        catch { trackingError=true; report('Person detection could not process this frame.'); }
      }
      if(haloWanted && !headPoint && layers){
        const [left,top,right,bottom]=layers.bounds;
        const height=(bottom-top)*h;
        if(height>h*.17)headPoint={x:(left+right)*w/2,y:top*h+height*.13,height:height*.24};
      }
    }
    const previous = project.clips[clipIndex - 1];
    const background = assets.get(clip.effectBackground);
    const backgroundSource = background?.kind === 'image' ? sources.get(background.id) : null;
    const backdrop = layers && clip.personBackdrop;
    const backgroundImage = backdrop && sources.get(backdrop);
    let plate = backgroundImage?.naturalWidth ? backgroundImage : source;
    if (backdrop === 'studio' || backdrop === 'black') {
      if (backgroundPlate.width !== w || backgroundPlate.height !== h || backgroundPlate.dataset.style !== backdrop) {
        backgroundPlate.width=w;
        backgroundPlate.height=h;
        const backgroundContext=backgroundPlate.getContext('2d');
        const gradient=backgroundContext.createLinearGradient(0,0,w,h);
        gradient.addColorStop(0,backdrop === 'black' ? '#090a0d' : '#171a2c');
        gradient.addColorStop(1,backdrop === 'black' ? '#090a0d' : '#4b2761');
        backgroundContext.fillStyle=gradient;
        backgroundContext.fillRect(0,0,w,h);
        backgroundPlate.dataset.style=backdrop;
      }
      plate=backgroundPlate;
    }
    let effectPlate=plate;
    if (plate===source && lock && face && clip.effect) {
      if(cameraPlate.width!==w || cameraPlate.height!==h){cameraPlate.width=w;cameraPlate.height=h;}
      cameraPlate.getContext('2d').drawImage(source,crop.x,crop.y,crop.w,crop.h);
      effectPlate=cameraPlate;
    }
    const painted = (!layers || clip.effect !== 'doodle') && paintEffect(ctx,effectPlate,{
      id:clip.effect, copy:clip.effectText, secondary:backgroundSource?.naturalWidth ? backgroundSource : null,
      elapsed:position-clip.start, length:clip.length, baseZoom:zoom,
      incoming:previous?.effect === 'through' && Math.abs(clip.start - previous.start - previous.length) < .001,
      outgoing:true,
    });
    if (!painted) {
      const frame=plate===source ? crop : clipFrame(w,h,plate.naturalWidth || plate.width,plate.naturalHeight || plate.height);
      ctx.drawImage(plate,frame.x,frame.y,frame.w,frame.h);
    }
    if (layers && (clip.personCircle || clip.effect === 'doodle')) {
      drawPersonCircle(ctx,layers.bounds,position-clip.start,clip.effect === 'doodle');
    }
    if (layers && clip.effect === 'doodle') {
      drawPersonOutline(ctx,layers.subject,position-clip.start);
    }
  }
  const media = Boolean(sw && sh && (!video || video.readyState >= 2));
  if (motion && motionUsesPlate(motion.motion)) layers=undefined;
  const motionOptions={hasSubject:Boolean(layers),hasMedia:media,photos:sample.map(asset=>sources.get(asset.id)).filter(Boolean)};
  if (motion) paintEditorial(ctx,motion,position,motionOptions);
  const matteTop=layers && (haloWanted || clip.personText!=='front');
  if (layers && !matteTop) ctx.drawImage(layers.subject,0,0);
  const foregroundHalos=[];
  for (const [index, title] of active.filter(title=>!title.motion&&!title.frame).entries()) {
    if (title.caption) {
      const elapsed=position-title.start;
      const style=title.captionStyle || clip?.captionStyle || 'karaoke';
      const timed=title.words || title.text.split(/\s+/).map((text,index,words)=>({text,start:title.length*index/words.length}));
      const last=timed.findLastIndex(word=>word.start<=elapsed);
      const groupStart=Math.floor(Math.max(0,last)/5)*5;
      const current=timed.slice(groupStart,last+1);
      if(style==='halo' && title!==haloCue)continue;
      if(style==='halo' && headPoint){
        const halo={head:headPoint,words:current,elapsed,accent:title.accent || '#83eaff',settings:clip?.halo};
        paintHeadHalo(ctx,{...halo,front:false});
        foregroundHalos.push(halo);
        continue;
      }
      const behind=layers && clip.personText!=='front';
      const size=Math.round(Math.min(w,h)*(title.captionLook==='walk'?.081:behind?.083:.062));
      const wordProgress=last<0?0:clamp((elapsed-timed[last].start)/.17,0,1);
      const phase=clamp(elapsed/(style==='scroll'?title.length:.32),0,1);
      const fx=captionAnimation(style,elapsed,phase,size,title.length,wordProgress);
      const following=headPoint && ['captions','both'].includes(clip?.headMode);
      const above=clip?.captionSide==='above';
      const anchorY=following ? headPoint.y+(above?-1:1)*(headPoint.height*.61+size*.7)
        : h*(behind ? Math.min(.38,Math.max(.18,layers.bounds[1]+.09)) : .82);
      ctx.save();
      ctx.font='850 '+size+'px system-ui';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.lineWidth=size*.17;ctx.strokeStyle='#101015';
      let text=current.map(word=>word.text).join(' ');
      if(style==='type' && last>=0){
        const typed=Array.from(timed[last].text);
        text=current.slice(0,-1).map(word=>word.text).concat(typed.slice(0,Math.ceil(typed.length*wordProgress)).join('')).join(' ');
      }
      const max=w*(following?.76:.88);
      const width=ctx.measureText(text).width;
      const fit=Math.min(1,max/Math.max(1,width));
      const margin=Math.min(w*.44,width*fit*.5)+w*.025;
      const x=clamp((following ? headPoint.x : w/2)+(fx.x||0),margin,w-margin);
      const y=clamp(anchorY+(fx.y||0),size*.75,h-size*.75);
      ctx.translate(x,y);
      if(title.captionLook==='neon'){ctx.shadowColor='#69d9ff';ctx.shadowBlur=size*.22;}
      if(title.captionLook==='walk' && last>=0){
        const keyword=timed[last].text;
        const prior=current.slice(0,-1).map(word=>word.text).join(' ');
        ctx.globalAlpha=clamp(fx.alpha??1,0,1);
        ctx.strokeText(keyword,0,size*.35,max);
        ctx.fillStyle=title.accent||'#92efff';ctx.fillText(keyword,0,size*.35,max);
        ctx.font='650 '+Math.round(size*.54)+'px system-ui';ctx.lineWidth=size*.095;
        ctx.strokeText(prior,0,-size*.49,max);ctx.fillStyle='#fff';ctx.fillText(prior,0,-size*.49,max);
        ctx.restore();
        continue;
      }
      if(fx.scale)ctx.scale(fx.scale,fx.scale);
      ctx.globalAlpha=clamp(fx.alpha??1,0,1);
      ctx.strokeText(text,0,0,max);
      ctx.fillStyle=title.color||'#fff';
      ctx.fillText(text,0,0,max);
      if((fx.highlight||title.accent) && last>=0){
        const label=timed[last].text;
        const wordWidth=ctx.measureText(label).width;
        ctx.fillStyle=title.accent||'#deff61';
        ctx.fillText(label,fit*(width-wordWidth)/2,0,Math.max(1,wordWidth*fit));
      }
      ctx.restore();
      continue;
    }
    const size = Math.round(Math.min(w,h) * .082);
    const fade = Math.min(1, (position - title.start) / .3, (title.start + title.length - position) / .3);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = title.color;
    ctx.font = '800 ' + size + 'px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#000c';
    ctx.shadowBlur = 20;
    ctx.fillText(title.text,w/2,h * .72 + index * size * 1.15,w * .87);
    ctx.restore();
  }
  if (matteTop) ctx.drawImage(layers.subject,0,0);
  for(const halo of foregroundHalos)paintHeadHalo(ctx,{...halo,front:true});
  if (motion) paintEditorial(ctx,motion,position,{...motionOptions,front:true});
  const frameStyle=clip?.frameStyle || frameCue?.frame;
  if(frameStyle && frameStyle!=='full'){
    previewFrame=paintFrame(ctx,frameStyle,position,frameCue?.start??clip?.start??0,sources.get(clip?.frameBackground));
    if(headPoint && previewFrame){
      headPoint={x:previewFrame.x+headPoint.x/w*previewFrame.w,y:previewFrame.y+headPoint.y/h*previewFrame.h};
    }
  }
  if(!clip?.frameStyle && frameCue) paintFrameTransition(ctx,frameCue,position);
  if(pickMode && !exporting && headPoint){
    ctx.save();ctx.strokeStyle='#deff61';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(headPoint.x,headPoint.y,18,0,Math.PI*2);ctx.stroke();ctx.restore();
  }
  $('head').style.left = (position * pixels) + 'px';
  $('time').textContent = timecode(position);
}
function stop() {
  if (animation) cancelAnimationFrame(animation);
  animation = undefined;
  syncSounds();
  activeVideo?.pause();
  $('play').textContent = '▶';
  $('play').setAttribute('aria-label','Play');
}
function seek(time) {
  position = Math.min(Math.max(0,time), Math.max(0,total() - .001));
  if (animation) {origin = performance.now() - position * 1000; syncSounds();}
  draw();
}
function start(onEnd) {
  if (position >= total() - .02) position = 0;
  origin = performance.now() - position * 1000;
  $('play').textContent = '❚❚';
  $('play').setAttribute('aria-label','Pause');
  const frame = now => {
    const elapsed = (now - origin) / 1000;
    if (elapsed < total()) {
      position = Math.max(0,elapsed);
      draw();
      animation = requestAnimationFrame(frame);
    } else {
      stop();
      seek(total());
      onEnd?.();
    }
  };
  animation = requestAnimationFrame(frame);
  syncSounds();
  draw();
}
function tab(name) {
  const group = ['media','titles','motion','autocut'].includes(name) ? ['media','titles','motion','autocut'] : ['generate','edit','effects','person'];
  for (const item of group) {
    $(item).hidden = item !== name;
    const button = document.querySelector('[data-tab="' + item + '"]');
    button.classList.toggle('current', item === name);
    button.setAttribute('aria-pressed',String(item === name));
  }
}
function renderAssets() {
  $('assets').replaceChildren();
  for (const asset of assets.values()) {
    const button = document.createElement('button');
    button.className = 'asset';
    button.title = 'Append ' + asset.name + ' to timeline';
    const preview = document.createElement(asset.kind === 'video' ? 'video' : 'img');
    preview.src = asset.url;
    preview.setAttribute('aria-hidden','true');
    const label = document.createElement('span');
    label.textContent = asset.name + ' ＋';
    button.append(preview,label);
    button.onclick = () => append(asset);
    $('assets').append(button);
  }
}
function append(asset) {
  const start = Math.max(0,...project.clips.map(clip => clip.start + clip.length));
  change(() => {
    selected = crypto.randomUUID();
    project.clips.push({id:selected, asset:asset.id, start, length:asset.duration, offset:0});
    position = start;
  });
}
function renderTrack(id, items) {
  const track = $(id);
  track.replaceChildren();
  for (const item of items) {
    const asset = assets.get(item.asset);
    const segment = document.createElement('button');
    segment.className = 'segment' + (id === 'person-track' ? ' person' : item.sound ? ' sound' : item.motion || item.frame ? ' motion' : asset ? '' : ' title') + (item.id === selected ? ' selected' : '');
    segment.textContent = id === 'person-track' ? 'Person matte' : item.sound
      ? soundStyles.find(([kind])=>kind===item.sound)?.[1] : asset?.name ?? item.text?.replaceAll('|',' / ') ?? 'Unavailable media';
    segment.title=segment.textContent || '';
    segment.style.left = item.start * pixels + 'px';
    segment.style.width = Math.max(item.sound ? 12 : 4,item.length * pixels) + 'px';
    if (id !== 'person-track' && asset?.kind === 'image' && sample.includes(asset)) segment.style.backgroundImage = 'linear-gradient(#0005,#0009),url(' + asset.url + ')';
    segment.onclick = () => {
      if (exporting) return;
      selected = item.id;
      seek(item.start);
      refresh();
      if (id === 'person-track') tab('person');
      else if (!asset || ($('effects').hidden && $('person').hidden)) tab('edit');
    };
    track.append(segment);
  }
}
function inspect() {
  const clip = project.clips.find(item => selected === item.id);
  const title = project.titles.find(item => selected === item.id);
  const sound = sounds().find(item=>item.id===selected);
  const item = clip ?? title ?? sound;
  const container = $('properties');
  container.replaceChildren();
  container.className = 'fields';
  if (!item) {
    container.textContent = 'Select a clip, title, or sound on the timeline.';
    return;
  }
  const field = (label,type,value,apply,limits={}) => {
    const wrapper = document.createElement('label');
    const input = document.createElement('input');
    input.type = type;
    input.value = value;
    Object.assign(input,limits);
    wrapper.append(label,input);
    container.append(wrapper);
    input.onchange = () => {
      if (input.checkValidity() && input.value !== '') change(() => apply(type === 'number' ? input.valueAsNumber : input.value));
      else input.reportValidity();
    };
  };
  if (title) {
    field(title.motion ? 'Motion text · use | between lines' : 'Title text','text',title.text,value => { title.text = value; delete title.words; },{maxLength:100,required:true});
    field('Color','color',title.color,value => { title.color = value; });
    if(title.frame){
      addSelect(container,'Frame design',title.frame,frameLooks,value=>{title.frame=value;title.text=frameLooks.find(([id])=>id===value)[1];});
      addSelect(container,'Frame transition',title.transition||'cut',frameTransitions,value=>{title.transition=value;});
    }
    if(title.caption) addSelect(container,'Caption animation',title.captionStyle || '',
      [['','Use clip setting'],...captionStyles],value=>{title.captionStyle=value;});
  }
  if (title?.motion) {
    const label=document.createElement('label');
    const select=document.createElement('select');
    for (const [value,name] of motionStyles) select.append(new Option(name,value));
    select.value=title.motion;
    select.onchange=()=>change(()=>{title.motion=select.value;});
    label.append('Motion style',select);
    container.append(label);
  }
  if (sound) {
    field('Gain','number',sound.gain,value=>{sound.gain=value;syncSounds();},{min:0,max:1,step:.01,required:true});
    const preview=document.createElement('button');preview.textContent='Preview sound';
    preview.onclick=async()=>{
      try{
        await audio();
        const source=audioContext.createBufferSource(), gain=audioContext.createGain();
        source.buffer=soundBuffer(audioContext,sound.sound);gain.gain.value=sound.gain;
        source.connect(gain);gain.connect(audioContext.destination);
        source.onended=()=>{source.disconnect();gain.disconnect();};
        source.start(0,0,Math.min(sound.length,source.buffer.duration));
        report('Sound preview played.');
      }catch{report('Sound preview was blocked by the browser.');}
    };
    container.append(preview);
  }
  if (title || sound) field('Start (seconds)','number',item.start,value => { item.start = value; },{min:0,max:300,step:'any',required:true});
  field('Duration (seconds)','number',item.length,value => {
    item.length = value;
    if (clip) ripple();
  },{min:.1,max:clip ? Math.max(.1,(assets.get(clip.asset)?.duration ?? item.length) - clip.offset) : 60,step:'any',required:true});
  if (clip) field('Source in (seconds)','number',clip.offset,value => { clip.offset = value; },{min:0,max:Math.max(0,(assets.get(clip.asset)?.duration ?? clip.length)-clip.length),step:'any',required:true});
  if (clip) {
    const index = project.clips.indexOf(clip);
    for (const [label, direction] of [['Move earlier',-1],['Move later',1]]) {
      const neighbor = index + direction;
      const button = document.createElement('button');
      button.textContent = label;
      button.disabled = neighbor < 0 || neighbor >= project.clips.length;
      button.onclick = () => change(() => {
        project.clips.splice(index,1);
        project.clips.splice(neighbor,0,clip);
        ripple();
        position = clip.start;
      });
      container.append(button);
    }
  }
}
function renderEffects() {
  const clip = project.clips.find(item => item.id === selected);
  const controls = $('effect-controls');
  const list = $('effect-list');
  controls.replaceChildren();
  list.replaceChildren();
  if (!clip) {
    controls.textContent = 'Select a video or image clip in the timeline.';
    return;
  }
  const active = effects.find(effect => effect.id === clip.effect);
  if (active) {
    const details = document.createElement('p');
    details.textContent = active.description;
    controls.append(details);
  }
  if (active?.defaultText) {
    const label = document.createElement('label');
    const field = document.createElement('input');
    field.value = clip.effectText || '';
    field.placeholder = active.defaultText;
    field.maxLength = 140;
    field.onchange = () => change(() => {clip.effectText = field.value;});
    label.append('Effect text',field);
    controls.append(label);
  }
  if (['green','paper'].includes(active?.id)) {
    const label = document.createElement('label');
    const selector = document.createElement('select');
    selector.append(new Option('Preset background',''));
    for (const asset of assets.values()) if (asset.kind === 'image') selector.append(new Option(asset.name,asset.id));
    selector.value = clip.effectBackground || '';
    selector.onchange = () => change(() => {clip.effectBackground = selector.value;});
    label.append('Background image',selector);
    controls.append(label);
  }
  for (const {id,name,description} of [{id:'',name:'None',description:'Remove the clip effect.'},...effects]) {
    const button = document.createElement('button');
    button.textContent = name;
    button.title = description;
    button.setAttribute('aria-pressed',String((clip.effect || '') === id));
    button.onclick = () => {
      if ((clip.effect || '') === id) return;
      change(() => {
        clip.effect = id;
        delete clip.effectText;
        delete clip.effectBackground;
        if (!animation) position = clip.start + (id === 'through' ? Math.max(0,clip.length-.14) : Math.min(.95,clip.length/2));
      });
      [...list.children].find(item => item.textContent === name)?.focus({preventScroll:true});
      report(id ? name + ' applied.' : 'Effect removed.');
    };
    list.append(button);
  }
}
function addSelect(parent,label,value,options,edit) {
  const wrapper=document.createElement('label');
  const select=document.createElement('select');
  for(const [key,name] of options)select.append(new Option(name,key));
  select.value=value;
  select.onchange=()=>change(()=>edit(select.value));
  wrapper.append(label,select);
  parent.append(wrapper);
}
canvas.onclick=event=>{
  if(!pickMode || exporting)return;
  const clip=project.clips.find(item=>item.id===selected);
  if(!clip || position<clip.start || position>=clip.start+clip.length)return;
  const rect=canvas.getBoundingClientRect();
  const rx=clamp((event.clientX-rect.left)/rect.width,0,1)*canvas.width;
  const ry=clamp((event.clientY-rect.top)/rect.height,0,1)*canvas.height;
  const x=previewFrame ? clamp((rx-previewFrame.x)/previewFrame.w,0,1)*canvas.width : rx;
  const y=previewFrame ? clamp((ry-previewFrame.y)/previewFrame.h,0,1)*canvas.height : ry;
  const mode=pickMode;
  pickMode=undefined;
  canvas.classList.remove('picking');
  if(mode==='subject' && !previewCrop)return;
  change(()=>{
    if(mode==='subject') clip.headSubject={
      x:clamp((x-previewCrop.x)/previewCrop.w,0,1),y:clamp((y-previewCrop.y)/previewCrop.h,0,1),
    };
    else clip.headAnchor={x:x/canvas.width,y:y/canvas.height};
  });
  report(mode==='subject'?'Tracking subject selected.':'Head lock destination set.');
};
function renderPersonControls() {
  const panel = $('person-controls');
  const clip = project.clips.find(item => item.id === selected);
  pickMode=undefined; canvas.classList.remove('picking');
  panel.replaceChildren();
  if (!clip) {
    panel.textContent = 'Select a video or image clip to separate the person.';
    return;
  }
  const toggle = (name,checked,apply) => {
    const label = document.createElement('label');
    label.className = 'layer-toggle';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.onchange = () => change(() => apply(input.checked));
    label.append(input,name);
    panel.append(label);
  };
  toggle('Mute clip audio',Boolean(clip.muteSource),value=>{clip.muteSource=value;});
  toggle('Isolate person',Boolean(clip.person),value => {
    clip.person = value;
    if (value) trackingError = false;
  });
  const enableAll = document.createElement('button');
  enableAll.textContent = 'Isolate people on all clips';
  enableAll.onclick = () => change(() => {
    trackingError = false;
    for (const item of project.clips) {item.person = true; item.personCircle = true;}
  });
  panel.append(enableAll);
  addSelect(panel,'Head tracking',clip.headMode || 'off',[
    ['off','Off'],['camera','Lock whole video'],['captions','Follow with subtitles'],['both','Lock video + subtitles'],
  ],value=>{clip.headMode=value;headError=false;});
  addSelect(panel,'Frame design',clip.frameStyle || '',[['','Use timeline design'],...frameLooks],value=>{clip.frameStyle=value;});
  addSelect(panel,'Frame backdrop',clip.frameBackground || '',[['','Preset background'],
    ...[...assets.values()].filter(asset=>asset.kind==='image').map(asset=>[asset.id,asset.name])],
    value=>{clip.frameBackground=value;});
  addSelect(panel,'Subtitle animation',clip.captionStyle || 'karaoke',captionStyles,value=>{
    clip.captionStyle=value;
    if(value==='halo'){
      if(!clip.headMode || clip.headMode==='off')clip.headMode='captions';
      for(const cue of project.titles){
        if(cue.caption && cue.start>=clip.start && cue.start<clip.start+clip.length)cue.captionStyle='halo';
      }
    }
  });
  if(clip.captionStyle==='halo'){
    for(const [key,name,min,max,fallback] of [
      ['scale','Halo size',.65,1.3,1],['opacity','Outline opacity',.2,1,.72],['offset','Vertical offset',-.35,.35,0],
    ]){
      const label=document.createElement('label');
      const slider=document.createElement('input');
      slider.type='range';slider.min=min;slider.max=max;slider.step=.01;
      slider.value=clip.halo?.[key]??fallback;
      slider.onchange=()=>change(()=>{clip.halo={...clip.halo,[key]:Number(slider.value)};});
      label.append(name,slider);panel.append(label);
    }
  }
  if(clip.headMode && clip.headMode!=='off'){
    const all=document.createElement('button');all.textContent='Apply tracking to all clips';
    all.onclick=()=>change(()=>{
      for(const item of project.clips){
        item.headMode=clip.headMode;item.headZoom=clip.headZoom;item.headAnchor=clip.headAnchor;
        item.captionSide=clip.captionSide;item.captionStyle=clip.captionStyle;
      }
    });
    panel.append(all);
    const status=document.createElement('small');status.id='head-status';status.textContent='Searching for a face…';panel.append(status);
    if(clip.headMode!=='camera'){
      addSelect(panel,'Subtitle position',clip.captionSide || 'below',[
        ['below','Below the head'],['above','Above the head'],
      ],value=>{clip.captionSide=value;});
    }
    for (const [mode,label] of [['subject','Pick face in preview'],['anchor','Set head position in preview']]) {
      if(mode==='anchor' && clip.headMode==='captions')continue;
      const button=document.createElement('button');button.textContent=label;
      button.onclick=()=>{
        if(position<clip.start || position>=clip.start+clip.length)seek(clip.start);
        stop();pickMode=mode;canvas.classList.add('picking');draw();
        report(mode==='subject'?'Click the face to follow.':'Click where the head should stay.');
      };
      panel.append(button);
    }
    if(clip.headMode!=='captions'){
      const label=document.createElement('label');label.textContent='Lock zoom';
      const zoom=document.createElement('input');zoom.type='range';zoom.min='1';zoom.max='2.5';zoom.step='.05';zoom.value=clip.headZoom ?? 1.35;
      zoom.onchange=()=>change(()=>{clip.headZoom=Number(zoom.value);});
      label.append(zoom);panel.append(label);
    }
  }
  if (!tracked(clip)) return;
  toggle('Draw circle behind person',Boolean(clip.personCircle || clip.effect === 'doodle'),value => {
    clip.personCircle = value;
    if (!value && clip.effect === 'doodle') clip.effect = '';
  });
  toggle('Place text behind person',clip.personText !== 'front',value => {clip.personText=value ? 'back' : 'front';});
  const label = document.createElement('label');
  const select = document.createElement('select');
  select.append(new Option('Original background',''),new Option('Studio gradient','studio'),new Option('Person on black','black'));
  for (const asset of assets.values()) if (asset.kind === 'image') select.append(new Option(asset.name,asset.id));
  select.value = clip.personBackdrop || '';
  select.onchange = () => change(() => {clip.personBackdrop=select.value;});
  label.append('Background layer',select);
  panel.append(label);
}
function ripple() {
  let start = 0;
  for (const clip of project.clips) {
    clip.start = start;
    start += clip.length;
  }
}
for(const [value,name] of editLooks) $('auto-look').append(new Option(name,value));
$('run-autocut').onclick=async()=>{
  if (!project.clips.length) return report('Import video before building an edit.');
  const current=project;
  const button=$('run-autocut');
  button.disabled=true;
  const look=$('auto-look').value;
  const options={tracking:$('auto-track').checked,sounds:$('auto-sound').checked,variation:$('auto-variation').checked};
  try {
    if(!current.titles.some(cue=>cue.caption) && current.clips.some(clip=>assets.get(clip.asset)?.kind==='video')){
      await $('auto-captions').onclick();
    }
    if(current!==project || exporting)return;
    const plan=planAutoCut(project,look,options);
    const count=plan.titles.filter(cue=>cue.autoFrame).length;
    const hits=plan.sounds.filter(cue=>cue.autoSound).length;
    stop();
    headError=false;
    change(()=>{Object.assign(project,plan);selected=project.clips[0].id;position=0;});
    report('Edit built · '+count+' frame cues · '+hits+' sound cues.');
  }finally{button.disabled=exporting;}
};

for (const [value,name] of motionStyles) $('motion-style').append(new Option(name,value));
for (const [value,name] of soundStyles) $('sound-style').append(new Option(name,value));

function loadEditorial(useCurrent) {
  if (exporting) return;
  if (useCurrent && !project.clips.length) return report('Import clean footage before applying the interview timing.');
  stop();
  const sequence=editorialSequence($('reference-copy').checked);
  change(()=>{
    if (useCurrent) {
      project.ratio='9:16';
      project.clips=project.clips.map(clip=>({...clip,person:true,personText:'back'}));
      project.titles=project.titles.filter(cue=>!cue.motion).concat(sequence.titles);
      project.sounds=sequence.sounds;
    } else {
      if (!['Reelcraft Interview Edit','Framevoro Interview Edit','Cutdo Interview Edit','Style My Video Interview Edit'].includes(project.name) || project.clips.length) previousCut=structuredClone(project);
      if (db && previousCut) void stored('readwrite',store=>store.put(previousCut,'previous-motion-cut')).catch(()=>{});
      project={name:'Style My Video Interview Edit',ratio:'9:16',clips:[],...sequence};
    }
    selected=sequence.titles[0].id;
    position=0;
  });
  report(useCurrent?'Interview motion and sound tracks applied.':'17 editable motion beats and 34 sound cues loaded.');
}
$('open-motion-demo').onclick=()=>loadEditorial(false);
$('apply-motion').onclick=()=>loadEditorial(true);
$('restore-motion').onclick=()=>{
  if (!previousCut || exporting) return;
  stop();
  change(()=>{
    const next=project;
    project=previousCut;
    previousCut=next;
    if(db) void stored('readwrite',store=>store.put(previousCut,'previous-motion-cut')).catch(()=>{});
    selected=undefined;
    position=0;
  });
  report('Previous cut restored.');
};
$('add-motion').onclick=()=>change(()=>{
  selected=crypto.randomUUID();
  project.titles.push({id:selected,motion:$('motion-style').value,text:'YOUR HEADLINE',color:'#fff3e5',start:position,length:2});
  tab('edit');
});
$('add-sound').onclick=()=>change(()=>{
  const cue=soundCue($('sound-style').value,position);
  project.sounds=[...sounds(),cue];
  selected=cue.id;
  tab('edit');
});

function refresh() {
  const [w,h] = {'16:9':[1280,720],'9:16':[720,1280],'1:1':[1080,1080]}[project.ratio];
  if (w !== canvas.width || h !== canvas.height) { canvas.width = w; canvas.height = h; }
  $('ratio').value = project.ratio;
  if (document.activeElement !== $('project')) $('project').value = project.name;
  $('duration').textContent = timecode(total());
  $('clip-count').textContent = project.clips.length + (project.clips.length === 1 ? ' clip' : ' clips');
  for (const id of ['ruler','person-track','title-track','video-track','sound-track']) $(id).style.minWidth = Math.max(600,(total()+3) * pixels) + 'px';
  $('ruler').replaceChildren();
  for (let second = 0; second * pixels < Math.max(600,(total()+3)*pixels); second += 2) {
    const tick = document.createElement('span');
    tick.className = 'tick'; tick.style.left = second * pixels + 'px'; tick.textContent = timecode(second).slice(0,5);
    $('ruler').append(tick);
  }
  renderTrack('person-track',project.clips.filter(tracked));
  renderTrack('title-track',project.titles);
  renderTrack('video-track',project.clips);
  renderTrack('sound-track',sounds());
  $('restore-motion').hidden=!previousCut;
  inspect();
  renderEffects();
  renderPersonControls();
  $('undo').disabled = history.length === 0;
  seek(position);
}
async function importAsset(blob, name) {
  const kind = blob.type.startsWith('video/') ? 'video' : 'image';
  const id = crypto.randomUUID();
  const url = URL.createObjectURL(blob);
  const asset = {id, url, kind, name, duration:5};
  try {
    await load(asset);
    if (kind === 'video') asset.duration = sources.get(id).duration;
    if (!Number.isFinite(asset.duration) || asset.duration < .1) throw new Error('Unsupported media duration.');
    if (db) await stored('readwrite', store => store.put({id, blob, kind, name, duration:asset.duration},'asset:' + id));
    assets.set(id, asset);
    renderAssets();
    append(asset);
  } catch (error) {
    sources.delete(id);
    URL.revokeObjectURL(url);
    throw error;
  }
}
function split() {
  const clip = project.clips.find(item => position - item.start >= .1 && item.start + item.length - position >= .1);
  if (!clip) return report('Move the playhead inside a video clip to split it.');
  change(() => {
    const left = position - clip.start;
    const right = {...clip,id:crypto.randomUUID(),start:position,offset:clip.offset + left,length:clip.length - left};
    clip.length = left;
    project.clips.splice(project.clips.indexOf(clip)+1,0,right);
    selected = right.id;
  });
}
$('play').onclick = async () => {
  if (exporting || !total()) return;
  if (animation) { stop(); return; }
  try { await audio(); } catch { report('Audio is unavailable in this browser.'); }
  if (!animation && !exporting) start();
};
$('restart').onclick = () => { if (!exporting) seek(0); };
$('ruler').onpointerdown = event => {
  if (exporting) return;
  const scrub = e => seek((e.clientX - $('ruler').getBoundingClientRect().left) / pixels);
  $('ruler').setPointerCapture(event.pointerId);
  $('ruler').onpointermove = scrub;
  $('ruler').onlostpointercapture = () => { $('ruler').onpointermove = null; };
  scrub(event);
};
$('cut').onclick = split;
$('delete').onclick = () => {
  if (!selected) return;
  change(() => {
    project.clips = project.clips.filter(item => item.id !== selected);
    project.titles = project.titles.filter(item => item.id !== selected);
    project.sounds = sounds().filter(item=>item.id!==selected);
    selected = undefined;
    ripple();
  });
};
$('undo').onclick = () => {
  if (exporting || !history.length) return;
  project = history.pop();
  refresh();
  void save();
};
$('new-cut').onclick = () => {
  if (exporting) return;
  stop();
  change(() => {
    project = {name:'Untitled project',ratio:project.ratio,clips:[],titles:[]};
    selected = undefined;
    position = 0;
  });
  report('Blank cut created. Undo restores the previous timeline.');
};
$('project').onchange = () => change(() => { project.name = $('project').value.trim().slice(0,80) || 'Untitled project'; });
$('ratio').onchange = () => change(() => { project.ratio = $('ratio').value; });
$('add-title').onclick = () => {
  change(() => {
    selected = crypto.randomUUID();
    project.titles.push({id:selected,text:'Your title',start:position,length:3,color:'#ffffff'});
  });
  if (!exporting) tab('edit');
};
for (const button of document.querySelectorAll('[data-tab]')) button.onclick = () => tab(button.dataset.tab);
$('auto-captions').onclick = async () => {
  const sources = [...new Set(project.clips.map(clip=>clip.asset))].map(id=>assets.get(id)).filter(asset=>asset?.kind==='video');
  if (!sources.length) return report('Add a video with speech before transcribing.');
  const projectIdentity = project;
  const transcripts = new Map();
  $('auto-captions').disabled = true;
  try {
    for (const [index,asset] of sources.entries()) {
      report('Transcribing clip ' + (index+1) + ' of ' + sources.length + ' on this Mac…');
      const blob = await fetch(asset.url).then(response=>response.blob());
      const {words} = await fetch('/api/transcribe',{
        method:'POST',headers:{'Content-Type':'application/octet-stream'},body:blob,
      }).then(responseJson);
      transcripts.set(asset.id,words);
    }
    while (exporting) await new Promise(resolve=>setTimeout(resolve,300));
    if (projectIdentity !== project) return report('The project changed. Run transcription on the current cut.');
    const cues = [];
    for (const clip of project.clips) {
      const words = (transcripts.get(clip.asset) || []).filter(word=>word.start < clip.offset+clip.length && word.end > clip.offset);
      for (let index=0;index<words.length;) {
        const first=words[index], batch=[first];
        index++;
        while (index<words.length && batch.length<5 && words[index].start-batch.at(-1).end<.46 && words[index].end-first.start<2.6) {
          batch.push(words[index++]);
        }
        const start=Math.max(first.start,clip.offset);
        const end=Math.min(clip.offset+clip.length,Math.max(start+.18,batch.at(-1).end+.16));
        if (end<=start) continue;
        cues.push({
          id:crypto.randomUUID(),start:clip.start+start-clip.offset,length:end-start,
          text:batch.map(word=>word.text).join(' '),color:'#ffffff',caption:true,automatic:true,
          words:batch.map(word=>({text:word.text,start:Math.max(0,word.start-start)})),
        });
      }
    }
    if (!cues.length) return report('No speech was detected in the timeline.');
    change(() => {
      project.titles = project.titles.filter(cue=>!cue.automatic).concat(cues);
      position=cues[0].start;
    });
    report('Added ' + cues.length + ' speech-timed captions.');
  } catch(error) { report(error.message); }
  finally { $('auto-captions').disabled = exporting; }
};
$('captions').onclick = () => $('srt').click();
$('srt').onchange = async () => {
  const file = $('srt').files[0];
  $('srt').value = '';
  if (!file || exporting) return;
  if (file.size > 1_000_000) return report('Caption files must be under 1 MB.');
  try {
    const contents = (await file.text()).replace(/\r/g,'').trim();
    const pairs = contents.split(/\n[ \t]*\n/);
    const stamp = '(\\d{2}):(\\d{2}):(\\d{2})[,.](\\d{3})';
    const timing = new RegExp('^'+stamp+' +--> +'+stamp);
    const seconds = parts => parts[0]*3600+parts[1]*60+Number(parts[2])+parts[3]/1000;
    const cues = [];
    for (const pair of pairs) {
      const lines = pair.split('\n');
      const index = lines.findIndex(line => timing.test(line));
      if (index < 0) continue;
      const match = lines[index].match(timing);
      const start = seconds(match.slice(1,5)), end = seconds(match.slice(5,9));
      const text = lines.slice(index+1).join(' ').replace(/<[^>]*>/g,'').trim().slice(0,240);
      if (text && end > start) cues.push({id:crypto.randomUUID(),start,length:end-start,text,color:'#ffffff',caption:true});
    }
    if (!cues.length || cues.length > 2000) return report('Choose an SRT file with 1 to 2,000 valid cues.');
    if (exporting) return;
    change(() => {project.titles.push(...cues); selected=cues[0].id; position=cues[0].start;});
    report('Imported ' + cues.length + ' timed captions.');
  } catch { report('Could not read the caption file.'); }
};
$('upload').onclick = $('import').onclick = () => $('files').click();
$('files').onchange = async () => {
  for (const file of $('files').files) {
    if (exporting) break;
    try {
      await importAsset(file,file.name);
      report('Imported ' + file.name);
    } catch (error) { report(error.message); }
  }
  $('files').value = '';
};
document.addEventListener('keydown', event => {
  if (event.target.closest('input,textarea,select') || exporting) return;
  if (event.code === 'Space' && !event.target.closest('button')) { event.preventDefault(); $('play').click(); }
  if (event.key.toLowerCase() === 's' && !event.metaKey && !event.ctrlKey) split();
  if (event.key.toLowerCase() === 'z' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); $('undo').click(); }
});
$('export').onclick = async () => {
  if (exporting || !total()) return;
  if (!canvas.captureStream || !window.MediaRecorder) return report('Draft export requires a browser with MediaRecorder.');
  stop();
  exporting = true;
  const restore = position;
  const controls = Array.from(document.querySelectorAll('button,input,textarea,select'));
  const disabled = controls.map(control => control.disabled);
  controls.forEach(control => { control.disabled = true; });
  let stream;
  try {
    await audio();
    const halo=project.titles.some(cue=>cue.captionStyle==='halo') || project.clips.some(clip=>clip.captionStyle==='halo');
    if (halo || project.clips.some(tracked)) await preparePerson();
    if (halo || project.clips.some(clip=>clip.headMode && clip.headMode!=='off')) await prepareHead();
    seek(0);
    stream = canvas.captureStream(project.titles.some(cue=>cue.motion) ? 24 : 30);
    const hasVideo = project.clips.some(clip => assets.get(clip.asset)?.kind === 'video');
    const audioTracks = hasVideo || sounds().length ? audioOutput.stream.getAudioTracks() : [];
    const recording = new MediaStream([...stream.getVideoTracks(), ...audioTracks]);
    const mimeType = ['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(recording,mimeType ? {mimeType,videoBitsPerSecond:6500000} : {});
    const chunks = [];
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    const completed = new Promise((resolve, reject) => {
      recorder.onstop = resolve;
      recorder.onerror = () => reject(new Error('The browser could not finish recording.'));
    });
    report('Exporting in real time. Keep this tab visible.');
    recorder.start(250);
    start(() => { if (recorder.state === 'recording') recorder.stop(); });
    await completed;
    if (!chunks.length) throw new Error('The browser returned an empty recording.');
    const type = recorder.mimeType;
    const url = URL.createObjectURL(new Blob(chunks,{type}));
    const link = document.createElement('a');
    link.href = url;
    link.download = (project.name.replace(/[^\p{L}\p{N}]+/gu,'-') || 'style-my-video') + (type.includes('mp4') ? '.mp4' : '.webm');
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),30_000);
    report('Draft exported.');
  } catch (error) { report(error.message); }
  finally {
    stop();
    stream?.getVideoTracks().forEach(track => track.stop());
    exporting = false;
    controls.forEach((control,index) => { control.disabled = disabled[index]; });
    seek(restore);
  }
};
const generationButton = $('generation').querySelector('button[type="submit"]');
let config, jobUrl, cancelledJob;
const engines = () => {
  const local = $('engine').value === 'local';
  $('model-name').textContent = local
    ? 'LTX 2.3 · ' + (config?.localReady ? '2 s draft' : 'setup required')
    : config?.configured ? config.model : 'Muapi · setup required';
};
$('engine').onchange = engines;
$('cancel-job').onclick = async () => {
  if (!jobUrl) return;
  const url = jobUrl;
  try {
    await fetch(url,{method:'DELETE'}).then(responseJson);
    cancelledJob = url;
    $('cancel-job').hidden = true;
    report('Local generation cancelled.');
  } catch (error) {report(error.message);}
};
async function responseJson(response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}
$('generation').onsubmit = async event => {
  event.preventDefault();
  generationButton.disabled = true;
  const engine = $('engine').value;
  report('Submitting generation…');
  try {
    const {id} = await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:$('prompt').value,ratio:project.ratio,engine})}).then(responseJson);
    jobUrl = '/api/generate/' + encodeURIComponent(id);
    cancelledJob = undefined;
    $('cancel-job').hidden = engine !== 'local';
    let status;
    const attempts = engine === 'local' ? 550 : 120;
    for (let attempt = 0; attempt < attempts; attempt++) {
      await new Promise(resolve => setTimeout(resolve,3000));
      if (cancelledJob === jobUrl) return;
      status = await fetch(jobUrl).then(responseJson);
      if (status.ready) break;
      report(status.phase || 'AI video is processing…');
    }
    if (!status?.ready) throw new Error(engine === 'local' ? 'Local render is still running. Check the job log.' : 'Generation is still running. Check the provider dashboard.');
    const response = await fetch(jobUrl + '/video');
    if (!response.ok) throw new Error('Could not download the generated video.');
    const clip = await response.blob();
    while (exporting) await new Promise(resolve => setTimeout(resolve,300));
    await importAsset(clip,'Generated shot');
    report('Generated shot added to the timeline.');
  } catch (error) { report(error.message); }
  finally {
    jobUrl = undefined;
    $('cancel-job').hidden = true;
    generationButton.disabled = exporting;
  }
};
try {
  db = await database();
  const [saved,records] = await Promise.all([stored('readonly',store => store.get('project')),stored('readonly',store => store.getAll(IDBKeyRange.bound('asset:','asset:\uffff')))]);
  if (saved) project = saved;
  previousCut=await stored('readonly',store=>store.get('previous-motion-cut'));
  for (const {blob,...record} of records) assets.set(record.id,{...record,url:URL.createObjectURL(blob)});
} catch { report('Local project storage is unavailable.'); }
renderAssets();
refresh();
void Promise.allSettled([...assets.values()].map(load)).then(draw);
void fetch('/api/config').then(responseJson).then(result => {
  config = result;
  if (!result.localReady && result.configured) $('engine').value = 'muapi';
  engines();
}).catch(engines);
