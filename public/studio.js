import {demoAssets,createDemoProject} from './demo-project.js';
import {paintHeadHalo} from './halo.js';
import {editLooks,frameLooks,frameTransitions,planAutoCut,paintFrame,paintFrameTransition} from './autocut.js';
import {loadHeadTracker,trackHead,headTrackingStatus,clipFrame,captionStyles,captionAnimation,clamp} from './tracking.js';
import {defaultColorGrade,parseCube,colorCubes,colorCube,registerColorCube,paintColorGrade,colorGradeError,drawRgbScope,bakeCube} from './color.js';
import {installButtonIcons,setPlayIcon,icon} from './icons.js';
import {startTrial} from './trial.js';
import {exportProject,parseProject,applyBrand} from './project-io.js';
import {builtInTemplates,applyTemplate} from './templates.js';
import {safeZoneOptions,avoidPoint,paintSafeZones} from './safezones.js';
import {findSilences,cutSilences,remapItems} from './silence.js';
import {splitTimelineClip,insertTimelineClip,trimTimelineClip,moveTimelineClip,duplicateTimelineClip,removeTimelineClip} from './timeline-engine.js';
import {filmGrades} from './color.js';
import {mountPresetGallery,unmountPresetGallery} from './preset-previews.js';
import {readEditorAction} from './editor-actions.js';
import {readPresetHandoff,applyPresetSelection} from './preset-handoff.js';
import {matteEffects,faceEffects,effectWindow,frameHistory,effects,paintEffect} from './effects.js';
import {loadPersonModel,personLayer,drawPersonCircle,drawPersonOutline} from './person.js';
import {editorialSequence,motionStyles,soundStyles,soundCue,soundBuffer,paintEditorial,motionUsesPlate,motionPunch} from './motion.js';
import {interpolateTransform,setTransformKeyframe,normalizeTransform} from './compositing.js';
import {easingNames} from './keyframes.js';
import {loadBundledFonts,registerUserFont} from './fonts.js';
import {activeLayers,paintBand,paintLayout,createLayer} from './layers.js';
import {paintWords} from './kinetic.js';
import {installGraphicsUI} from './graphics-ui.js';
import {transitionKinds,transitionAt,paintTransition} from './transitions.js';
import {maskShapes,defaultMask,paintMaskedFrame,silhouette,makeSticker} from './masks.js';
import {clipLooks,lookDefaults,paintClipLooks} from './clipfx.js';
import {waveformPeaks,detectOnsets,estimateTempo,clipOnsetsToTimeline,snapItems,mixToMono} from './audio-analysis.js';
import {installCreativeLibrary} from './creative-library.js';
import {stretch,toWav} from './offline-audio.js';
import {shouldUseSavePicker} from './delivery.js';
import {flowNeeds,hookClip,paintFlow,flowCaption,emphasise} from './framing.js';
import {wordsOf} from './storyboard.js';

const $ = id => document.getElementById(id);
const inspector=document.querySelector('.inspector');
const inspectorNav=inspector.querySelector('nav');
const loadTestLink=document.createElement('a');loadTestLink.href='/benchmark.html';loadTestLink.textContent='Device load test';
loadTestLink.title='Measure local rendering, tracking, cutout and color performance';document.querySelector('footer').append(loadTestLink);
const privacyLink=document.querySelector('.site-links a[href="/privacy.html"]');
if(privacyLink)privacyLink.textContent='Privacy Policy';
const colorTab=document.createElement('button');
colorTab.dataset.tab='color';colorTab.textContent='Color';
inspectorNav.append(colorTab);
const colorPanel=document.createElement('div');
colorPanel.id='color';colorPanel.hidden=true;
colorPanel.innerHTML='<div class="panel-heading"><h2>Color grade</h2><button id="reset-grade" type="button">Reset</button></div><div id="color-controls" class="color-controls"></div>';
inspector.append(colorPanel);
function addInspectorPanel(id,label,title,controlsClass='fields'){
  const button=document.createElement('button');button.dataset.tab=id;button.textContent=label;inspectorNav.append(button);
  const panel=document.createElement('div');panel.id=id;panel.hidden=true;
  panel.innerHTML='<div class="panel-heading"><h2>'+title+'</h2></div><div id="'+id+'-controls" class="'+controlsClass+'"></div>';
  inspector.append(panel);return panel;
}
addInspectorPanel('audio','Audio','Fairlight · Clip mixer');
addInspectorPanel('fusion','Fusion','Fusion · Transform and keyframes');
addInspectorPanel('deliver','Deliver','Deliver · Render settings');
for(const [id,label] of Object.entries({generate:'Generate',edit:'Edit',effects:'FX',person:'Layers',color:'Color',audio:'Audio',fusion:'Fusion',deliver:'Render'})){
  const button=inspectorNav.querySelector(`[data-tab="${id}"]`);
  if(button){button.textContent=label;button.setAttribute('aria-label',({generate:'Generate',edit:'Edit',effects:'Effects',person:'Layers',color:'Color',audio:'Audio mixer',fusion:'Fusion compositor',deliver:'Deliver export'})[id]);button.title=button.getAttribute('aria-label');}
}
const canvas = $('canvas');
const guides=document.getElementById('guides');
document.getElementById('whisper-model').onchange=event=>{project.whisperModel=event.target.value;void save();};
let lastCutout;
const ctx = canvas.getContext('2d');
let pixels = 50;
const sample = demoAssets;
let project = createDemoProject();
const assets = new Map(sample.map(asset => [asset.id, asset]));
const sources = new Map();
const history = [], future = [];
let db, previousCut, position = 0, selected = sample[0].id, origin, animation, exporting = false,exportCanvas,exportContext;
let gradeClipboard;
let audioContext, audioOutput, audioMaster, audioMakeup, audioLimiter, activeVideo;
const scheduledSounds = new Set();
const voiceRoutes=new WeakMap();
const sounds = () => project.sounds || [];
const graphics = () => project.layers || [];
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
const tracked = clip => clip?.person === true || matteEffects.has(clip?.effect);
function preparePerson() {
  return loadPersonModel().then(() => { personReady = true; }).catch(error => { trackingError = true; throw error; });
}
// In the guided studio the video ends with its last clip, so a sound's tail never adds black frames.
const total = () => project.studio?.started && project.clips.length ? Math.max(...project.clips.map(clip => clip.start + clip.length)) : Math.max(0, ...[...project.clips, ...project.titles, ...sounds(), ...graphics()].map(item => item.start + item.length));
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
  future.length = 0;
  edit();
  refresh();
  void save();
}
function redo() {
  if (exporting || !future.length) return;
  history.push(structuredClone(project));
  project = future.pop();
  refresh();
  void save();
}
function load(asset) {
  const node = document.createElement(asset.kind === 'video' ? 'video' : asset.kind === 'audio' ? 'audio' : 'img');
  const ready = new Promise((resolve, reject) => {
    node.addEventListener(asset.kind === 'video' ? 'loadeddata' : asset.kind === 'audio' ? 'loadedmetadata' : 'load', resolve, {once:true});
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
    audioMakeup=audioContext.createGain();
    audioLimiter=audioContext.createDynamicsCompressor();
    audioLimiter.threshold.value=-1;audioLimiter.knee.value=0;audioLimiter.ratio.value=20;audioLimiter.attack.value=.001;audioLimiter.release.value=.08;
    audioMaster.connect(audioMakeup);audioMakeup.connect(audioLimiter);
    audioLimiter.connect(audioOutput);
    audioLimiter.connect(audioContext.destination);
    applyMaster();
  }
  return audioContext.resume();
}
const masterPresets={
  natural:{threshold:-12,knee:16,ratio:3,attack:.005,release:.16,makeup:1},
  punchy:{threshold:-20,knee:10,ratio:4,attack:.003,release:.12,makeup:1.6},
  hot:{threshold:-28,knee:6,ratio:8,attack:.002,release:.09,makeup:2.4},
  off:{threshold:0,knee:0,ratio:1,attack:.003,release:.25,makeup:1},
};
function applyMaster(){
  if(!audioMaster)return;
  const preset=masterPresets[project.master]||masterPresets.natural;
  for(const key of ['threshold','knee','ratio','attack','release'])audioMaster[key].value=preset[key];
  audioMakeup.gain.value=preset.makeup;
}
const decodedAudio=new Map();
async function decodeAudioAsset(asset){
  if(decodedAudio.has(asset.id))return decodedAudio.get(asset.id);
  let buffer=null;
  const blob=await fetch(asset.url).then(response=>response.blob());
  if(asset.kind==='video'){
    // Reads only the audio packets, so long 4K footage does not have to fit in memory.
    const engine=await import('/vendor/render-engine.js'),media=await engine.openMedia(blob);
    try{buffer=await engine.readAudio(media);}finally{media.close();}
    if(!buffer)throw new Error(asset.name+' has no sound.');
  }else buffer=await new OfflineAudioContext(2,1,48000).decodeAudioData(await blob.arrayBuffer());
  decodedAudio.set(asset.id,buffer);
  return buffer;
}
function routeAudio(video,clip) {
  let route=voiceRoutes.get(video);
  if(!route){
    const source=audioContext.createMediaElementSource(video);
    const gain=audioContext.createGain();
    const panner=audioContext.createStereoPanner();
    source.connect(gain);gain.connect(panner);panner.connect(audioMaster);
    route={source,gain,panner,volume:undefined,pan:undefined};
    voiceRoutes.set(video,route);
    video.muted=false;
  }
  const volume=clip?.muteSource?0:clamp(Number(clip?.volume??1),0,2);
  const pan=clamp(Number(clip?.pan??0),-1,1);
  if(route.volume!==volume){
    route.volume=volume;
    route.gain.gain.setTargetAtTime(volume,audioContext.currentTime,.025);
  }
  if(route.pan!==pan){
    route.pan=pan;
    route.panner.pan.setTargetAtTime(pan,audioContext.currentTime,.025);
  }
}
function syncSounds() {
  for (const source of scheduledSounds) {
    source.stop();
    source.disconnect();
  }
  scheduledSounds.clear();
  if (!animation || audioContext?.state !== 'running') return;
  scheduleCues(audioContext,audioMaster,audioContext.currentTime,position,source=>{
    scheduledSounds.add(source);
    source.addEventListener('ended',()=>scheduledSounds.delete(source));
  });
}
// One scheduler for live playback and for the offline mix, so both sound the same.
function scheduleCues(context,destination,now,position,onSource){
  for (const cue of sounds()) {
    if (cue.muted || cue.start+cue.length<=position) continue;
    const source=context.createBufferSource(), gain=context.createGain(),panner=context.createStereoPanner();
    const buffer=cue.asset?decodedAudio.get(cue.asset):soundBuffer(context,cue.sound);
    if(!buffer){const asset=assets.get(cue.asset);if(asset)void decodeAudioAsset(asset).then(()=>{if(animation)syncSounds();}).catch(()=>{});continue;}
    source.buffer=buffer;
    // offset: seconds into the sound the cue starts at (a whoosh heard on frame 0 skips its lead-in)
    const into=cue.asset?0:Math.max(0,Number(cue.offset)||0);
    const skip=into+Math.max(0,position-cue.start);
    const remaining=Math.min(cue.length+into,source.buffer.duration)-skip;
    if (remaining<=0) continue;
    const level=clamp(Number(cue.gain??1),0,1),startAt=now+Math.max(0,cue.start-position);
    gain.gain.value=level;
    const fadeIn=Math.max(0,Number(cue.fadeIn)||0),fadeOut=Math.max(0,Number(cue.fadeOut)||0);
    const end=Math.min(cue.length+into,source.buffer.duration);
    const at=time=>startAt+time-skip;
    gain.gain.setValueAtTime(fadeIn>skip?level*(skip/fadeIn):level,now);
    if(fadeIn>skip)gain.gain.linearRampToValueAtTime(level,at(fadeIn));
    if(cue.duck){
      const duckLevel=level*clamp(Number(cue.duckLevel??.35),0,1);
      for(const title of project.titles.filter(t=>t.caption||t.duckSource)){
        const s0=title.start-cue.start+into,s1=title.start+title.length-cue.start+into;
        if(s1<=skip||s0>=end)continue;
        gain.gain.setTargetAtTime(duckLevel,at(Math.max(skip,s0-.1)),.06);
        gain.gain.setTargetAtTime(level,at(Math.min(end,s1+.05)),.15);
      }
    }
    if(fadeOut>0&&end-fadeOut>skip){gain.gain.setValueAtTime(level,at(end-fadeOut));gain.gain.linearRampToValueAtTime(0,at(end));}
    panner.pan.value=clamp(Number(cue.pan??0),-1,1);
    source.connect(gain);
    gain.connect(panner);panner.connect(destination);
    onSource?.(source);
    source.onended=()=>{
      source.disconnect();
      gain.disconnect();
      panner.disconnect();
    };
    source.start(now+Math.max(0,cue.start-position),skip,remaining);
  }
}
const layerVideos=new Map();
const layoutCanvas=document.createElement('canvas');
const silhouetteCanvas=document.createElement('canvas');
const blurPlate=document.createElement('canvas');
const snapshotCanvas=document.createElement('canvas');
function layerVideo(layer,t){
  const asset=assets.get(layer.asset);
  if(!asset)return null;
  if(asset.kind!=='video')return sources.get(asset.id)||null;
  if(offline){
    const length=asset.duration||1,wanted=(layer.offset||0)+(layer.freeze?0:t);
    return offline.frame(layer.id,asset.id,layer.loop===false?Math.min(wanted,Math.max(0,length-.05)):wanted%Math.max(.1,length))||null;
  }
  let video=layerVideos.get(layer.id);
  if(!video||video.dataset.asset!==asset.id){
    video?.pause();
    video=document.createElement('video');
    Object.assign(video,{muted:true,playsInline:true,preload:'auto',src:asset.url});
    video.dataset.asset=asset.id;
    video.onseeked=video.onloadeddata=()=>{if(!animation)draw();};
    layerVideos.set(layer.id,video);
  }
  const duration=video.duration||asset.duration||1;
  let target=(layer.offset||0)+t;
  target=layer.loop===false?Math.min(target,Math.max(0,duration-.05)):target%Math.max(.1,duration);
  if(video.readyState>=1&&Math.abs(video.currentTime-target)>(animation?.3:.03))video.currentTime=target;
  if(animation&&!layer.freeze&&video.paused)void video.play().catch(()=>{});
  if(!animation&&!video.paused)video.pause();
  return video.readyState>=2?video:null;
}
function pauseLayerVideos(position,screenActive,flow){
  if(offline)return;
  const live=new Set(activeLayers(graphics(),position).map(layer=>layer.id));
  if(screenActive)live.add("fx-screen");
  if(flow?.screen)live.add('flow-'+flow.line.id);
  for(const [id,video] of layerVideos){if(!live.has(id)&&!video.paused)video.pause();}
}
function surfaceCanvas(width,height){const c=document.createElement('canvas');c.width=width;c.height=height;return c;}
const clipSpeed=clip=>clamp(Number(clip?.speed)||1,.1,8);
const sourceRoom=clip=>Math.max(.1,((assets.get(clip.asset)?.duration??clip.length)-clip.offset)/(clip.freeze?1e-9:clipSpeed(clip)));
const cloneFrames=frameHistory(surfaceCanvas),filmFrames=frameHistory(surfaceCanvas);
const fxPlate=surfaceCanvas(1,1),flowPlate=surfaceCanvas(1,1);
let renderScale=1;
let offline=null; // set by the frame-exact renderer: {frame(slot,assetId,seconds)}
function draw() {
  const {width:w, height:h} = canvas;
  ctx.fillStyle = '#090a0d';
  ctx.fillRect(0,0,w,h);
  const motion = project.titles.find(cue=>cue.motion && position>=cue.start && position<cue.start+cue.length);
  const clipIndex = project.clips.findIndex(item => position >= item.start && position < item.start + item.length);
  const flow = flowNeeds(project,position);
  const clip = flow ? hookClip(project,project.clips[clipIndex]) : project.clips[clipIndex];
  const asset = clip && assets.get(clip.asset);
  // While rendering, frames come from the decoder at exact times instead of from a playing <video>.
  const still = offline && asset?.kind === 'video' ? offline.frame('clip',asset.id,clip.freeze?clip.offset:clip.offset+(position-clip.start)*clipSpeed(clip)) : undefined;
  const source = offline && asset?.kind === 'video' ? still : asset && sources.get(asset.id);
  const video = asset?.kind === 'video' ? source : undefined;
  if (!offline) setActiveVideo(video);
  if (!offline && video?.readyState >= 2) {
    const speed=clipSpeed(clip);
    const target = clip.freeze ? clip.offset : clip.offset + (position - clip.start)*speed;
    if (Math.abs(video.playbackRate-speed)>.001) video.playbackRate=speed;
    if (Math.abs(video.currentTime - target) > (animation && !clip.freeze ? .3*Math.max(1,speed) : .025)) video.currentTime = target;
    if (audioContext) routeAudio(video,clip);
    if (animation && video.paused && !clip.freeze) {
      void video.play().catch(() => {});
    }
    if (clip.freeze && !video.paused) video.pause();
  }
  let transformSaved=false;
  if(clip){
    const transform=normalizeTransform(interpolateTransform(clip,position-clip.start));
    ctx.save();transformSaved=true;
    const px=renderScale;ctx.translate(w/2+transform.x*px,h/2+transform.y*px);
    ctx.rotate(transform.rotation*Math.PI/180);
    ctx.scale(transform.scale,transform.scale);
    ctx.globalAlpha=transform.opacity;
    ctx.globalCompositeOperation=['source-over','screen','multiply','overlay','lighter'].includes(clip.transform?.blend)?clip.transform.blend:'source-over';
    ctx.translate(-w/2,-h/2);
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
  let layers,headPoint,screenActive;
  previewCrop=undefined;previewFrame=undefined;
  if (sw && sh && (!video || video.readyState >= 2)) {
    const mode=clip.headMode;
    const following=faceEffects.has(clip.effect)||haloWanted || Boolean(flow) || (mode && mode!=='off');
    if (following && !headReady && !headError && !headLoading) {
      void prepareHead().then(draw).catch(()=>report('Head tracker could not load.'));
    }
    const sourceTime=video ? video.currentTime : 0;
    let face;
    if (following && headReady) {
      try {face=trackHead(source,clip,sourceTime,Boolean(animation||offline));}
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
      const trackingStatus=headTrackingStatus();
      const status=headError?'Tracker unavailable':!headReady?'Loading head tracker…':
        trackingStatus==='lost'?'Face lost · pick face again':
        trackingStatus==='holding'?'Face occluded · holding position':
        face?(pinned?'Head tracked':'Head tracked · crop limit'):'Searching for a face…';
      if(indicator.textContent!==status) indicator.textContent=status;
    }
    if (tracked(clip) || haloWanted || flow?.matte) {
      if (!personReady && !trackingError) void preparePerson().then(draw).catch(()=>report('Person detection could not load.'));
      if (personReady && !trackingError) {
        try { layers = personLayer(source,w,h,sourceTime,crop); }
        catch { trackingError=true; report('Person detection could not process this frame.'); }
      }
      if(layers)lastCutout={canvas:layers.subject,clip:clip.id,time:position};
      if(layers && clip.personFill){
        layers={...layers,subject:silhouette(layers.subject,clip.personFillColor||'#000000',silhouetteCanvas)};
      }
      const layerStatus=$('person-layer-status');
      if(layerStatus&&clip.id===selected){
        const message=!personReady?'Loading person segmentation…':layers?.stale?'Holding the last clean matte briefly':layers?'Person matte active':'Person matte not found in this frame';
        if(layerStatus.textContent!==message)layerStatus.textContent=message;
      }
      if(haloWanted && !headPoint && layers){
        const [left,top,right,bottom]=layers.bounds;
        const height=(bottom-top)*h;
        if(height>h*.17)headPoint={x:(left+right)*w/2,y:top*h+height*.13,height:height*.24};
      }
    }
    const windowFx=effectWindow(clip,position,project.titles);
    const fx=windowFx?clip.effect:'';
    const previous = project.clips[clipIndex - 1];
    const background = assets.get(clip.effectBackground);
    screenActive=background&&fx;
    const backgroundSource=screenActive?layerVideo({asset:background.id,id:'fx-screen'},windowFx.elapsed):null;
    const backdrop = layers && clip.personBackdrop;
    const backgroundImage = backdrop && sources.get(backdrop);
    let plate = backgroundImage?.naturalWidth ? backgroundImage : source;
    if (backdrop === 'blur' || backdrop === 'grey') {
      if(blurPlate.width!==w||blurPlate.height!==h){blurPlate.width=w;blurPlate.height=h;}
      const b=blurPlate.getContext('2d');
      b.filter=backdrop==='blur'?`blur(${Math.round(Math.min(w,h)*(clip.personBlur??.025))}px)`:'grayscale(1) brightness(.8)';
      b.drawImage(source,crop.x,crop.y,crop.w,crop.h);b.filter='none';
      plate=blurPlate;
    } else if (backdrop === 'cream' || backdrop === 'color') {
      const fill=backdrop==='cream'?'#f3ead9':clip.personBackdropColor||'#111111';
      if (backgroundPlate.width !== w || backgroundPlate.height !== h || backgroundPlate.dataset.style !== fill) {
        backgroundPlate.width=w;backgroundPlate.height=h;
        const backgroundContext=backgroundPlate.getContext('2d');backgroundContext.fillStyle=fill;backgroundContext.fillRect(0,0,w,h);
        backgroundPlate.dataset.style=fill;
      }
      plate=backgroundPlate;
    } else if (backdrop === 'studio' || backdrop === 'black') {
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
    const matteMix=layers&&backdrop&&plate!==source&&clip.personTransitionStyle!=='cut'
      ?clamp((position-clip.start)/clamp(clip.personTransition??.28,.08,1),0,1):1;
    let effectPlate=plate;
    if (plate===source && lock && face && clip.effect) {
      if(cameraPlate.width!==w || cameraPlate.height!==h){cameraPlate.width=w;cameraPlate.height=h;}
      cameraPlate.getContext('2d').drawImage(source,crop.x,crop.y,crop.w,crop.h);
      effectPlate=cameraPlate;
    }
    const withinMatte=layers&&matteEffects.has(fx)&&fx!=='doodle';
    if(withinMatte||faceEffects.has(fx)){
      if(fxPlate.width!==w||fxPlate.height!==h){fxPlate.width=w;fxPlate.height=h;}
      fxPlate.getContext('2d').drawImage(source,crop.x,crop.y,crop.w,crop.h);
      effectPlate=fxPlate;
    }
    const next=project.clips[clipIndex+1];
    const nextFrame=fx==='through'&&next&&next.start-position<.55?
      layerVideo({id:'fx-next',freeze:true,asset:next.asset,offset:next.offset,loop:false},0):null;
    const painted = (!layers || fx !== 'doodle') && paintEffect(ctx,effectPlate,{
      id:fx,copy:clip.effectText,secondary:backgroundSource,subject:layers?.subject,head:headPoint,nextFrame,
      echoes:fx==='clone'&&layers?cloneFrames(layers.subject,clip.id,position,[.4,.8]):null,
      elapsed:windowFx?.elapsed??position-clip.start,length:windowFx?.length??clip.length,baseZoom:zoom,
      incoming:previous?.effect==='through'&&position-clip.start<.28&&!!effectWindow(previous,clip.start-.001),
      outgoing:true,
    });
    if(withinMatte||faceEffects.has(fx)||['ui','phone','reveal'].includes(fx))layers=undefined;
    if (!painted) {
      const frame=plate===source ? crop : clipFrame(w,h,plate.naturalWidth || plate.width,plate.naturalHeight || plate.height);
      if(layers&&backdrop&&plate!==source&&matteMix<1){
        const alpha=ctx.globalAlpha;ctx.save();
        ctx.globalAlpha=alpha*(1-matteMix);ctx.drawImage(source,crop.x,crop.y,crop.w,crop.h);
        ctx.globalAlpha=alpha*matteMix;ctx.drawImage(plate,frame.x,frame.y,frame.w,frame.h);
        ctx.restore();
      }else ctx.drawImage(plate,frame.x,frame.y,frame.w,frame.h);
    }
    if (layers && (clip.personCircle || fx === 'doodle')) {
      drawPersonCircle(ctx,layers.bounds,position-clip.start,fx === 'doodle');
    }
    if (layers && fx === 'doodle') {
      drawPersonOutline(ctx,layers.subject,position-clip.start);
    }
    if(clip.grade?.film==='Chungking Express'){
      const [held,trail]=filmFrames(canvas,clip.id,position,[position%.1,.14]);
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(held,0,0,w,h);ctx.globalAlpha=.32;ctx.drawImage(trail,0,0,w,h);ctx.restore();
    }
    if(clip.grade){
      paintColorGrade(ctx,clip.grade);
      if(layers)paintColorGrade(layers.subject.getContext('2d'),clip.grade);
    }
  }
  if(offline&&source&&!clip?.effect&&!clip?.motion)offline.picture(canvas,source);
  if(clip?.looks?.length){
    if(snapshotCanvas.width!==w||snapshotCanvas.height!==h){snapshotCanvas.width=w;snapshotCanvas.height=h;}
    const copy=snapshotCanvas.getContext('2d');copy.clearRect(0,0,w,h);copy.drawImage(canvas,0,0);
    paintClipLooks(ctx,snapshotCanvas,clip.looks,{w,h,t:position-clip.start,createCanvas:surfaceCanvas});
  }
  if(clip?.mask?.shape && clip.mask.shape!=='none'){
    if(snapshotCanvas.width!==w||snapshotCanvas.height!==h){snapshotCanvas.width=w;snapshotCanvas.height=h;}
    const copy=snapshotCanvas.getContext('2d');copy.clearRect(0,0,w,h);copy.drawImage(canvas,0,0);
    paintMaskedFrame(ctx,snapshotCanvas,clip.mask,{w,h,elapsed:position-clip.start,createCanvas:surfaceCanvas});
  }
  const transition=transitionAt(project.clips,position);
  if(transition){
    if(snapshotCanvas.width!==w||snapshotCanvas.height!==h){snapshotCanvas.width=w;snapshotCanvas.height=h;}
    const copy=snapshotCanvas.getContext('2d');copy.clearRect(0,0,w,h);copy.drawImage(canvas,0,0);
    paintTransition(ctx,snapshotCanvas,transition,{w,h,createCanvas:surfaceCanvas});
  }
  let flowed=null;
  if(flow && source && (!video || video.readyState>=2)){
    if(flowPlate.width!==w||flowPlate.height!==h){flowPlate.width=w;flowPlate.height=h;}
    flowPlate.getContext('2d').drawImage(canvas,0,0);
    const screen=flow.screen?layerVideo({id:'flow-'+flow.line.id,asset:flow.screen,offset:0},Math.max(0,position-flow.line.start)):null;
    flowed=paintFlow(ctx,{project,position,plate:flowPlate,subject:layers?.subject,head:headPoint,screen,words:flow.hook?wordsOf(project).filter(word=>word.start<Math.max(4,flow.studio.hook.length)):[]});
    layers=undefined;
  }
  const flowKit=flowed&&(flow.studio.captions.style==='template'&&project.captionKit?flow.studio.captions.on&&{...project.captionKit,y:flowed.y}:flowCaption(flow.studio,flowed.y));
  const liveLayers=activeLayers(graphics(),position);
  pauseLayerVideos(position,screenActive,flow);
  const layerEnv={w,h,unit:Math.min(w,h),source:id=>sources.get(id),video:layerVideo,createCanvas:surfaceCanvas,
    face:headPoint?{x:headPoint.x,y:headPoint.y,height:headPoint.height||Math.min(w,h)*.2,confidence:.92}:undefined,
    snapshot:()=>{if(snapshotCanvas.width!==w||snapshotCanvas.height!==h){snapshotCanvas.width=w;snapshotCanvas.height=h;}const s=snapshotCanvas.getContext('2d');s.clearRect(0,0,w,h);s.drawImage(canvas,0,0);return snapshotCanvas;}};
  if(liveLayers.length)paintBand(ctx,liveLayers,'back',position,layerEnv);
  const media = Boolean(sw && sh && (!video || video.readyState >= 2));
  if (motion && motionUsesPlate(motion.motion)) layers=undefined;
  const motionOptions={hasSubject:Boolean(layers),hasMedia:media,photos:sample.map(asset=>sources.get(asset.id)).filter(Boolean)};
  if (motion) paintEditorial(ctx,motion,position,motionOptions);
  const matteTop=layers && (haloWanted || clip.personText!=='front');
  const earlySubject=Boolean(layers && !matteTop);
  if (earlySubject) {
    if(liveLayers.length)paintBand(ctx,liveLayers,'behind',position,layerEnv);
    ctx.drawImage(layers.subject,0,0);
  }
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
      if(flowed && !title.kit && !title.captionStyle){
        if(!flowKit)continue;
        const unit=Math.min(w,h),fitted=safeFit(.5,flowKit.y,.3,flowKit.size*unit/h);
        ctx.save();ctx.translate(w*fitted.x,clamp(h*fitted.y,unit*.08,h-unit*.08));
        paintWords(ctx,emphasise(timed),flowKit,elapsed,{unit,width:w});ctx.restore();
        continue;
      }
      const kit=title.kit || (project.captionKit && !title.captionStyle ? project.captionKit : null);
      if(kit && style!=='halo'){
        const unit=Math.min(w,h);
        const following=headPoint && ['captions','both'].includes(clip?.headMode);
        const behindPerson=layers && clip.personText!=='front';
        const y=following ? headPoint.y+(clip?.captionSide==='above'?-1:1)*(headPoint.height*.61+kit.size*unit*.9)
          : h*(kit.y ?? (behindPerson ? Math.min(.38,Math.max(.18,layers.bounds[1]+.09)) : .78));
        const fitted=following?{x:clamp(headPoint.x,w*.25,w*.75)/w,y:y/h}:safeFit(kit.x ?? .5,y/h,.3,kit.size*unit/h);
        ctx.save();
        ctx.translate(w*fitted.x,clamp(h*fitted.y,unit*.08,h-unit*.08));
        paintWords(ctx,timed,kit,elapsed,{unit,width:w});
        ctx.restore();
        continue;
      }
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
      const safeY=following?anchorY:h*safeFit(.5,anchorY/h,0,size*.75/h).y;
      const y=clamp(safeY+(fx.y||0),size*.75,h-size*.75);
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
  if (!earlySubject && liveLayers.length) paintBand(ctx,liveLayers,'behind',position,layerEnv);
  if (matteTop) ctx.drawImage(layers.subject,0,0);
  for(const halo of foregroundHalos)paintHeadHalo(ctx,{...halo,front:true});
  if (motion) paintEditorial(ctx,motion,position,{...motionOptions,front:true});
  if (liveLayers.length) paintBand(ctx,liveLayers,'front',position,layerEnv);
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
  if(transformSaved)ctx.restore();
  if (liveLayers.length) paintBand(ctx,liveLayers,'top',position,layerEnv);
  if (project.layout?.type && project.layout.type!=='none') {
    if(layoutCanvas.width!==w||layoutCanvas.height!==h){layoutCanvas.width=w;layoutCanvas.height=h;}
    const edited=layoutCanvas.getContext('2d');edited.clearRect(0,0,w,h);edited.drawImage(canvas,0,0);
    const raw=source && (!video || video.readyState>=2) ? source : null;
    ctx.save();ctx.setTransform(1,0,0,1,0,0);
    paintLayout(ctx,project.layout,layoutCanvas,raw,position,layerEnv);
    ctx.restore();
  }
  if(exportCanvas&&exportContext)exportContext.drawImage(canvas,0,0,exportCanvas.width,exportCanvas.height);
  if(clip?.grade&&colorGradeError())report('Color grade unavailable: '+colorGradeError());
  if(!colorPanel.hidden)drawRgbScope($('rgb-scope'),canvas);
  if(animation)keepPlayheadVisible();
  $('head').style.left = (position * pixels) + 'px';
  $('time').textContent = timecode(position);
  studio.onDraw?.(position);
}
function stop() {
  if (animation) cancelAnimationFrame(animation);
  animation = undefined;
  for (const video of layerVideos.values()) video.pause();
  syncSounds();
  activeVideo?.pause();
  setPlayIcon($('play'),false);
  $('play').setAttribute('aria-label','Play');
}
function keepPlayheadVisible() {
  const scroll=$('ruler').parentElement;
  const x=position*pixels,view=scroll.clientWidth,margin=24;
  if(x<scroll.scrollLeft+margin||x>scroll.scrollLeft+view-margin){
    scroll.scrollLeft=Math.max(0,Math.min(scroll.scrollWidth-view,x-view*.4));
  }
}
function seek(time,{scroll=true}={}) {
  position = Math.min(Math.max(0,time), Math.max(0,total() - .001));
  if (animation) {origin = performance.now() - position * 1000; syncSounds();}
  draw();
  if(scroll)keepPlayheadVisible();
}
function start(onEnd) {
  if (position >= total() - .02) position = 0;
  origin = performance.now() - position * 1000;
  setPlayIcon($('play'),true);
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
  const group = ['media','titles','motion','autocut','graphics','creative'].includes(name) ? ['media','titles','motion','autocut','graphics','creative'] : ['generate','edit','effects','person','color','audio','fusion','deliver'];
  for (const item of group) {
    $(item).hidden = item !== name;
    const button = document.querySelector('[data-tab="' + item + '"]');
    button.classList.toggle('current', item === name);
    button.setAttribute('aria-pressed',String(item === name));
  }
  if(name==='color')draw();
}
function renderAssets() {
  $('assets').replaceChildren();
  for (const asset of assets.values()) {
    if(['cliffs','island','ocean'].includes(asset.id)&&!project.clips.some(c=>c.asset===asset.id)&&!(project.layers||[]).some(c=>c.asset===asset.id))continue;
    const card = document.createElement('div');
    card.className = 'asset';
    const preview = document.createElement(asset.kind === 'video' ? 'video' : asset.kind === 'audio' ? 'div' : 'img');
    if (asset.kind === 'audio') {preview.textContent='♫';preview.className='audio-thumb';} else {preview.src = asset.url;if(asset.kind==='video'){preview.muted=true;preview.playsInline=true;preview.preload='metadata';if(demoAssets.some(a=>a.id===asset.id))preview.poster='/media/demo/'+(asset.id.endsWith('-a')?'a':'b')+'-poster.jpg';}}
    preview.setAttribute('aria-hidden','true');
    const label = document.createElement('span');
    label.textContent = asset.name;
    label.title = asset.name;
    const add = document.createElement('button');
    add.className = 'asset-add';
    add.textContent = 'Add at playhead';
    add.title = 'Insert ' + asset.name + ' at the playhead';
    add.onclick = () => addAtPlayhead(asset);
    card.append(preview,label,add);
    $('assets').append(card);
  }
}
function timelineTimeAtClientX(clientX) {
  const scroll=$('ruler').parentElement;
  const bounds=scroll.getBoundingClientRect();
  return Math.max(0,Math.min(total()-.001,(clientX-bounds.left+scroll.scrollLeft)/pixels));
}
function append(asset) {
  const start = Math.max(0,...project.clips.map(clip => clip.start + clip.length));
  const inserted=insertTimelineClip(project,assets,project.ratio,asset,start);
  if(!inserted)return report('The video track could not place this clip.');
  change(() => {
    project.clips=inserted.clips;
    selected=inserted.id;
    position=inserted.start;
  });
  report(asset.name + ' added to the end of the timeline.');
}
function addAudioCue(asset,start=position){
  const cue={id:crypto.randomUUID(),sound:'file',asset:asset.id,start,length:Math.max(.1,asset.duration||1),gain:.8};
  change(()=>{project.sounds=[...sounds(),cue];selected=cue.id;});
  void decodeAudioAsset(asset).catch(()=>report('This audio file could not be decoded.'));
  report(asset.name+' added to the sound lane at '+timecode(start)+'.');
}
async function ensureCreativeAsset(info){
  const id=info.id;
  if(!id||!/^[a-f0-9]{20}$/.test(id))throw new Error('This catalog asset has an invalid identifier.');
  const kind=['sound_effect','music'].includes(info.kind)?'audio':(['mp4','webm'].includes(info.format)?'video':'image');
  const asset={id,name:info.title,kind,url:`/api/asset-library/${encodeURIComponent(id)}`,duration:5,libraryAssetId:id};
  if(!assets.has(id)){
    try{await load(asset);}catch(error){sources.delete(id);throw error;}
    const source=sources.get(id);
    if(kind==='audio'||kind==='video')asset.duration=source?.duration||5;
    if(!Number.isFinite(asset.duration)||asset.duration<=0||asset.duration>3600)throw new Error('This asset has an unsupported duration.');
    assets.set(id,asset);
  }
  return assets.get(id);
}
async function useCreativeAsset(info){
  if(exporting)throw new Error('Wait for the current export to finish.');
  if(info.kind==='reference'){
    window.open(`/api/asset-library/${encodeURIComponent(info.id)}`,'_blank','noopener,noreferrer');return;
  }
  if(info.kind==='font'){
    const response=await fetch(`/api/asset-library/${encodeURIComponent(info.id)}`);
    if(!response.ok)throw new Error('Could not download this font.');
    const bytes=await response.arrayBuffer();
    const font=await registerUserFont(info.title,bytes);
    if(db)await stored('readwrite',store=>store.put({name:info.title,blob:new Blob([bytes])},'font:'+font.id));
    report(`${font.family} is ready in the text and subtitle font menus.`);return;
  }
  if(info.kind==='lut'){
    const clip=project.clips.find(item=>item.id===selected)||project.clips.find(item=>position>=item.start&&position<item.start+item.length);
    if(!clip)throw new Error('Add or select a video clip before applying a LUT.');
    const response=await fetch(`/api/asset-library/${encodeURIComponent(info.id)}`);
    if(!response.ok)throw new Error('Could not download this LUT.');
    const cube={id:info.id,name:info.title,...parseCube(await response.text())};
    if(db)await stored('readwrite',store=>store.put(cube,'lut:'+cube.id));
    registerColorCube(cube);
    change(()=>{clip.grade={...defaultColorGrade(),...(clip.grade||{}),lutId:cube.id,lutName:cube.name,lutAmount:1};selected=clip.id;});
    tab('color');report(`${info.title} applied to the selected clip.`);return;
  }
  const asset=await ensureCreativeAsset(info);
  if(asset.kind==='audio'){
    const cue={id:crypto.randomUUID(),sound:'file',asset:asset.id,start:position,length:asset.duration,gain:info.kind==='music'?.65:.8,libraryAssetId:info.id,libraryAssetInfo:info,music:info.kind==='music'};
    change(()=>{project.sounds=[...sounds(),cue];selected=cue.id;});
    void decodeAudioAsset(asset).catch(()=>report(`${info.title} could not be decoded by this browser.`));
    tab('audio');report(`${info.title} added to the audio track at ${timecode(position)}.`);return;
  }
  if(['motion_graphic','design_asset'].includes(info.kind)){
    const type=asset.kind==='video'?'video':'image';
    const layer=createLayer(type,position,{name:info.title,asset:asset.id,libraryAssetId:info.id,libraryAssetInfo:info,
      w:info.kind==='design_asset'?.32:.62,h:info.kind==='design_asset'?.32:.62,x:.5,y:.5,z:'front',opacity:1,
      enter:{preset:'fade',duration:.2},exit:{preset:'fade',duration:.2}});
    change(()=>{project.layers=[...graphics(),layer];selected=layer.id;});
    tab('edit');report(`${info.title} added as an editable graphics layer.`);return;
  }
}
function addAtPlayhead(asset) {
  if (exporting) return;
  if (asset.kind === 'audio') return addAudioCue(asset);
  const inserted=insertTimelineClip(project,assets,project.ratio,asset,position);
  if(!inserted)return report('The video track could not place this clip here.');
  change(() => {
    project.clips=inserted.clips;
    selected=inserted.id;
    position=inserted.start;
  });
  tab('edit');
  report(asset.name + ' inserted at ' + timecode(position) + '.');
}
function renderTrack(id, items) {
  const track = $(id);
  track.replaceChildren();
  for (const item of items) {
    const asset = assets.get(item.asset);
    const segment = document.createElement('button');
    segment.className = 'segment' + (id === 'graphics-track' ? ' graphic' : id === 'person-track' ? ' person' : item.sound ? ' sound' : item.motion || item.frame ? ' motion' : asset ? '' : ' title') + (item.id === selected ? ' selected' : '');
    segment.textContent = id === 'graphics-track' ? (item.type==='text' ? item.text : item.name || item.type) : id === 'person-track' ? 'Person matte' : item.sound
      ? (soundStyles.find(([kind])=>kind===item.sound)?.[1] ?? assets.get(item.asset)?.name ?? 'Audio') : asset?.name ?? item.text?.replaceAll('|',' / ') ?? 'Unavailable media';
    segment.title=segment.textContent || '';
    segment.style.left = item.start * pixels + 'px';
    segment.style.width = Math.max(item.sound ? 12 : 4,item.length * pixels) + 'px';
    if (id !== 'person-track' && asset?.kind === 'image' && sample.includes(asset)) segment.style.backgroundImage = 'linear-gradient(#0005,#0009),url(' + asset.url + ')';
    if ((id === 'sound-track' && asset) || (id === 'video-track' && asset?.kind === 'video')) waveformBackground(segment,item,asset,id==='video-track');
    segment.onclick = event => {
      if (movedSegments.has(segment)) { movedSegments.delete(segment); return; }
      if (exporting) return;
      selected = item.id;
      seek(event.detail ? timelineTimeAtClientX(event.clientX) : item.start,{scroll:event.detail===0});
      refresh();
      if (id === 'person-track') tab('person');
      else if (id === 'graphics-track') tab('edit');
      else if (!asset || ($('effects').hidden && $('person').hidden)) tab('edit');
    };
    if (id !== 'person-track') installSegmentGestures(segment,id,item,asset);
    track.append(segment);
  }
}
const waveformCache=new Map(),waveformPending=new Set();
function waveformBackground(segment,item,asset,overlay){
  const buffer=decodedAudio.get(asset.id);
  if(!buffer){
    if(!waveformPending.has(asset.id)){waveformPending.add(asset.id);void decodeAudioAsset(asset).then(()=>refresh()).catch(()=>{});}
    return;
  }
  const width=Math.max(12,Math.min(4000,Math.round(item.length*pixels))),speed=item.sound?1:clipSpeed(item);
  const from=item.offset||0,to=from+item.length*speed,key=[asset.id,width,from,to].join(':');
  let url=waveformCache.get(key);
  if(!url){
    const data=buffer.getChannelData(0),peaks=waveformPeaks(data,buffer.sampleRate,Math.ceil(width/2),from,to);
    const c=document.createElement('canvas');c.width=width;c.height=44;const g=c.getContext('2d');
    g.fillStyle=overlay?'rgba(160,240,255,.5)':'rgba(255,214,120,.75)';
    peaks.forEach((v,i)=>{const hgt=Math.max(1,Math.min(1,v*1.4)*40);g.fillRect(i*2,22-hgt/2,1.4,hgt);});
    url=c.toDataURL();if(waveformCache.size>300)waveformCache.clear();waveformCache.set(key,url);
  }
  segment.style.backgroundImage=(overlay?'':'linear-gradient(#0004,#0004),')+'url('+url+')';
  segment.style.backgroundSize='100% 100%';
  segment.classList.add('has-wave');
}
const movedSegments = new WeakSet();
function installSegmentGestures(segment,trackId,item,asset) {
  const videoClip = trackId === 'video-track';
  const editable = videoClip || trackId === 'title-track' || trackId === 'sound-track' || trackId === 'graphics-track';
  if (!editable) return;
  if (item.length > .3) {
    for (const edge of ['left','right']) {
      const handle = document.createElement('span');
      handle.className = 'trim-handle ' + edge;
      handle.setAttribute('role','slider');
      const edgeTime=edge==='left'?item.start:item.start+item.length;
      handle.setAttribute('aria-valuenow',edgeTime.toFixed(2));handle.setAttribute('aria-valuemin','0');handle.setAttribute('aria-valuemax',String(Math.max(edgeTime,total()).toFixed(2)));handle.setAttribute('aria-valuetext',timecode(edgeTime));
      handle.tabIndex = 0;
      handle.setAttribute('aria-label',(edge === 'left' ? 'Trim start of ' : 'Trim end of ') + (asset?.name || item.text || 'clip'));
      handle.title = edge === 'left' ? 'Drag to trim the start' : 'Drag to trim the end';
      handle.onkeydown = event => {
        if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        trimItem(trackId,item,edge,(event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 1 : .1));
      };
      handle.onpointerdown = event => {
        if (exporting || event.button !== 0) return;
        event.preventDefault();event.stopPropagation();
        handle.setPointerCapture(event.pointerId);
        const initial = {x:event.clientX,start:item.start,length:item.length,offset:item.offset||0};
        let delta = 0;
        const move = e => {
          delta = (e.clientX-initial.x)/pixels;
          let nextStart=initial.start,nextLength=initial.length;
          if (edge === 'right') {
            const max=videoClip ? (item.freeze?300:Math.max(.1,((asset?.duration||initial.length)-initial.offset)/clipSpeed(item))) : 300;
            nextLength=Math.max(.1,Math.min(max,initial.length+delta));
          } else if(videoClip) {
            const index=project.clips.indexOf(item);
            const previous=project.clips[index-1];
            const earliest=previous ? previous.start+previous.length : 0;
            const min=Math.max(-initial.offset,earliest-initial.start);
            delta=Math.max(min,Math.min(initial.length-.1,delta));
            nextStart=initial.start+delta;nextLength=initial.length-delta;
          } else {
            delta=Math.max(-initial.start,Math.min(initial.length-.1,delta));
            nextStart=initial.start+delta;nextLength=initial.length-delta;
          }
          segment.style.left=nextStart*pixels+'px';
          segment.style.width=Math.max(4,nextLength*pixels)+'px';
        };
        const finish = e => {
          handle.onpointermove=null;handle.onpointerup=null;handle.onpointercancel=null;
          const actual=(e.clientX-initial.x)/pixels;
          if (Math.abs(actual)<.015) return;
          trimItem(trackId,item,edge,delta);
          movedSegments.add(segment);
        };
        handle.onpointermove=move;handle.onpointerup=finish;handle.onpointercancel=finish;
      };
      segment.append(handle);
    }
  }
  segment.onpointerdown = event => {
    if (exporting || event.button !== 0 || event.target.classList?.contains('trim-handle')) return;
    const initialX=event.clientX,initialStart=item.start;
    let moved=false, latest=initialStart;
    segment.setPointerCapture(event.pointerId);
    segment.onpointermove=e=>{
      const delta=(e.clientX-initialX)/pixels;
      if (!moved && Math.abs(e.clientX-initialX)<4) return;
      moved=true;latest=Math.max(0,initialStart+delta);
      segment.style.left=latest*pixels+'px';
    };
    const finish=()=>{
      segment.onpointermove=null;segment.onpointerup=null;segment.onpointercancel=null;
      if (!moved) return;
      if (videoClip) {
        const clips=moveTimelineClip(project,assets,project.ratio,item.id,latest);
        if(!clips)return report('The move could not be placed on the video track.');
        change(()=>{
          project.clips=clips;
          selected=item.id;
          position=clips.find(clip=>clip.id===item.id)?.start??latest;
        });
        report('Clip moved.');
      } else {
        change(()=>{item.start=latest;selected=item.id;});
        report('Timeline item moved.');
      }
      movedSegments.add(segment);
    };
    segment.onpointerup=finish;segment.onpointercancel=finish;
  };
}
function trimItem(trackId,item,edge,delta) {
  if (exporting || Math.abs(delta)<.015) return;
  if (trackId==='video-track') {
    const index=project.clips.indexOf(item);
    if (index<0) return;
    const asset=assets.get(item.asset);
    if (edge==='right') {
      const max=item.freeze?300:sourceRoom(item);
      delta=clamp(delta,.1-item.length,max-item.length);
    } else {
      const previous=project.clips[index-1];
      const earliest=previous?previous.start+previous.length:0;
      delta=clamp(delta,Math.max(-item.offset,earliest-item.start),item.length-.1);
    }
    if(Math.abs(delta)<.01)return;
    const clips=trimTimelineClip(project,assets,project.ratio,item.id,edge,delta);
    if(!clips)return report('The clip could not be trimmed at that position.');
    change(()=>{project.clips=clips;selected=item.id;});
  } else {
    const actual=edge==='right'?Math.max(.1,item.length+delta)-item.length:Math.max(-item.start,Math.min(item.length-.1,delta));
    if(Math.abs(actual)<.01)return;
    change(()=>{
      if(edge==='right')item.length=Math.max(.1,item.length+actual);
      else {item.start+=actual;item.length-=actual;}
      selected=item.id;
    });
  }
  report(edge==='left'?'Clip start trimmed.':'Clip end trimmed.');
}
function inspect() {
  const clip = project.clips.find(item => selected === item.id);
  const title = project.titles.find(item => selected === item.id);
  const sound = sounds().find(item=>item.id===selected);
  const graphic = graphics().find(item=>selected===item.id);
  const item = clip ?? title ?? sound ?? graphic;
  const container = $('properties');
  container.replaceChildren();
  container.className = 'fields';
  if (graphic) { graphicsUI.inspectLayer(container,graphic); return; }
  if (!item) {
    container.textContent = 'Select a clip, title, graphic or sound on the timeline.';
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
    if(title.caption) graphicsUI.inspectCaptionStyle(container,title);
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
    if(clip){
      const limit=clip.freeze?300:Math.min(300,sourceRoom(clip));
      const next=Math.max(.1,Math.min(limit,value));
      const clips=trimTimelineClip(project,assets,project.ratio,clip.id,'right',next-clip.length);
      if(clips)project.clips=clips;else report('The clip could not be trimmed to that duration.');
    } else item.length=value;
  },{min:.1,max:clip ? (clip.freeze?300:Math.min(300,sourceRoom(clip))) : 300,step:'any',required:true});
  if (clip && assets.get(clip.asset)?.kind==='video') {
    addSelect(container,'Speed',String(clipSpeed(clip)),[['0.25','0.25× slow motion'],['0.5','0.5×'],['0.75','0.75×'],['1','1× normal'],['1.25','1.25×'],['1.5','1.5×'],['2','2×'],['3','3×'],['4','4×']],value=>{
      const next=Number(value),previous=clipSpeed(clip);
      const length=Math.max(.1,clip.length*previous/next);
      clip.speed=next;
      const clips=trimTimelineClip(project,assets,project.ratio,clip.id,'right',length-clip.length);
      if(clips)project.clips=clips.map(item=>item.id===clip.id?{...item,speed:next}:item);
    });
    addSelect(container,'Freeze frame',clip.freeze?'on':'off',[['off','Play normally'],['on','Hold the first frame']],value=>{clip.freeze=value==='on';});
  }
  if (clip) field('Source in (seconds)','number',clip.offset,value => {
    const duration=assets.get(clip.asset)?.duration??clip.length;
    const nextOffset=Math.max(0,Math.min(duration-.1,value));
    const clips=trimTimelineClip(project,assets,project.ratio,clip.id,'left',nextOffset-clip.offset);
    if(clips)project.clips=clips;else report('The source in point could not be moved there.');
  },{min:0,max:Math.max(0,(assets.get(clip.asset)?.duration ?? clip.length)-.1),step:'any',required:true});
  if (clip) {
    const index = project.clips.indexOf(clip);
    if (index > 0) {
      addSelect(container,'Transition into this clip',clip.transition?.type || 'none',transitionKinds,value=>{clip.transition={duration:.4,...clip.transition,type:value};});
      if (clip.transition?.type && clip.transition.type!=='none') field('Transition duration (s)','number',clip.transition.duration ?? .4,value=>{clip.transition={...clip.transition,duration:value};},{min:.04,max:3,step:.01});
    }
    addSelect(container,'Shape mask',clip.mask?.shape || 'none',maskShapes,value=>{clip.mask={...defaultMask,...clip.mask,shape:value};});
    if (clip.mask?.shape && clip.mask.shape!=='none') {
      field('Mask width (%)','number',Math.round((clip.mask.w??.7)*100),value=>{clip.mask={...clip.mask,w:value/100};},{min:5,max:200,step:1});
      field('Mask height (%)','number',Math.round((clip.mask.h??.7)*100),value=>{clip.mask={...clip.mask,h:value/100};},{min:5,max:200,step:1});
      field('Mask grows in over (s)','number',clip.mask.reveal??0,value=>{clip.mask={...clip.mask,reveal:value};},{min:0,max:10,step:.05});
      field('Background behind mask','color',clip.mask.background||'#d9d9dc',value=>{clip.mask={...clip.mask,background:value};});
      if (clip.mask.shape==='text') field('Mask text','text',clip.mask.text||'STYLE',value=>{clip.mask={...clip.mask,text:value};},{maxLength:40});
      addSelect(container,'Invert mask',clip.mask.invert?'yes':'no',[['no','Show video inside'],['yes','Show video outside']],value=>{clip.mask={...clip.mask,invert:value==='yes'};});
    }
    for (const [label, direction] of [['Move earlier',-1],['Move later',1]]) {
      const neighbor = index + direction;
      const button = document.createElement('button');
      button.textContent = label;
      button.disabled = neighbor < 0 || neighbor >= project.clips.length;
      button.onclick = () => {
        const next=project.clips[neighbor];
        const target=direction<0?next.start:next.start+next.length;
        const clips=moveTimelineClip(project,assets,project.ratio,clip.id,target);
        if(!clips)return report('That clip cannot be moved there.');
        change(()=>{project.clips=clips;selected=clip.id;position=clips.find(item=>item.id===clip.id)?.start??target;});
      };
      container.append(button);
    }
  }
}
let effectView = "presets";
function renderEffects() {
  const clip = project.clips.find(item => item.id === selected);
  const controls = $('effect-controls');
  const list = $('effect-list');
  controls.replaceChildren();
  unmountPresetGallery(list);
  if (!clip) {
    $('effects').querySelector('.effect-view-switch')?.remove();
    list.hidden=false;list.replaceChildren();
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
  if(active){
    for(const [key,title] of [['effectStart','Start (clip seconds)'],['effectDuration','Duration (seconds, blank to end)'],...(active.id==='blackout'?[['effectWord','Trigger word (timed captions)']]:[])]){
      const label=document.createElement('label'),input=document.createElement('input');
      input.type=key==='effectWord'?'text':'number';input.min='0';input.step='.01';input.value=clip[key]??'';
      input.onchange=()=>change(()=>{clip[key]=input.type==='text'?input.value.trim():Math.max(0,Number(input.value)||0);});
      label.append(title,input);controls.append(label);
    }
  }
  if (['green','paper','phone','orbit'].includes(active?.id)) {
    const label = document.createElement('label');
    const selector = document.createElement('select');
    selector.append(new Option('Preset background',''));
    for (const asset of assets.values()) if (['image','video'].includes(asset.kind)) selector.append(new Option(asset.name,asset.id));
    selector.value = clip.effectBackground || '';
    selector.onchange = () => change(() => {clip.effectBackground = selector.value;});
    label.append('Image or video source',selector);
    controls.append(label);
  }
  const settings=document.createElement('section');settings.className='effect-settings';
  if(controls.childNodes.length){const h=document.createElement('h3');h.textContent=active.name;settings.append(h,...controls.childNodes); }
  const looks=document.createElement('section');looks.className='look-stack';
  const groupDefinitions=[
    ['Distortion & motion',['rgb-split','glitch','echo','wave','mirror','shake','zoom-pulse']],
    ['Color & texture',['halftone','duotone','bw','film','cool','poster','blur']]
  ];
  const lookIcons={'rgb-split':'layers',glitch:'flash',halftone:'graphics',duotone:'color',echo:'duplicate',wave:'wave',mirror:'split',bw:'effects',film:'film',cool:'snow',poster:'image',blur:'focus',shake:'motion','zoom-pulse':'zoom'};
  for(const [groupName,ids] of groupDefinitions){
    const group=document.createElement('section');group.className='look-group';
    const heading=document.createElement('h3');heading.textContent=groupName;group.append(heading);looks.append(group);
    for(const [id,name] of clipLooks.filter(([id])=>ids.includes(id))){
    const look=(clip.looks||[]).find(item=>item.id===id);
    const card=document.createElement('div');card.className='look-row'+(look?' enabled':'');
    const row=document.createElement('label');row.className='look-toggle';
    const badge=document.createElement('span');badge.className='look-icon';badge.innerHTML=icon(lookIcons[id]||'effects',{size:17});
    const title=document.createElement('span');title.className='look-title';title.textContent=name;
    const check=document.createElement('input');check.type='checkbox';check.checked=Boolean(look);check.setAttribute('aria-label',name);
    check.onchange=()=>change(()=>{
      clip.looks=(clip.looks||[]).filter(item=>item.id!==id);
      if(check.checked)clip.looks.push({id,amount:.5,...lookDefaults[id]});
      if(!clip.looks.length)delete clip.looks;
    });
    row.append(badge,title,check);card.append(row);group.append(card);
    if(look){
      const params=document.createElement('div');params.className='look-params';
      let editing=false;
      const amount=rangeControl(params,'Intensity',look.amount??.5,0,1,.01,value=>{if(!editing){recordEdit();editing=true;}look.amount=value;draw();},()=>{editing=false;void save();},value=>Math.round(Number(value)*100)+'%');
      amount.setAttribute('aria-label',name+' intensity');
      if(lookDefaults[id]){const colors=document.createElement('div');colors.className='look-colors';colorField(colors,'Shadows',look.color,value=>{look.color=value;});colorField(colors,'Highlights',look.color2,value=>{look.color2=value;});params.append(colors);}
      card.append(params);
    }
    }
  }
  const modeBar=document.createElement('div');modeBar.className='effect-view-switch';
  const presetsButton=document.createElement('button'),stackButton=document.createElement('button');
  presetsButton.textContent='Effect presets';presetsButton.dataset.icon='effects';
  stackButton.textContent='Stackable looks'+(clip.looks?.length?' ('+clip.looks.length+')':'');stackButton.dataset.icon='layers';
  modeBar.append(presetsButton,stackButton);
  const setView=view=>{effectView=view;list.hidden=view!=='presets';settings.hidden=view!=='presets'||!active;looks.hidden=view!=='stack';for(const [key,btn] of [['presets',presetsButton],['stack',stackButton]])btn.setAttribute('aria-pressed',String(view===key));};
  presetsButton.onclick=()=>{setView('presets');$('effects').scrollTop=0;};stackButton.onclick=()=>{setView('stack');$('effects').scrollTop=0;};
  $('effects').querySelector('.effect-view-switch')?.remove();
  list.before(modeBar);controls.append(settings,looks);setView(effectView);
  mountPresetGallery(list,{
    items:[{id:'',name:'None',description:'Remove the clip effect.'},...effects],
    selected:clip.effect||'',busy:()=>Boolean(animation||exporting),
    onChoose:({id,name})=>{
      if(exporting||(clip.effect||'')===id)return;
      change(()=>{
        delete clip.effectStart;delete clip.effectDuration;delete clip.effectWord;
        clip.effect=id;delete clip.effectText;delete clip.effectBackground;
        if(!animation)position=clip.start+(id==='through'?Math.max(0,clip.length-.14):Math.min(.95,clip.length/2));
      });
      [...list.querySelectorAll('[data-preset-id]')].find(item=>item.dataset.presetId===id)?.focus({preventScroll:true});
      report(id?name+' applied.':'Effect removed.');
    }
  });
}
function colorField(parent,label,value,edit){
  const wrapper=document.createElement('label');const input=document.createElement('input');input.type='color';input.value=value;
  input.onchange=()=>change(()=>edit(input.value));wrapper.append(label,input);parent.append(wrapper);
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
  const matteStatus=document.createElement('small');matteStatus.id='person-layer-status';matteStatus.textContent='Person matte will appear in the preview.';matteStatus.className='grade-note';panel.append(matteStatus);
  toggle('Draw circle behind person',Boolean(clip.personCircle || clip.effect === 'doodle'),value => {
    clip.personCircle = value;
    if (!value && clip.effect === 'doodle') clip.effect = '';
  });
  toggle('Place text behind person',clip.personText !== 'front',value => {clip.personText=value ? 'back' : 'front';});
  const label = document.createElement('label');
  const select = document.createElement('select');
  select.append(new Option('Original background',''),new Option('Blurred background (portrait focus)','blur'),new Option('Black and white background','grey'),new Option('Studio gradient','studio'),new Option('Person on black','black'),new Option('Person on cream','cream'),new Option('Person on a colour','color'));
  for (const asset of assets.values()) if (asset.kind === 'image') select.append(new Option(asset.name,asset.id));
  select.value = clip.personBackdrop || '';
  select.onchange = () => change(() => {clip.personBackdrop=select.value;});
  label.append('Background layer',select);
  panel.append(label);
  if(clip.personBackdrop==='color')colorField(panel,'Background colour',clip.personBackdropColor||'#111111',value=>{clip.personBackdropColor=value;});
  if(clip.personBackdrop==='blur'){
    const blurLabel=document.createElement('label');blurLabel.textContent='Background blur';
    const blur=document.createElement('input');blur.type='range';blur.min='.005';blur.max='.08';blur.step='.005';blur.value=clip.personBlur??.025;
    blur.onchange=()=>change(()=>{clip.personBlur=Number(blur.value);});blurLabel.append(blur);panel.append(blurLabel);
  }
  const sticker=document.createElement('button');sticker.textContent='Make sticker from this frame';
  sticker.title='Cuts the person out of the current frame with a white die-cut border and adds it as an image layer';
  sticker.onclick=async()=>{
    if(!tracked(clip))return report('Turn on the person cut-out for this clip, pause on a frame, then make the sticker.');
    draw();
    if(!lastCutout||lastCutout.clip!==clip.id)return report('No person found on this frame yet. Wait for person detection, then try again.');
    const make=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
    const result=makeSticker(lastCutout.canvas,make,{color:clip.stickerColor||'#ffffff'});
    if(!result)return report('No person found on this frame.');
    const blob=await new Promise(resolve=>result.toBlob(resolve,'image/png'));
    const name='Sticker '+timecode(position).replace(':','m')+'.png';
    const asset=await importAsset(new File([blob],name,{type:'image/png'}),name,{place:false});
    const layer=createLayer('image',position,{asset:asset.id,name:'Sticker',w:.34,x:.72,y:.7,rotation:-6,length:2.5,enter:{preset:'pop',duration:.25}});
    change(()=>{project.layers=[...graphics(),layer];selected=layer.id;});
    tab('edit');report('Sticker added as an image layer. It is also in your media for reuse.');
  };
  panel.append(sticker);
  toggle('Silhouette (fill the person with a colour)',Boolean(clip.personFill),value=>{clip.personFill=value;});
  if(clip.personFill)colorField(panel,'Silhouette colour',clip.personFillColor||'#000000',value=>{clip.personFillColor=value;});
  if(clip.personBackdrop){
    addSelect(panel,'Matte transition',clip.personTransitionStyle||'fade',[
      ['fade','Crossfade to background'],['cut','Cut to background'],
    ],value=>{clip.personTransitionStyle=value;});
    const transitionLabel=document.createElement('label');transitionLabel.textContent='Crossfade length · seconds';
    const transition=document.createElement('input');transition.type='range';transition.min='.08';transition.max='1';transition.step='.02';transition.value=clip.personTransition??.28;
    transition.onchange=()=>change(()=>{clip.personTransition=Number(transition.value);});
    transitionLabel.append(transition);panel.append(transitionLabel);
    const tip=document.createElement('small');tip.className='grade-note';tip.textContent='The matte softens its edge and holds briefly if segmentation misses a frame.';panel.append(tip);
  }
}
function renderColorControls(){
  const panel=$('color-controls');
  const filmGallery=panel.querySelector('.film-preview-gallery')||document.createElement('div');
  unmountPresetGallery(filmGallery);
  panel.replaceChildren();
  const clip=project.clips.find(item=>item.id===selected);
  const reset=$('reset-grade');
  reset.disabled=!clip?.grade;
  reset.onclick=()=>{if(clip?.grade)change(()=>{delete clip.grade;});};
  if(!clip){panel.textContent='Select a video or image clip to grade its color.';return;}
  const grade={...defaultColorGrade(),...(clip.grade||{})};
  let editing=false;
  const begin=()=>{
    if(editing)return;
    history.push(structuredClone(project));
    if(history.length>50)history.shift();
    editing=true;$('undo').disabled=false;
  };
  const update=(key,value)=>{
    begin();clip.grade={...defaultColorGrade(),...(clip.grade||{}),[key]:value};draw();
  };
  const finish=()=>{if(editing){editing=false;void save();}};
  const section=(title)=>{
    const group=document.createElement('section');group.className='grade-section';
    const heading=document.createElement('h3');heading.textContent=title;group.append(heading);panel.append(group);return group;
  };
  const range=(parent,label,key,min,max,step,format=value=>Number(value).toFixed(2),compact=false)=>{
    const row=document.createElement('label');row.className='grade-range'+(compact?' compact':'');
    const heading=document.createElement('span');heading.textContent=label;
    const input=document.createElement('input');input.type='range';input.min=min;input.max=max;input.step=step;input.value=grade[key];
    const output=document.createElement('output');output.textContent=format(input.value);
    input.oninput=()=>{output.textContent=format(input.value);update(key,Number(input.value));};
    input.onchange=finish;
    row.append(heading,input,output);parent.append(row);return row;
  };
  const actions=document.createElement('div');actions.className='grade-actions';
  const copy=document.createElement('button');copy.textContent='Copy grade';copy.onclick=()=>{gradeClipboard=structuredClone(grade);panel.querySelector('.paste-grade').disabled=false;report('Color grade copied.');};
  const paste=document.createElement('button');paste.className='paste-grade';paste.textContent='Paste grade';paste.disabled=!gradeClipboard;
  paste.onclick=()=>{if(gradeClipboard)change(()=>{clip.grade=structuredClone(gradeClipboard);});};
  actions.append(copy,paste);panel.append(actions);
  const presetRow=document.createElement('label');presetRow.className='grade-preset';
  const presetSelect=document.createElement('select');
  for(const [id,name] of [['','Apply a look preset'],['neutral','Neutral'],['warm','Warm film'],['teal','Teal shadows'],['night','Cool night'],['mono','Monochrome'],...filmGrades.map(([name])=>[name,name])])presetSelect.append(new Option(name,id));
  presetSelect.onchange=()=>{
    const looks={...Object.fromEntries(filmGrades),
      neutral:defaultColorGrade(),
      warm:{...defaultColorGrade(),temperature:.24,contrast:1.08,saturation:.96,liftColor:'#ffd6a1',liftTint:.18},
      teal:{...defaultColorGrade(),contrast:1.12,saturation:1.08,liftColor:'#80d8d0',liftTint:.24,gainColor:'#ffd4a1',gainTint:.08},
      night:{...defaultColorGrade(),exposure:-.38,temperature:-.28,saturation:.84,contrast:1.12,gamma:1.08},
      mono:{...defaultColorGrade(),saturation:0,contrast:1.08},
    };
    if(looks[presetSelect.value])change(()=>{clip.grade={...looks[presetSelect.value]};});
  };
  presetRow.append('Look preset',presetSelect);panel.append(presetRow);
  const filmHeading=document.createElement('h3');filmHeading.className='film-preview-heading';filmHeading.textContent='Cinematic looks';
  filmGallery.className='film-preview-gallery';panel.append(filmHeading,filmGallery);
  mountPresetGallery(filmGallery,{
    kind:'grade',items:filmGrades.map(([name,grade])=>({id:name,name,grade})),
    selected:clip.grade?.film,busy:()=>Boolean(animation||exporting),
    onChoose:({id,grade})=>{
      if(exporting)return;
      change(()=>{clip.grade={...grade};});
      [...filmGallery.querySelectorAll('[data-preset-id]')].find(item=>item.dataset.presetId===id)?.focus({preventScroll:true});
      report(id+' applied.');
    }
  });
  const scopeSection=section('RGB SCOPE');
  const scope=document.createElement('canvas');scope.id='rgb-scope';scope.width=320;scope.height=112;scope.className='rgb-scope';scope.setAttribute('aria-label','RGB histogram of the graded preview');scopeSection.append(scope);
  const scopeLegend=document.createElement('p');scopeLegend.className='scope-legend';scopeLegend.textContent='Output levels · shadows to highlights';scopeSection.append(scopeLegend);
  const primary=section('PRIMARY ADJUSTMENTS');
  range(primary,'Exposure · stops','exposure',-4,4,.01,value=>`${Number(value).toFixed(2)} stops`);
  range(primary,'Contrast','contrast',0,2,.01);
  range(primary,'Pivot','pivot',.1,.9,.005);
  range(primary,'Saturation','saturation',0,2,.01);
  range(primary,'Vibrance','vibrance',-1,1,.01);
  range(primary,'Hue rotate','hue',-180,180,1,value=>`${Math.round(value)}°`);
  range(primary,'Temperature','temperature',-1,1,.01);
  range(primary,'Tint','tint',-1,1,.01);
  const wheels=section('LIFT · GAMMA · GAIN');
  wheels.classList.add('wheel-grid');
  for(const [name,colorKey,levelKey,levelMin,levelMax,tintKey,tintLabel] of [
    ['Lift · shadows','liftColor','lift',-.2,.2,'liftTint','Tint amount'],
    ['Gamma · midtones','gammaColor','gamma',.5,2,'gammaTint','Tint amount'],
    ['Gain · highlights','gainColor','gain',.5,1.5,'gainTint','Tint amount'],
  ]){
    const card=document.createElement('div');card.className='wheel-card';
    const title=document.createElement('span');title.textContent=name;
    const picker=document.createElement('input');picker.type='color';picker.value=grade[colorKey];picker.setAttribute('aria-label',name+' color wheel tint');
    picker.oninput=()=>update(colorKey,picker.value);picker.onchange=finish;
    card.append(title,picker);
    range(card,name.split(' · ')[0],levelKey,levelMin,levelMax,.01,value=>Number(value).toFixed(2),true);
    range(card,tintLabel,tintKey,0,1,.01,value=>Number(value).toFixed(2),true);
    wheels.append(card);
  }
  const lutSection=section('3D LUT');
  const lutSelect=document.createElement('select');lutSelect.setAttribute('aria-label','Select a 3D LUT');
  lutSelect.append(new Option('No LUT',''));
  for(const cube of colorCubes())lutSelect.append(new Option(`${cube.name} · ${cube.size}³`,cube.id));
  if(grade.lutId&&!colorCube(grade.lutId)){const missing=new Option(`${grade.lutName||'Selected LUT'} · missing`,grade.lutId);lutSelect.append(missing);}
  lutSelect.value=grade.lutId||'';
  lutSelect.onchange=()=>change(()=>{
    const cube=colorCube(lutSelect.value);
    clip.grade={...defaultColorGrade(),...(clip.grade||{}),lutId:lutSelect.value||undefined,lutName:cube?.name};
  });
  lutSection.append(lutSelect);
  if(grade.lutId)range(lutSection,'LUT strength','lutAmount',0,1,.01,value=>`${Math.round(value*100)}%`);
  const file=document.createElement('input');file.type='file';file.accept='.cube,text/plain';file.hidden=true;
  file.onchange=async()=>{
    const chosen=file.files?.[0];if(!chosen)return;
    try{
      if(chosen.size>8*1024*1024)throw new Error('Choose a .cube LUT smaller than 8 MB.');
      const parsed=parseCube(await chosen.text()),id=crypto.randomUUID();
      const cube={id,name:chosen.name,size:parsed.size,domainMin:parsed.domainMin,domainMax:parsed.domainMax,data:parsed.data};
      if(db)await stored('readwrite',store=>store.put(cube,'lut:'+id));
      registerColorCube(cube);
      change(()=>{clip.grade={...defaultColorGrade(),...(clip.grade||{}),lutId:id,lutName:chosen.name,lutAmount:1};});
      report(`${chosen.name} imported and applied.`);
    }catch(error){report(error.message);}
    finally{file.value='';}
  };
  const importButton=document.createElement('button');importButton.textContent='Import .cube LUT';importButton.onclick=()=>file.click();
  const exportButton=document.createElement('button');exportButton.textContent='Export grade as .cube';
  exportButton.onclick=()=>{
    try{
      const cube=colorCube(grade.lutId),contents=bakeCube(grade,cube,17);
      const url=URL.createObjectURL(new Blob([contents],{type:'text/plain'}));
      const name=(assets.get(clip.asset)?.name||'style-my-video').replace(/\.[^.]+$/,'').replace(/[^\p{L}\p{N}]+/gu,'-')||'style-my-video';
      const link=document.createElement('a');link.href=url;link.download=name+'-look.cube';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),30_000);report('Grade exported as a 17-point .cube LUT.');
    }catch(error){report(error.message);}
  };
  lutSection.append(importButton,exportButton,file);
  const note=document.createElement('p');note.className='grade-note';note.textContent='Grades render on the preview and final export. LUTs use trilinear 3D sampling; export creates a reusable 17-point .cube look.';panel.append(note);
}
function rangeControl(parent,label,value,min,max,step,onInput,onFinish,format=number=>Number(number).toFixed(2)){
  const row=document.createElement('label');row.className='grade-range';
  const heading=document.createElement('span');heading.textContent=label;
  const input=document.createElement('input');input.type='range';input.min=min;input.max=max;input.step=step;input.value=value;
  const output=document.createElement('output');output.textContent=format(value);
  input.oninput=()=>{output.textContent=format(input.value);onInput(Number(input.value));};
  input.onchange=()=>onFinish?.();row.append(heading,input,output);parent.append(row);return input;
}
function recordEdit(){
  history.push(structuredClone(project));
  if(history.length>50)history.shift();
  future.length=0;
  $('undo').disabled=false;
}
function renderBeatControls(panel){
  const box=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent='Master and beat sync';box.append(legend);
  addSelect(box,'Master loudness',project.master||'natural',[['natural','Natural'],['punchy','Punchy social'],['hot','Hot and compressed'],['off','No processing']],value=>{project.master=value;applyMaster();});
  const sting=document.createElement('button');sting.textContent='Add outro sting';sting.title='Fades music out, leaves a beat of silence and hits a sting at the outro';
  sting.onclick=()=>{
    const end=total();if(!end)return report('Add something to the timeline first.');
    const outro=graphics().find(layer=>layer.type==='outro');
    const at=Math.max(0,outro?outro.start:end-1.6);
    change(()=>{
      for(const cue of sounds())if(cue.asset&&cue.start<at&&cue.start+cue.length>at-.35){cue.length=Math.max(.2,at-.35-cue.start);cue.fadeOut=Math.max(cue.fadeOut||0,.3);}
      project.sounds=[...sounds().filter(cue=>!cue.outroSting),{...soundCue('sting',at),outroSting:true}];
    });
    report('Outro sting added at '+timecode(at)+'.');
  };
  box.append(sting);
  const onsets=project.onsets||[];
  const info=document.createElement('p');info.className='grade-note';
  info.textContent=onsets.length?`${onsets.length} audio onsets marked on the ruler${project.tempo?` · about ${project.tempo} BPM`:''}.`:'Find the hits in your clips\' audio, then snap cuts, text pops and SFX to them.';
  box.append(info);
  const detect=document.createElement('button');detect.textContent=onsets.length?'Detect onsets again':'Detect audio onsets';
  detect.onclick=async()=>{
    const videos=project.clips.filter(clip=>assets.get(clip.asset)?.kind==='video');
    const music=sounds().filter(cue=>cue.asset);
    if(!videos.length&&!music.length)return report('Add a video clip or an audio file first.');
    detect.disabled=true;report('Analysing audio…');
    try{
      const found=[];
      for(const clip of videos){
        const buffer=await decodeAudioAsset(assets.get(clip.asset)).catch(()=>null);
        if(buffer)found.push(...clipOnsetsToTimeline(detectOnsets(mixToMono(buffer),buffer.sampleRate),clip));
      }
      for(const cue of music){
        const buffer=await decodeAudioAsset(assets.get(cue.asset)).catch(()=>null);
        if(buffer)found.push(...detectOnsets(mixToMono(buffer),buffer.sampleRate).map(t=>cue.start+t).filter(t=>t<cue.start+cue.length));
      }
      found.sort((a,b)=>a-b);
      change(()=>{project.onsets=found;project.tempo=estimateTempo(found);});
      report(found.length?`Found ${found.length} onsets.`:'No clear onsets found in this audio.');
    }finally{detect.disabled=false;}
  };
  box.append(detect);
  if(onsets.length){
    const snap=document.createElement('button');snap.textContent='Snap titles, graphics and SFX to onsets';
    snap.onclick=()=>{let moved=0;change(()=>{moved=snapItems([...project.titles,...graphics(),...sounds().filter(cue=>!cue.asset)],project.onsets,.18);});report(moved+' items snapped to the nearest onset.');};
    box.append(snap);
    const kind=document.createElement('select');for(const [value,name] of soundStyles)kind.append(new Option(name,value));kind.value='pop';
    const label=document.createElement('label');label.append('SFX for every onset',kind);box.append(label);
    const addSfx=document.createElement('button');addSfx.textContent='Add SFX on every onset';
    addSfx.onclick=()=>change(()=>{project.sounds=[...sounds().filter(cue=>!cue.onset),...project.onsets.map(time=>({...soundCue(kind.value,time),onset:true,gain:.18}))];});
    box.append(addSfx);
    const flash=document.createElement('button');flash.textContent='Add a white flash on every onset';
    flash.onclick=()=>change(()=>{project.layers=[...graphics().filter(layer=>!layer.onset),...project.onsets.map(time=>({...createFlashLayer(time),onset:true}))];});
    box.append(flash);
    const clear=document.createElement('button');clear.textContent='Clear onsets';clear.onclick=()=>change(()=>{delete project.onsets;delete project.tempo;});box.append(clear);
  }
  panel.append(box);
}
function renderSilenceControls(panel){
  const box=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent='Remove silences (auto jump cuts)';box.append(legend);
  const note=document.createElement('p');note.className='grade-note';note.textContent='Cuts the quiet parts out of your video clips and closes the gaps. Captions, graphics and SFX move with the cut.';box.append(note);
  const settings=project.silence||(project.silence={threshold:-38,minSilence:.45,padding:.08});
  rangeControl(box,'Quiet below (dB)',settings.threshold,-60,-20,1,value=>{settings.threshold=value;},()=>void save());
  rangeControl(box,'Shortest gap to cut (s)',settings.minSilence,.2,2,.05,value=>{settings.minSilence=value;},()=>void save());
  rangeControl(box,'Breathing room (s)',settings.padding,0,.3,.01,value=>{settings.padding=value;},()=>void save());
  const run=document.createElement('button');run.textContent='Find and remove silences';
  run.onclick=async()=>{
    const videos=project.clips.filter(clip=>assets.get(clip.asset)?.kind==='video');
    if(!videos.length)return report('Add a video clip with speech first.');
    run.disabled=true;report('Listening for silences…');
    try{
      const silences=new Map();
      for(const id of new Set(videos.map(clip=>clip.asset))){
        const buffer=await decodeAudioAsset(assets.get(id)).catch(()=>null);
        if(buffer)silences.set(id,findSilences(mixToMono(buffer),buffer.sampleRate,settings));
      }
      const result=cutSilences(project.clips,silences,{makeId:()=>crypto.randomUUID()});
      if(result.removed<.05)return report('No silences long enough to cut were found.');
      change(()=>{
        project.clips=result.clips;
        project.titles=remapItems(project.titles,result.map);
        project.layers=remapItems(graphics(),result.map);
        project.sounds=[...sounds().filter(cue=>cue.asset),...remapItems(sounds().filter(cue=>!cue.asset),result.map)];
        delete project.onsets;delete project.tempo;
      });
      report(`Removed ${result.removed.toFixed(1)} s of silence in ${result.clips.length} cuts.`);
    }finally{run.disabled=false;}
  };
  box.append(run);panel.append(box);
}
function createFlashLayer(time){
  return {id:crypto.randomUUID(),type:'fx',name:'Flash',fx:'flash',color:'#ffffff',amount:.55,start:time,length:.12,z:'top',x:.5,y:.5,scale:1,rotation:0,opacity:1,blur:0,tracks:{},enter:{preset:'none'},exit:{preset:'none'}};
}
function renderAudioControls(){
  const panel=$('audio-controls');panel.replaceChildren();
  renderBeatControls(panel);
  renderSilenceControls(panel);
  const clip=project.clips.find(item=>item.id===selected),sound=sounds().find(item=>item.id===selected);
  if(!clip&&!sound){const note=document.createElement('p');note.className='grade-note';note.textContent='Select a video clip or sound cue on the timeline to mix it.';panel.append(note);return;}
  let editing=false;
  const update=(key,value)=>{
    if(!editing){recordEdit();editing=true;}
    if(clip){clip[key]=value;const node=sources.get(clip.asset);if(node&&audioContext)routeAudio(node,clip);}
    else sound[key]=value;
    if(sound&&animation)syncSounds();
    draw();
  };
  const finish=()=>{if(editing){editing=false;void save();}};
  const label=clip?'Source audio':'Sound effect';
  const heading=document.createElement('p');heading.className='grade-note';heading.textContent=label+' · changes apply to this timeline item';panel.append(heading);
  const toggle=document.createElement('label');toggle.className='layer-toggle';
  const mute=document.createElement('input');mute.type='checkbox';mute.checked=clip?Boolean(clip.muteSource):Boolean(sound.muted);
  mute.onchange=()=>change(()=>{
    if(clip){clip.muteSource=mute.checked;const node=sources.get(clip.asset);if(node&&audioContext)routeAudio(node,clip);}
    else {sound.muted=mute.checked;if(animation)syncSounds();}
  });
  toggle.append(mute,'Mute '+(clip?'source audio':'sound effect'));panel.append(toggle);
  rangeControl(panel,clip?'Volume':'Gain',clip?(clip.volume??1):(sound.gain??1),0,clip?2:1,.01,value=>update(clip?'volume':'gain',value),finish);
  rangeControl(panel,'Stereo pan',clip?(clip.pan??0):(sound.pan??0),-1,1,.01,value=>update('pan',value),finish,value=>`${value<0?'L ':value>0?'R ':''}${Math.abs(Number(value)).toFixed(2)}`);
  if(sound){
    rangeControl(panel,'Fade in',sound.fadeIn??0,0,Math.min(5,sound.length),.05,value=>update('fadeIn',value),finish,value=>`${Number(value).toFixed(2)} s`);
    rangeControl(panel,'Fade out',sound.fadeOut??0,0,Math.min(5,sound.length),.05,value=>update('fadeOut',value),finish,value=>`${Number(value).toFixed(2)} s`);
    const duck=document.createElement('label');duck.className='layer-toggle';
    const duckBox=document.createElement('input');duckBox.type='checkbox';duckBox.checked=Boolean(sound.duck);
    duckBox.onchange=()=>change(()=>{sound.duck=duckBox.checked;});
    duck.append(duckBox,'Duck under captions (lower this while someone speaks)');panel.append(duck);
    if(sound.duck)rangeControl(panel,'Ducked level',sound.duckLevel??.35,0,1,.01,value=>update('duckLevel',value),finish,value=>`${Math.round(value*100)}%`);
  }
}
function renderFusionControls(){
  const panel=$('fusion-controls');panel.replaceChildren();
  const clip=project.clips.find(item=>item.id===selected);
  if(!clip){panel.textContent='Select a video or still on the timeline to adjust its composite transform.';return;}
  const local=Math.max(0,position-clip.start),value=normalizeTransform(interpolateTransform(clip,local));
  const keys=clip.transformKeyframes||[];
  const info=document.createElement('p');info.className='grade-note';info.textContent=keys.length?`${keys.length} transform keyframe${keys.length===1?'':'s'} · eased interpolation`:'Set a keyframe to animate the transform across this clip.';panel.append(info);
  const nearKey=keys.find(key=>Math.abs(key.time-local)<.05);
  if(nearKey)addSelect(panel,'Easing into this keyframe',nearKey.ease||'linear',easingNames.map(name=>[name,name.replace(/([A-Z])/g,' $1').toLowerCase()]),value=>{nearKey.ease=value;});
  const button=document.createElement('button');button.textContent='Set keyframe at '+timecode(local);
  button.onclick=()=>change(()=>{
    setTransformKeyframe(clip,local,interpolateTransform(clip,local));
  });panel.append(button);
  const clear=document.createElement('button');clear.textContent='Clear transform keyframes';clear.disabled=!keys.length;
  clear.onclick=()=>change(()=>{delete clip.transformKeyframes;});panel.append(clear);
  let editing=false;
  const update=(key,next)=>{
    if(!editing){recordEdit();editing=true;}
    const transform=normalizeTransform(interpolateTransform(clip,local));
    transform[key]=next;
    if(clip.transformKeyframes?.length)setTransformKeyframe(clip,local,transform);
    else clip.transform={...clip.transform,...transform};
    draw();
  };
  const finish=()=>{if(editing){editing=false;void save();}};
  rangeControl(panel,'Scale',value.scale,.25,3,.01,next=>update('scale',next),finish,next=>`${Number(next).toFixed(2)}×`);
  rangeControl(panel,'Position X',value.x,-Math.round(canvas.width*.5),Math.round(canvas.width*.5),1,next=>update('x',next),finish,next=>`${Math.round(next)} px`);
  rangeControl(panel,'Position Y',value.y,-Math.round(canvas.height*.5),Math.round(canvas.height*.5),1,next=>update('y',next),finish,next=>`${Math.round(next)} px`);
  rangeControl(panel,'Rotation',value.rotation,-180,180,1,next=>update('rotation',next),finish,next=>`${Math.round(next)}°`);
  rangeControl(panel,'Opacity',value.opacity,0,1,.01,next=>update('opacity',next),finish,next=>`${Math.round(next*100)}%`);
  const blendLabel=document.createElement('label');blendLabel.append('Blend mode');
  const blend=document.createElement('select');
  for(const [id,name] of [['source-over','Normal'],['screen','Screen'],['multiply','Multiply'],['overlay','Overlay'],['lighter','Add']])blend.append(new Option(name,id));
  blend.value=clip.transform?.blend||'source-over';blend.onchange=()=>change(()=>{clip.transform={...clip.transform,blend:blend.value};});
  blendLabel.append(blend);panel.append(blendLabel);
}
function renderDeliverControls(){
  const panel=$('deliver-controls');panel.replaceChildren();
  const defaults={format:'mp4',resolution:'timeline',fps:30,bitrate:12000000,audio:true,saveMode:'auto'};
  const settings=project.deliver||defaults;
  const select=(name,key,options)=>{
    const row=document.createElement('label');row.append(name);
    const input=document.createElement('select');
    for(const [id,label] of options)input.append(new Option(label,id));
    input.value=String(settings[key]);
    input.onchange=()=>change(()=>{project.deliver={...(project.deliver||defaults),[key]:key==='fps'||key==='bitrate'?Number(input.value):input.value};});
    row.append(input);panel.append(row);
  };
  select('Container','format',[['mp4','MP4 · H.264 + AAC'],['webm','WebM · VP9 + Opus']]);
  select('Resolution','resolution',[['timeline','Timeline size'],['720','HD · 720'],['1080','Full HD · 1080'],['2160','Ultra HD · 4K']]);
  select('Frame rate','fps',[[24,'24 fps'],[25,'25 fps'],[30,'30 fps'],[50,'50 fps'],[60,'60 fps']]);
  select('Video bitrate','bitrate',[[3000000,'3 Mbps · compact'],[6000000,'6 Mbps · standard'],[12000000,'12 Mbps · high'],[24000000,'24 Mbps · very high'],[50000000,'50 Mbps · 4K high']]);
  select('Save method','saveMode', [['auto','Choose location · stream to disk'],['download','Download when finished · uses memory']]);
  const audioLabel=document.createElement('label');audioLabel.className='layer-toggle';
  const audioToggle=document.createElement('input');audioToggle.type='checkbox';audioToggle.checked=settings.audio!==false;
  audioToggle.onchange=()=>change(()=>{project.deliver={...(project.deliver||defaults),audio:audioToggle.checked};});
  audioLabel.append(audioToggle,'Include timeline audio');panel.append(audioLabel);
  const note=document.createElement('p');note.className='grade-note';
  note.textContent='Renders the graded, composited timeline with its mixed audio. Choose location streams large renders to disk; browser download buffers the finished file in memory. Export runs in real time.';panel.append(note);
  const start=document.createElement('button');start.className='primary';start.textContent='Render video';start.onclick=()=>$('export').click();panel.append(start);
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
  if (guides.width !== w || guides.height !== h) { guides.width = w; guides.height = h; }
  $('ratio').value = project.ratio;
  $('safe-zone').value = project.safeZone || 'none';
  $('whisper-model').value = project.whisperModel || 'tiny';
  $('safe-avoid').checked = Boolean(project.safeAvoid);
  paintSafeZones(guides.getContext('2d'),project.safeZone||'none',w,h);
  if (document.activeElement !== $('project')) $('project').value = project.name;
  $('duration').textContent = timecode(total());
  $('clip-count').textContent = project.clips.length + (project.clips.length === 1 ? ' clip' : ' clips');
  for (const id of ['ruler','person-track','graphics-track','title-track','video-track','sound-track']) {
    const lane=$(id);
    lane.style.minWidth=Math.max(600,(total()+3)*pixels)+'px';
    lane.style.backgroundImage=`repeating-linear-gradient(90deg,transparent 0 ${pixels*2-1}px,#34363f ${pixels*2-1}px ${pixels*2}px)`;
  }
  $('ruler').replaceChildren();
  for (let second = 0; second * pixels < Math.max(600,(total()+3)*pixels); second += 2) {
    const tick = document.createElement('span');
    tick.className = 'tick'; tick.style.left = second * pixels + 'px'; tick.textContent = timecode(second).slice(0,5);
    $('ruler').append(tick);
  }
  for (const onset of project.onsets || []) {
    const mark=document.createElement('span');mark.className='onset';mark.style.left=onset*pixels+'px';$('ruler').append(mark);
  }
  renderTrack('person-track',project.clips.filter(tracked));
  renderTrack('graphics-track',graphics());
  renderTrack('title-track',project.titles);
  renderTrack('video-track',project.clips);
  renderTrack('sound-track',sounds());
  $('restore-motion').hidden=!previousCut;
  inspect();
  renderEffects();
  renderPersonControls();
  renderColorControls();
  renderAudioControls();
  renderFusionControls();
  renderDeliverControls();
  $('timeline-zoom').value=String(pixels);
  $('duplicate').disabled=![...project.clips,...project.titles,...sounds(),...graphics()].some(item=>item.id===selected);
  graphicsUI.refresh();
  $('undo').disabled = history.length === 0;
  seek(position);
}
async function importAsset(blob, name, {place=true}={}) {
  const kind = blob.type.startsWith('video/') ? 'video' : blob.type.startsWith('audio/') || /\.(?:mp3|wav|m4a|aac|ogg|flac)$/i.test(name) ? 'audio' : 'image';
  const waiting=[...project.clips,...sounds(),...graphics()].find(item=>item.asset&&item.assetName===name&&!assets.has(item.asset));
  const id=waiting?.asset||crypto.randomUUID();
  const url = URL.createObjectURL(blob);
  const asset = {id, url, kind, name, duration:5};
  try {
    await load(asset);
    if (kind === 'video' || kind === 'audio') asset.duration = sources.get(id).duration;
    if (!Number.isFinite(asset.duration) || asset.duration < .1) throw new Error('Unsupported media duration.');
    if (db) await stored('readwrite', store => store.put({id, blob, kind, name, duration:asset.duration},'asset:' + id));
    assets.set(id, asset);
    renderAssets();
    if(waiting){refresh();draw();report(name+' linked to the clips waiting for it.');return asset;}
    if (!place) return asset;
    if (kind === 'audio') addAudioCue(asset); else append(asset);
  } catch (error) {
    sources.delete(id);
    URL.revokeObjectURL(url);
    throw error;
  }
}
function split() {
  const selectedClip=project.clips.find(item=>item.id===selected);
  const underPlayhead=project.clips.find(item=>position>=item.start&&position<item.start+item.length);
  const clip=selectedClip&&position>=selectedClip.start&&position<selectedClip.start+selectedClip.length?selectedClip:underPlayhead;
  if (!clip || position-clip.start<.1 || clip.start+clip.length-position<.1) return report('Click the timeline ruler inside a clip, then choose Split.');
  const split=splitTimelineClip(project,assets,project.ratio,clip.id,position);
  if(!split)return report('The engine could not split the clip at this frame.');
  change(() => {
    project.clips=split.clips;
    selected=split.rightId;
  });
}
$('play').onclick = async () => {
  if (exporting || !total()) return;
  if (animation) { stop(); return; }
  try { await audio(); } catch { report('Audio is unavailable in this browser.'); }
  if (!animation && !exporting) start();
};
$('restart').onclick = () => { if (!exporting) seek(0); };
const timelineScroll=$('ruler').parentElement;
timelineScroll.addEventListener('pointerdown',event=>{
  if(exporting||event.button!==0||!event.target.closest('.ruler,.track')||event.target.closest('.segment'))return;
  const scrub=e=>seek(timelineTimeAtClientX(e.clientX),{scroll:false});
  timelineScroll.setPointerCapture(event.pointerId);
  timelineScroll.onpointermove=scrub;
  timelineScroll.onpointerup=()=>{timelineScroll.onpointermove=null;};
  timelineScroll.onpointercancel=()=>{timelineScroll.onpointermove=null;};
  scrub(event);
});
$('cut').onclick = split;
$('timeline-add').onclick=()=>{tab('media');$('files').click();};
$('zoom-out').onclick=()=>{pixels=Math.max(20,pixels-10);refresh();};
$('zoom-in').onclick=()=>{pixels=Math.min(120,pixels+10);refresh();};
$('timeline-zoom').oninput=event=>{pixels=Number(event.target.value);refresh();};
$('duplicate').onclick=()=>{
  if(exporting)return;
  const clip=project.clips.find(item=>item.id===selected);
  const title=project.titles.find(item=>item.id===selected);
  const sound=sounds().find(item=>item.id===selected);
  const graphic=graphics().find(item=>item.id===selected);
  const source=clip||title||sound||graphic;
  if(!source)return;
  const videoCopy=clip?duplicateTimelineClip(project,assets,project.ratio,clip.id):null;
  if(clip&&!videoCopy)return report('The clip could not be duplicated there.');
  const copy=structuredClone(source);copy.id=crypto.randomUUID();
  change(()=>{
    if(clip){
      project.clips=videoCopy.clips;
      selected=videoCopy.id;position=videoCopy.start;
    } else if(title){copy.start=title.start+title.length;project.titles.push(copy);}
    else if(graphic){copy.start=graphic.start+graphic.length;project.layers=[...graphics(),copy];}
    else {copy.start=sound.start+sound.length;project.sounds=[...sounds(),copy];}
    if(!clip){selected=copy.id;position=copy.start;}
  });
  report('Duplicate added after the selected item.');
};
$('delete').onclick = () => {
  if (!selected) return;
  const deletingVideo=project.clips.find(item=>item.id===selected);
  const videoClips=deletingVideo?removeTimelineClip(project,assets,project.ratio,selected):null;
  if(deletingVideo&&!videoClips)return report('The selected clip could not be removed.');
  change(() => {
    if(deletingVideo)project.clips=videoClips;
    project.titles = project.titles.filter(item => item.id !== selected);
    project.sounds = sounds().filter(item=>item.id!==selected);
    if(project.layers)project.layers = graphics().filter(item=>item.id!==selected);
    selected = undefined;
  });
};
$('undo').onclick = () => {
  if (exporting || !history.length) return;
  future.push(structuredClone(project));
  project = history.pop();
  renderAssets();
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
for(const [value,name] of safeZoneOptions)$('safe-zone').append(new Option(name,value));
$('safe-zone').onchange = () => change(() => { project.safeZone = $('safe-zone').value; if(project.safeZone!=='none'&&project.safeAvoid===undefined)project.safeAvoid=true; });
$('safe-avoid').onchange = () => change(() => { project.safeAvoid = $('safe-avoid').checked; });
function safeFit(x,y,halfW,halfH){return project.safeAvoid&&project.safeZone&&project.safeZone!=='none'?avoidPoint(project.safeZone,x,y,halfW,halfH):{x,y};}
$('add-title').onclick = () => {
  change(() => {
    selected = crypto.randomUUID();
    project.titles.push({id:selected,text:'Your title',start:position,length:3,color:'#ffffff'});
  });
  if (!exporting) tab('edit');
};
function replaceProject(next){if(exporting)return;recordEdit();project=next;selected=undefined;position=0;renderAssets();refresh();draw();void save();}
$('open-sample-project').onclick=()=>{if(exporting)return;if(animation)stop();replaceProject(createDemoProject());selected=demoAssets[0].id;refresh();seek(.6);report('Sample project opened · Undo restores your previous cut.');};
const graphicsUI=installGraphicsUI({
  get project(){return project;},get position(){return position;},get selected(){return selected;},
  select:id=>{selected=id;},change,draw,refresh,report,tab,assets,canvas,recordEdit:()=>recordEdit(),save:()=>save(),
  replaceProject,
});
installButtonIcons();setPlayIcon($('play'),false);
startTrial({isBusy:()=>exporting,onLock:()=>{if(animation)stop();}});
// Scripting surface for automation and AI agents: read the project, change it, re-render.
window.styleMyVideo=Object.freeze({
  version:1,
  getProject:()=>structuredClone(project),
  exportProject:()=>exportProject(project),
  loadProject:input=>{const next=parseProject(input);replaceProject(next);return true;},
  edit:fn=>{change(()=>fn(project));return structuredClone(project);},
  seek:time=>{seek(Number(time)||0);return position;},
  position:()=>position,
  templates:()=>builtInTemplates.map(({id,name,description})=>({id,name,description})),
  applyTemplate:id=>{const template=builtInTemplates.find(item=>item.id===id);if(!template)throw new Error('Unknown template '+id);change(()=>applyTemplate(project,template));return true;},
  applyBrand:brand=>{let n=0;change(()=>{n=applyBrand(project,brand);});return n;},
  assets:()=>[...assets.values()].map(({id,name,kind,duration})=>({id,name,kind,duration})),
});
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
      const sound = await decodeAudioAsset(asset).catch(()=>null);
      const blob = sound ? toWav(mixToMono(sound),sound.sampleRate) : await fetch(asset.url).then(response=>response.blob());
      const {words} = await fetch('/api/transcribe?model='+encodeURIComponent(project.whisperModel||$('whisper-model').value),{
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
$('timeline-add').setAttribute('aria-label','Import media and add it to the end of the video track');
$('files').onchange = async () => {
  for (const file of $('files').files) {
    if (exporting) break;
    try {
      if (/\.(?:woff2?|ttf|otf)$/i.test(file.name)) {
        const font=await registerUserFont(file.name,await file.arrayBuffer());
        if (db) await stored('readwrite',store=>store.put({name:file.name,blob:file},'font:'+font.id));
        report('Added font '+font.family+'. It is now available in text and caption styles.');
        refresh();
        continue;
      }
      await importAsset(file,file.name);
      report('Imported ' + file.name);
    } catch (error) { report(error.message); }
  }
  $('files').value = '';
};
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.target.closest('input,textarea,select') || exporting) return;
  if (event.code === 'Space' && !event.target.closest('button')) { event.preventDefault(); $('play').click(); }
  if (event.key.toLowerCase() === 's' && !event.metaKey && !event.ctrlKey && !event.altKey) { event.preventDefault(); split(); }
  if (['Backspace','Delete'].includes(event.key) && !event.target.closest('button')) {event.preventDefault();$('delete').click();}
  if (event.key.toLowerCase() === 'z' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); event.shiftKey ? redo() : $('undo').click(); }
  if (event.key.toLowerCase() === 'y' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); redo(); }
});
$('export').onclick = async () => {
  if (exporting || !total()) return;
  if (!canvas.captureStream) return report('This browser cannot capture a rendered video stream.');
  const settings={format:'mp4',resolution:'timeline',fps:30,bitrate:12000000,audio:true,...project.deliver};
  const extension=settings.format==='webm'?'webm':'mp4';
  const safeName=project.name.replace(/[^\p{L}\p{N}]+/gu,'-')||'style-my-video';
  let fileHandle;
  if(shouldUseSavePicker(settings,typeof window.showSaveFilePicker==='function')){
    try{
      report('Choose where to save the rendered video…');
      fileHandle=await window.showSaveFilePicker({suggestedName:safeName+'.'+extension,types:[{description:extension==='mp4'?'MP4 video':'WebM video',accept:{[extension==='mp4'?'video/mp4':'video/webm']:['.'+extension]}}]});
    }catch(error){return report(error.name==='AbortError'?'Export cancelled.':error.message);}
  }
  stop();
  report('Preparing fonts and video export…');
  try{await loadBundledFonts();}catch(error){return report('Could not prepare fonts for export: '+error.message);}
  exporting = true;$('export').setAttribute('aria-busy','true');
  const restore = position;
  const controls = Array.from(document.querySelectorAll('button,input,textarea,select'));
  const disabled = controls.map(control => control.disabled);
  controls.forEach(control => { control.disabled = true; });
  let stream,writer,prepared,progressTimer;
  try {
    const deliverEngine=await import('/vendor/deliver-engine.js');
    report('Preparing export file…');
    writer=fileHandle?await fileHandle.createWritable():undefined;
    const target=writer?new deliverEngine.StreamTarget(writer,{chunked:true}):new deliverEngine.BufferTarget();
    const width=canvas.width,height=canvas.height;
    let outWidth=width,outHeight=height;
    if(settings.resolution!=='timeline'){
      const longEdge=Number(settings.resolution);
      if(width>=height){outWidth=longEdge;outHeight=Math.round(longEdge*height/width);}
      else{outHeight=longEdge;outWidth=Math.round(longEdge*width/height);}
    }
    exportCanvas=document.createElement('canvas');exportCanvas.width=outWidth;exportCanvas.height=outHeight;
    exportContext=exportCanvas.getContext('2d',{alpha:false});
    report('Preparing audio and timeline…');
    await audio();
    const halo=project.titles.some(cue=>cue.captionStyle==='halo') || project.clips.some(clip=>clip.captionStyle==='halo');
    if (halo || project.clips.some(tracked)) {report('Preparing the person mask model…');await preparePerson();}
    if (halo || project.clips.some(clip=>faceEffects.has(clip.effect)||clip.headMode && clip.headMode!=='off')) {report('Preparing head tracking…');await prepareHead();}
    seek(0);
    stream = exportCanvas.captureStream(Number(settings.fps));
    const hasVideo = project.clips.some(clip => assets.get(clip.asset)?.kind === 'video');
    const audioTracks=settings.audio&&(hasVideo||sounds().length)?audioOutput.stream.getAudioTracks():[];
    prepared=await deliverEngine.prepareDeliver({
      videoTrack:stream.getVideoTracks()[0],audioTrack:audioTracks[0],target,
      format:settings.format,fps:Number(settings.fps),bitrate:Number(settings.bitrate),
    });
    const duration=total();
    report(`Rendering ${extension.toUpperCase()} · 00:00 / ${timecode(duration)} · keep this tab visible.`);
    progressTimer=setInterval(()=>report(`Rendering ${extension.toUpperCase()} · ${timecode(position)} / ${timecode(duration)} · keep this tab visible.`),1000);
    await new Promise((resolve,reject)=>{
      start(()=>{void prepared.finish().then(resolve,reject);});
      stream.getVideoTracks()[0].onended=()=>reject(new Error('Video capture stopped before the render finished.'));
    });
    if(!writer){
      const blob=new Blob([target.buffer],{type:settings.format==='mp4'?'video/mp4':'video/webm'});
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download=safeName+'.'+extension;link.click();setTimeout(()=>URL.revokeObjectURL(url),60_000);
    }
    report('Render complete · '+extension.toUpperCase()+' saved.');
  } catch (error) {
    try{await prepared?.cancel();}catch{}
    try{await writer?.abort(error);}catch{}
    report(error.name==='AbortError'?'Export canceled.':error.message);
  }
  finally {
    clearInterval(progressTimer);
    stop();
    stream?.getVideoTracks().forEach(track => track.stop());
    exportCanvas=undefined;exportContext=undefined;
    exporting = false;$('export').removeAttribute('aria-busy');
    controls.forEach((control,index) => { control.disabled = disabled[index]; });
    seek(restore);
  }
};
// ---------- Frame-exact renderer ----------
// Paints every frame at its own time from decoded source frames, checks it, and encodes it. Nothing depends on playback speed.
const mediaFiles=new Map();
async function mediaOf(id){
  if(!mediaFiles.has(id))mediaFiles.set(id,(async()=>{
    const engine=await import('/vendor/render-engine.js');
    return engine.openMedia(await fetch(assets.get(id).url).then(response=>response.blob()));
  })().catch(error=>{mediaFiles.delete(id);throw error;}));
  return mediaFiles.get(id);
}
/** What the source footage really is: the final render matches or beats every number here. */
async function sourceInfo(){
  const infos=[];
  for(const id of new Set(project.clips.map(clip=>clip.asset)))if(assets.get(id)?.kind==='video')infos.push((await mediaOf(id)).video);
  const best=infos.filter(Boolean).sort((a,b)=>b.width*b.height-a.width*a.height)[0]||{width:canvas.width,height:canvas.height,fps:30,bitrate:8e6};
  const ratio=canvas.width/canvas.height,even=value=>Math.round(value/2)*2;
  // The largest frame of this shape that the source fills without being enlarged; never below the 720-line canvas.
  const height=Math.max(canvas.height,Math.min(best.height,best.width/ratio));
  const rates=[23.976,24,25,29.97,30,48,50,59.94,60],fps=Math.max(...infos.map(info=>info?.fps||0),0)||30;
  return {source:best,width:even(height*ratio),height:even(height),fps:rates.find(rate=>Math.abs(rate-fps)<.02)||rates.reduce((a,b)=>Math.abs(b-fps)<Math.abs(a-fps)?b:a),bitrate:Math.max(best.bitrate,Math.round(height*ratio*height*4.2))};
}
async function mixTimeline(){
  const rate=48000,context=new OfflineAudioContext(2,Math.max(1,Math.ceil(total()*rate)),rate);
  const preset=masterPresets[project.master]||masterPresets.natural,master=context.createDynamicsCompressor(),makeup=context.createGain(),limiter=context.createDynamicsCompressor();
  for(const key of ['threshold','knee','ratio','attack','release'])master[key].value=preset[key];
  makeup.gain.value=preset.makeup;limiter.threshold.value=-1;limiter.knee.value=0;limiter.ratio.value=20;limiter.attack.value=.001;limiter.release.value=.08;
  master.connect(makeup);makeup.connect(limiter);limiter.connect(context.destination);
  let voices=0;
  for(const clip of project.clips){
    if(clip.muteSource||clip.freeze||assets.get(clip.asset)?.kind!=='video')continue;
    const media=await mediaOf(clip.asset);if(!media.sound)continue;
    const buffer=await decodeAudioAsset(assets.get(clip.asset)),speed=clipSpeed(clip);
    const from=Math.floor(clip.offset*buffer.sampleRate),to=Math.min(buffer.length,Math.ceil((clip.offset+clip.length*speed)*buffer.sampleRate));if(to<=from)continue;
    const parts=Array.from({length:buffer.numberOfChannels},(_,channel)=>stretch(buffer.getChannelData(channel).subarray(from,to),speed,buffer.sampleRate));
    const piece=context.createBuffer(parts.length,parts[0].length,buffer.sampleRate);parts.forEach((data,channel)=>piece.copyToChannel(data,channel));
    const node=context.createBufferSource(),gain=context.createGain(),pan=context.createStereoPanner(),level=clamp(Number(clip.volume??1),0,2);
    node.buffer=piece;pan.pan.value=clamp(Number(clip.pan??0),-1,1);
    // 5 ms edges keep hard cuts free of clicks.
    gain.gain.setValueAtTime(0,clip.start);gain.gain.linearRampToValueAtTime(level,clip.start+.005);
    gain.gain.setValueAtTime(level,Math.max(clip.start+.005,clip.start+clip.length-.005));gain.gain.linearRampToValueAtTime(0,clip.start+clip.length);
    node.connect(gain);gain.connect(pan);pan.connect(master);node.start(clip.start,0,clip.length);voices++;
  }
  for(const cue of sounds())if(cue.asset&&assets.has(cue.asset))await decodeAudioAsset(assets.get(cue.asset)).catch(()=>{});
  if(!voices&&!sounds().length)return null;
  scheduleCues(context,master,0,0);
  return context.startRendering();
}
let renderJob=null;
async function renderVideo({width,height,fps=30,bitrate=8e6,sheet=16,onProgress}={}){
  if(exporting)throw new Error('A render is already running.');
  if(!total())throw new Error('Add a video first.');
  stop();exporting=true;document.body.classList.add('rendering');
  const restore=position,before=[canvas.width,canvas.height],job=renderJob={cancelled:false},readers=new Map(),problems=[],thumbs=[];
  let writer,pending=[];
  try{
    const engine=await import('/vendor/render-engine.js');
    await loadBundledFonts();
    onProgress?.({phase:'Mixing sound',done:0,total:1});
    const mix=await mixTimeline();
    if(project.clips.some(tracked)||project.studio?.lines?.length||project.titles.some(cue=>cue.captionStyle==='halo'))await Promise.allSettled([preparePerson(),prepareHead()]);
    canvas.width=width||canvas.width;canvas.height=height||canvas.height;renderScale=canvas.width/before[0];
    writer=await engine.createWriter(canvas,{fps,bitrate,audio:mix});
    const edge=Math.max(canvas.width,canvas.height),frames=Math.max(1,Math.round(total()*fps));
    const tiny=surfaceCanvas(36,Math.max(8,Math.round(36*canvas.height/canvas.width))),probe=tiny.getContext('2d',{willReadFrequently:true});
    const levelOf=image=>{probe.drawImage(image,0,0,tiny.width,tiny.height);const data=probe.getImageData(0,0,tiny.width,tiny.height).data;let sum=0;for(let i=0;i<data.length;i+=4)sum+=data[i]*.21+data[i+1]*.72+data[i+2]*.07;return sum/(data.length/4);};
    let lost=false;
    // The picture is judged before text and cards go on top, against the source frame it came from.
    offline={picture(shown,original){lost=levelOf(original)>8&&levelOf(shown)<2;},frame(slot,id,seconds){
      const entry=readers.get(slot+':'+id);
      if(entry&&Math.abs(entry.time-seconds)<1e-5)return entry.canvas;
      pending.push([slot,id,seconds]);return undefined;
    }};
    const load=async([slot,id,seconds])=>{
      const key=slot+':'+id;
      if(!readers.has(key)){const media=await mediaOf(id);if(!media.track)throw new Error(assets.get(id)?.name+' has no picture.');readers.set(key,new engine.FrameReader(media,edge*1.5));}
      await readers.get(key).load(seconds);
    };
    const sheetAt=new Set(Array.from({length:Math.min(sheet,frames)},(_,i)=>Math.floor((i+.5)*frames/Math.min(sheet,frames))));
    let blank=0,previous,same=0,breath=performance.now();
    for(let index=0;index<frames;index++){
      if(job.cancelled)throw new DOMException('Render cancelled.','AbortError');
      position=Math.min(index/fps,total()-1e-4);
      const clip=project.clips.find(item=>position>=item.start&&position<item.start+item.length),asset=clip&&assets.get(clip.asset);
      if(asset?.kind==='video')await load(['clip',asset.id,clip.freeze?clip.offset:clip.offset+(position-clip.start)*clipSpeed(clip)]);
      let missing=0;lost=false;
      for(let pass=0;pass<4;pass++){pending=[];draw();missing=pending.length;if(!missing)break;for(const need of pending)await load(need);}
      probe.drawImage(canvas,0,0,tiny.width,tiny.height);
      const pixels=probe.getImageData(0,0,tiny.width,tiny.height).data;let sum=0,delta=0;
      for(let i=0;i<pixels.length;i+=4){const light=pixels[i]*.21+pixels[i+1]*.72+pixels[i+2]*.07;sum+=light;if(previous)delta+=Math.abs(light-previous[i/4]);}
      const level=sum/(pixels.length/4);previous=Float32Array.from({length:pixels.length/4},(_,i)=>pixels[i*4]*.21+pixels[i*4+1]*.72+pixels[i*4+2]*.07);
      same=index&&delta<.5?same+1:0;
      if(lost)problems.push({time:position,kind:'Your picture is black'});
      if(missing)problems.push({time:position,kind:'A picture was missing'});
      if(clip&&level<3&&++blank)problems.push({time:position,kind:'Blank frame'});
      if(clip&&!clip.freeze&&asset?.kind==='video'&&same===Math.round(fps*1.5))problems.push({time:position,kind:'Picture stands still'});
      if(!clip)problems.push({time:position,kind:'Gap in the video'});
      if(sheetAt.has(index)){
        const small=surfaceCanvas(Math.round(320*Math.min(1,canvas.width/canvas.height)),Math.round(320*Math.min(1,canvas.height/canvas.width)));
        small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);thumbs.push({time:position,url:small.toDataURL('image/jpeg',.82),ok:!problems.some(item=>item.time===position)});
      }
      await writer.add(index/fps,1/fps);
      if(index%4===0||index===frames-1)onProgress?.({phase:'Rendering',done:index+1,total:frames,thumbs,time:position});
      if(performance.now()-breath>45){await new Promise(resolve=>setTimeout(resolve));breath=performance.now();}
    }
    onProgress?.({phase:'Writing the file',done:frames,total:frames,thumbs});
    const blob=await writer.finish();writer=undefined;
    const flagged=problems.filter((item,i)=>i===problems.findIndex(other=>other.time===item.time));
    return {blob,width:canvas.width,height:canvas.height,fps,codec:'mp4',bitrate:Math.round(blob.size*8/(frames/fps)),frames,checked:frames,problems:flagged,thumbs,audio:Boolean(mix)};
  }finally{
    await writer?.cancel().catch(()=>{});
    for(const reader of readers.values())await reader.stop().catch(()=>{});
    offline=null;renderScale=1;[canvas.width,canvas.height]=before;exporting=false;renderJob=null;document.body.classList.remove('rendering');
    seek(restore);
  }
}
// ---------- The seven-step studio talks to the engine through this object only ----------
export const studio={
  canvas,assets,sources,timecode,soundStyles,filmGrades,templates:builtInTemplates,
  get project(){return project;},get position(){return position;},get total(){return total();},get playing(){return Boolean(animation);},get busy(){return exporting;},
  get canUndo(){return history.length>0;},get canRedo(){return future.length>0;},
  change,recordEdit,draw,seek,stop,redo,save,refresh,report,syncSounds,replaceProject,importAsset,sourceInfo,renderVideo,decodeAudioAsset,
  undo:()=>$('undo').onclick(),async play(){if(exporting||!total())return;if(animation)return stop();await audio().catch(()=>{});start();},
  cancelRender(){if(renderJob)renderJob.cancelled=true;},ready:asset=>load(asset),status:()=>$('status').textContent,
  select(id){selected=id;},get selected(){return selected;},
  applyTemplate:id=>{const template=builtInTemplates.find(item=>item.id===id);if(template)change(()=>applyTemplate(project,template));},
  split:(id,at)=>splitTimelineClip(project,assets,project.ratio,id,at),trim:(id,edge,delta)=>trimTimelineClip(project,assets,project.ratio,id,edge,delta),
  remove:id=>removeTimelineClip(project,assets,project.ratio,id),
  transcribe:()=>$('auto-captions').onclick(),person:{prepare:preparePerson,layer:personLayer},prepareHead,trackHead,
  onDraw:null,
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
  generationButton.disabled = true;generationButton.setAttribute('aria-busy','true');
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
    generationButton.disabled = exporting;generationButton.removeAttribute('aria-busy');
  }
};
try {
  db = await database();
  const [saved,records,luts] = await Promise.all([stored('readonly',store => store.get('project')),stored('readonly',store => store.getAll(IDBKeyRange.bound('asset:','asset:\uffff'))),stored('readonly',store => store.getAll(IDBKeyRange.bound('lut:','lut:\uffff')))]);
  if (saved) {
    const untouchedLegacy=saved.name==='Edge of the Atlantic'&&saved.clips?.length===3&&saved.clips.every((c,i)=>c.asset===['cliffs','island','ocean'][i]&&c.start===i*5&&c.length===5&&Object.keys(c).length===5)&&saved.titles?.length===1&&saved.titles[0].text==='EDGE OF THE ATLANTIC';
    if(!untouchedLegacy){
      project=saved;
      for(const [id,name] of [['cliffs','Legacy cliffs'],['island','Legacy headland'],['ocean','Legacy ocean']])if(saved.clips?.some(c=>c.asset===id)||saved.layers?.some(c=>c.asset===id))assets.set(id,{id,name,url:'/media/'+id+'.jpg',kind:'image',duration:5});
    }
  }
  previousCut=await stored('readonly',store=>store.get('previous-motion-cut'));
  for (const {blob,...record} of records) assets.set(record.id,{...record,url:URL.createObjectURL(blob)});
  for (const cube of luts) registerColorCube(cube);
  const fonts=await stored('readonly',store=>store.getAll(IDBKeyRange.bound('font:','font:\uffff')));
  for (const font of fonts||[]) await registerUserFont(font.name,await font.blob.arrayBuffer()).catch(()=>{});
} catch { report('Local project storage is unavailable.'); }
async function restoreCreativeAssets(){
  const items=[...graphics(),...sounds()].filter(item=>item.libraryAssetId&&item.libraryAssetInfo);
  const results=await Promise.allSettled(items.map(async item=>{
    const asset=await ensureCreativeAsset(item.libraryAssetInfo);
    if(asset.kind==='audio')await decodeAudioAsset(asset);
  }));
  const failed=results.filter(result=>result.status==='rejected').length;
  if(failed)report(`${failed} saved library item${failed===1?'':'s'} could not be restored from the local catalog.`);
}
void loadBundledFonts().then(failed=>{if(failed.length)report(failed.length+' bundled fonts could not load.');draw();});
installCreativeLibrary({onUse:useCreativeAsset,report});
renderAssets();
refresh();
void Promise.allSettled([...assets.values()].map(load)).then(draw);
void restoreCreativeAssets();
// Device-bound MCP actions open the correct tool, without running it.
const deviceAction=readEditorAction(location.hash);
if(deviceAction){
  const banner=document.createElement('section');banner.className='mcp-preset-handoff';
  const desc=document.createElement('span');desc.textContent=deviceAction.label+' · '+deviceAction.detail;
  const locate=document.createElement('button');locate.className='primary';locate.textContent='Show control';
  locate.onclick=()=>{tab(deviceAction.tab);const control=deviceAction.control?$(deviceAction.control):[...$(deviceAction.tab).querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(deviceAction.button));if(control){const section=control.closest('details');if(section)section.open=true;control.scrollIntoView({block:'center'});control.focus();}else report('Select the relevant clip or open the matching section first.');};
  const dismiss=document.createElement('button');dismiss.textContent='Dismiss';dismiss.onclick=()=>{banner.remove();window.history.replaceState(null,'',location.pathname+location.search);};
  banner.append(desc,locate,dismiss);Object.assign(banner.style,{position:'fixed',bottom:'12px',left:'12px',right:'12px',zIndex:'9999'});document.body.append(banner);locate.click();
}
// MCP preset handoff. Keep the clip choice and confirmation on the local device.
try{
  const incoming=readPresetHandoff(location.hash);
  if(incoming?.clipEffect||incoming?.colorGrade){
    const banner=document.createElement('section');banner.className='mcp-preset-handoff';
    const description=document.createElement('span');
    const name=effects.find(item=>item.id===incoming.clipEffect)?.name;
    description.textContent='MCP presets · '+[name,incoming.colorGrade].filter(Boolean).join(' + ');
    const target=document.createElement('select');target.setAttribute('aria-label','Clip to apply MCP presets to');
    const fillTargets=()=>{
      const old=target.value;
      target.replaceChildren(new Option('Select a clip',''),...project.clips.map(clip=>new Option(assets.get(clip.asset)?.name||clip.assetName||clip.id,clip.id)));
      if(project.clips.some(clip=>clip.id===old))target.value=old;
    };
    const apply=document.createElement('button');apply.type='button';apply.className='primary';apply.textContent='Apply to clip';
    const close=document.createElement('button');close.type='button';close.textContent='Dismiss';
    const clear=()=>{banner.remove();window.history.replaceState(null,'',location.pathname+location.search);};
    target.onfocus=fillTargets;target.onpointerdown=fillTargets;
    fillTargets();if(project.clips.some(clip=>clip.id===selected))target.value=selected;
    apply.onclick=()=>{
      if(exporting)return;
      const clip=project.clips.find(item=>item.id===target.value);
      if(!clip){fillTargets();report('Import footage and choose a clip before applying MCP presets.');return;}
      try{
        const next=applyPresetSelection({...clip},incoming);
        change(()=>{project.clips=project.clips.map(item=>item.id===clip.id?next:item);selected=clip.id;position=clip.start+Math.min(next.effectStart||0,clip.length-.01);});
        tab(incoming.clipEffect?'effects':'color');clear();report('MCP presets applied to the selected clip.');
      }catch(error){report(error.message);}
    };
    close.onclick=clear;banner.append(description,target,apply,close);document.querySelector('main').prepend(banner);
  }
}catch(error){report('Could not open MCP presets: '+error.message);}
// Opened from the home page with a style: apply it, or ask for footage first.
{
  const wanted=new URLSearchParams(location.search).get('template');
  const template=builtInTemplates.find(item=>item.id===wanted);
  if(template){
    window.history.replaceState(null,'',location.pathname);
    tab('graphics');
    if(project.clips.length){change(()=>applyTemplate(project,template));report(template.name+' applied. Change anything on the timeline or in the Graphics tab.');}
    else report('Import your clips, then choose "'+template.name+'" in the Graphics tab to apply the style.');
  }
}
// Static hosting has no server: the build writes api/config with static:true, so switch off the features that need one.
function serverlessMode(){
  for (const id of ['auto-captions','whisper-model']) { const node = $(id); node.disabled = true; node.title = 'Transcription needs the local app. Import SRT captions instead.'; }
  $('model-name').textContent = 'Needs the local app';
  document.querySelector('#generation button[type=submit]').disabled = true;
}
void fetch('/api/config').then(responseJson).then(result => {
  config = result;
  if (result.static) { engines(); serverlessMode(); return; }
  if (!result.localReady && result.configured) $('engine').value = 'muapi';
  engines();
}).catch(engines);
