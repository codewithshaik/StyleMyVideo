import {paintEditorial} from './motion.js';
import {paintWords,presetStyle} from './kinetic.js';
import {paintClipLooks} from './clipfx.js';
import {paintBand,paintLayout} from './layers.js';
import {builtInTemplates,applyTemplate} from './templates.js';
import {createDemoProject} from './demo-project.js';
import {paintEffect} from './effects.js';
import {previewGradePixels} from './color.js';
import {loadHeadTracker,trackHead} from './tracking.js';
import {loadPersonModel,personLayer,drawPersonCircle,drawPersonOutline} from './person.js';

export const PREVIEW_WIDTH=144, PREVIEW_HEIGHT=256, PREVIEW_SECONDS=3.4;
const galleryStates=new WeakMap();
const defaultCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));

// Original editorial illustration, with a separate transparent actor plate.
// This scene never enters the user's assets, timeline or exported media.
export function createIllustratedPreviewScene(create=defaultCanvas){
  const w=PREVIEW_WIDTH,h=PREVIEW_HEIGHT;
  const background=create(w,h),subject=create(w,h),source=create(w,h),secondary=create(w,h);
  const echoes=[create(w,h),create(w,h)];
  function actor(canvas,t){
    const c=canvas.getContext('2d');c.clearRect(0,0,w,h);
    c.save();c.translate(Math.sin(t*2.1)*6,Math.sin(t*3.2)*2);
    const ellipse=(x,y,rx,ry,color)=>{c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();};
    const path=(color,points)=>{c.fillStyle=color;c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();c.fill();};
    const skin=c.createLinearGradient(48,65,97,135);skin.addColorStop(0,'#f4c19b');skin.addColorStop(1,'#ad6851');
    const jacket=c.createLinearGradient(28,142,116,256);jacket.addColorStop(0,'#3a5c72');jacket.addColorStop(1,'#142c42');
    path(jacket,[[24,256],[27,175],[39,151],[58,141],[86,141],[108,154],[119,181],[123,256]]);
    path('#f4e5ce',[[60,143],[84,143],[94,256],[52,256]]);
    path('#233e54',[[40,154],[58,142],[66,189],[50,177],[56,204],[47,256],[25,256]]);
    path('#2a465b',[[101,154],[86,142],[78,189],[95,177],[88,204],[98,256],[123,256]]);
    c.fillStyle=skin;c.fillRect(61,119,22,29);ellipse(72,143,12,6,skin);
    ellipse(48,105,6,10,'#ca8a6b');ellipse(96,105,6,10,'#b87a60');
    ellipse(72,99,25,37,skin);
    ellipse(72,75,27,24,'#27262b');
    path('#27262b',[[46,69],[54,54],[69,51],[88,56],[99,71],[94,94],[89,76],[77,81],[59,76],[50,94]]);
    ellipse(61,98,6,2,'#3d302d');ellipse(83,98,6,2,'#3d302d');
    ellipse(61,103,2.4,2.8,'#292627');ellipse(83,103,2.4,2.8,'#292627');
    path('#ae6c53',[[72,100],[68,115],[75,115]]);
    ellipse(72,122,7,1.6+Math.abs(Math.sin(t*5))*1.4,'#784641');
    c.restore();
  }
  const b=background.getContext('2d'),gradient=b.createLinearGradient(0,0,w,h);
  gradient.addColorStop(0,'#577f91');gradient.addColorStop(.55,'#254857');gradient.addColorStop(1,'#bd8151');
  b.fillStyle=gradient;b.fillRect(0,0,w,h);
  b.fillStyle='#d9bd8b';b.fillRect(10,15,38,101);b.fillStyle='#79a9ae';b.fillRect(14,19,30,93);
  b.fillStyle='#264351';for(let y=35;y<110;y+=22)b.fillRect(14,y,30,2);
  b.fillStyle='#dcaa71';b.fillRect(108,15,25,66);b.fillStyle='#e7d1ab';b.fillRect(111,18,19,60);
  b.fillStyle='#9c494a';b.fillRect(115,35,11,20);b.fillStyle='#173e44';b.fillRect(0,184,w,72);
  b.fillStyle='#ddad70';b.fillRect(0,181,w,4);
  const s=secondary.getContext('2d'),g=s.createLinearGradient(0,0,w,h);g.addColorStop(0,'#fcbb80');g.addColorStop(1,'#254865');s.fillStyle=g;s.fillRect(0,0,w,h);
  for(let i=0;i<4;i++){s.fillStyle=['#20374b','#3b566b','#647d81','#bb995e'][i];s.beginPath();s.moveTo(0,110+i*26);s.lineTo(38,71+i*28);s.lineTo(84,121+i*20);s.lineTo(144,80+i*30);s.lineTo(144,256);s.lineTo(0,256);s.fill();}
  return {
    frame(t){
      actor(subject,t);actor(echoes[0],t-.4);actor(echoes[1],t-.8);
      const c=source.getContext('2d');c.drawImage(background,0,0);c.drawImage(subject,0,0);
      return {source,subject,secondary,echoes,head:{x:72+Math.sin(t*2.1)*6,y:91+Math.sin(t*3.2)*2,height:72}};
    }
  };
}

// One shared pair of video frame atlases; segmentation and tracking are cached per
// decoded frame, not per card. The fallback is only used until the real atlas loads.
let demoData;
function getDemoData(){
 if(demoData||typeof document==='undefined')return demoData;
 const data=demoData={sources:{},mattes:new Map(),heads:new Map(),ready:false,modelReady:false,headReady:false};
 for(const key of ['a','b']){const image=new Image();image.src=new URL('media/demo/'+key+'-source.jpg',import.meta.url).href;data.sources[key]=image;}
 Promise.all(Object.values(data.sources).map(im=>im.decode())).then(()=>{data.ready=true;}).catch(()=>{});
 loadPersonModel().then(()=>{data.modelReady=true;}).catch(()=>{});
 loadHeadTracker().then(()=>{data.headReady=true;}).catch(()=>{});
 return data;
}
export function createPreviewScene(create=defaultCanvas,{sample='a'}={}){
 const fallback=createIllustratedPreviewScene(create);
 if(typeof document==='undefined'||typeof Image==='undefined'||create!==defaultCanvas)return fallback;
 const data=getDemoData(),w=PREVIEW_WIDTH,h=PREVIEW_HEIGHT;
 const frames=new Map();
 function raw(key,index){
   const id=key+index;if(frames.has(id))return frames.get(id);
   const c=create(w,h);c.naturalWidth=w;c.naturalHeight=h;c.getContext('2d').drawImage(data.sources[key],(index%10)*w,Math.floor(index/10)*h,w,h,0,0,w,h);frames.set(id,c);return c;
 }
 function matte(key,index,source){
   const id=key+index;if(data.mattes.has(id))return data.mattes.get(id);
   if(!data.modelReady)return null;
   const result=personLayer(source,w,h,index/10,{x:0,y:0,w,h});
   if(!result)return null;
   const c=create(w,h);c.getContext('2d').drawImage(result.subject,0,0);data.mattes.set(id,c);return c;
 }
 function head(key,index,source){
   const id=key+index;if(data.heads.has(id))return data.heads.get(id);
   if(!data.headReady)return null;
   const result=trackHead(source,{id:'demo-'+key},index/10,false);
   if(!result)return null;
   const point={x:result.x*w,y:result.y*h,height:result.height*h};data.heads.set(id,point);return point;
 }
 return {get real(){return data.ready},frame(t){
   if(!data.ready)return fallback.frame(t);
   const index=Math.min(79,Math.max(0,Math.floor(t*10))),source=raw(sample,index);
   const subject=matte(sample,index,source),point=head(sample,index,source);
   const echoes=[Math.max(0,index-4),Math.max(0,index-8)].map(i=>matte(sample,i,raw(sample,i))).filter(Boolean);
   return {source,subject,head:point,echoes,secondary:raw(sample==='a'?'b':'a',index),real:true};
 }};
}

export function drawEffectPreview(ctx,scene,id,time,{duration=PREVIEW_SECONDS,frameTime=time}={}){
  const t=clamp(time,0,duration-.001),frame=scene.frame(frameTime);
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  if(!id||id==='none'){ctx.drawImage(frame.source,0,0);return;}
  if(id==='through'){
    // Compress the idle portion of the clip. Show the outgoing zoom, the
    // incoming landing and a short hold on the destination in each loop.
    if(t<.55){ctx.drawImage(frame.source,0,0);return;}
    if(t<1.85){
      const elapsed=PREVIEW_SECONDS-.42+(t-.55)/1.3*.42;
      paintEffect(ctx,frame.source,{id,elapsed,length:PREVIEW_SECONDS,outgoing:true,baseZoom:1,head:frame.head,nextFrame:frame.secondary});
    }else if(t<2.65){
      paintEffect(ctx,frame.secondary,{id:'',elapsed:(t-1.85)/.8*.28,length:PREVIEW_SECONDS,incoming:true,baseZoom:1});
    }else ctx.drawImage(frame.secondary,0,0);
    return;
  }
  if(t<.4&&['blackout','spotlight','green','paper','sticky','scene'].includes(id)){
    ctx.drawImage(frame.source,0,0);return;
  }
  if(id==='demo-remove'){ctx.fillStyle='#3a0c12';ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.drawImage(frame.subject||frame.source,0,0);return;}
  if(id==='demo-track'){ctx.drawImage(frame.source,0,0);if(frame.head){const {x,y,height}=frame.head;ctx.strokeStyle='#ff4b55';ctx.lineWidth=1.5;ctx.strokeRect(x-height*.42,y-height*.5,height*.84,height);ctx.fillStyle='#ff4b55';ctx.font='8px system-ui';ctx.fillText('HEAD TRACKED',Math.max(4,x-height*.4),Math.max(10,y-height*.5-4));}return;}
  if(id==='doodle'&&frame.subject){
    ctx.drawImage(frame.source,0,0);
    drawPersonCircle(ctx,[.16,.2,.86,1],t,true);drawPersonOutline(ctx,frame.subject,t);ctx.drawImage(frame.subject,0,0);
    return;
  }
  paintEffect(ctx,frame.source,{id,elapsed:t,length:duration,outgoing:true,baseZoom:1,
    subject:frame.subject,head:frame.head,echoes:frame.echoes,secondary:frame.secondary,nextFrame:frame.secondary});
}

export function createGradePreview(scene,grade,create=defaultCanvas){
  const original=create(PREVIEW_WIDTH,PREVIEW_HEIGHT),graded=create(PREVIEW_WIDTH,PREVIEW_HEIGHT);
  original.getContext('2d').drawImage(scene.frame(1).source,0,0);
  const c=graded.getContext('2d');c.drawImage(original,0,0);
  const data=c.getImageData(0,0,PREVIEW_WIDTH,PREVIEW_HEIGHT);previewGradePixels(data,grade);c.putImageData(data,0,0);
  return {original,graded};
}
export function drawGradePreview(ctx,frames,t){
  const w=ctx.canvas.width,h=ctx.canvas.height;
  ctx.drawImage(frames.graded,0,0);
  // A travelling wipe compares the original and graded shot, then holds the grade.
  const phase=clamp(t/PREVIEW_SECONDS,0,1),x=Math.round(w*(1-clamp((phase-.15)/.55,0,1)));
  if(x>0){ctx.save();ctx.beginPath();ctx.rect(0,0,x,h);ctx.clip();ctx.drawImage(frames.original,0,0);ctx.restore();}
  if(x>0&&x<w){ctx.fillStyle='#ffffff';ctx.fillRect(x-1,0,2,h);}
}

export function drawTemplatePreview(ctx,scene,id,t,kind){
 const frame=scene.frame(t),w=ctx.canvas.width,h=ctx.canvas.height, unit=Math.min(w,h);
 ctx.clearRect(0,0,w,h);ctx.drawImage(frame.source,0,0);
 const words=[{text:'WELCOME',start:0},{text:'TO',start:.3},{text:'STYLEMYVIDEO',start:.6}];
 if(kind==='motion'){
  const cue={text:'WELCOME|TO|STYLEMYVIDEO',motion:id,start:0,length:PREVIEW_SECONDS,color:'#fff'};
  const opts={hasSubject:!!frame.subject,hasMedia:true,photos:[frame.source,frame.secondary]};
  paintEditorial(ctx,cue,t,opts);if(frame.subject)ctx.drawImage(frame.subject,0,0);paintEditorial(ctx,cue,t,{...opts,front:true});return;
 }
 if(kind==='caption'){const style=presetStyle(id);ctx.save();ctx.translate(w/2,h*(style.y??.72));paintWords(ctx,words,style,t,{unit,width:w*.93});ctx.restore();return;}
 if(kind==='look'){const clone=defaultCanvas(w,h);clone.getContext('2d').drawImage(ctx.canvas,0,0);paintClipLooks(ctx,clone,[{id,amount:.7}],{w,h,t,createCanvas:defaultCanvas});return;}
 if(kind==='template'){
  const template=builtInTemplates.find(item=>item.id===id);if(!template)return;
  const p=createDemoProject();applyTemplate(p,template);const clip=p.clips[0];
  const env={w,h,unit,face:frame.head,source:()=>frame.secondary,canvas:ctx.canvas};
  if(clip.person&&clip.personBackdrop&&frame.subject){ctx.fillStyle=clip.personBackdropColor||'#24090d';ctx.fillRect(0,0,w,h);ctx.drawImage(frame.subject,0,0);}
  if(clip.looks?.length){const clone=defaultCanvas(w,h);clone.getContext('2d').drawImage(ctx.canvas,0,0);paintClipLooks(ctx,clone,clip.looks,{w,h,t,createCanvas:defaultCanvas});}
  paintBand(ctx,p.layers,'behind',t,env);if(clip.person&&frame.subject)ctx.drawImage(frame.subject,0,0);
  const style=p.captionKit;if(style){ctx.save();ctx.translate(w/2,h*(style.y??.72));paintWords(ctx,words,style,t,{unit,width:w*.93});ctx.restore();}
  paintBand(ctx,p.layers,'front',t,env);paintBand(ctx,p.layers,'top',t,env);
  if(p.layout?.type!=='none'&&p.layout){const snapshot=defaultCanvas(w,h);snapshot.getContext('2d').drawImage(ctx.canvas,0,0);paintLayout(ctx,p.layout,snapshot,frame.source,t,env);}
 }
}

export function unmountPresetGallery(container){
  const state=galleryStates.get(container);state?.dispose?.();
}
export function mountPresetGallery(container,{items,selected,onChoose,kind='effect',busy=()=>false}){
  const previous=galleryStates.get(container);
  const scroll=container.querySelector('.preset-preview-grid')?.scrollTop||0;
  previous?.dispose?.();
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const state={query:previous?.query||'',playing:previous?.playing??!motion?.matches};
  galleryStates.set(container,state);
  container.replaceChildren();container.dataset.previewKind=kind;
  const tools=document.createElement('div');tools.className='preset-gallery-tools';
  const search=document.createElement('input');search.type='search';search.placeholder=kind==='grade'?'Find a film look…':'Find an effect…';search.value=state.query;search.setAttribute('aria-label',search.placeholder);
  const play=document.createElement('button');play.type='button';play.className='preview-play';
  const syncPlay=()=>{play.textContent=state.playing?'Pause':'Play';play.setAttribute('aria-label',state.playing?'Pause animated previews':'Play animated previews');play.setAttribute('aria-pressed',String(state.playing));};
  syncPlay();tools.append(search,play);
  const grid=document.createElement('div');grid.className='preset-preview-grid';
  const empty=document.createElement('p');empty.className='preset-empty';empty.textContent='No matching presets.';
  container.append(tools,grid,empty);
  const scene=createPreviewScene(),cards=[],visible=new Set();
  let frameId=0,last=0,hovered=null,disposed=false;
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const card=cards.find(c=>c.button===entry.target);if(!card)continue;
      if(entry.isIntersecting){visible.add(card);if(!card.drawn)render(card,card.poster);}else visible.delete(card);
    }
    schedule();
  },{root:container.closest('.inspector')?null:grid,threshold:.1});
  function render(card,t){
    if(kind==='grade'){
      if(!card.frames||card.real!==scene.real){card.frames=createGradePreview(scene,card.item.grade);card.real=scene.real;}
      drawGradePreview(card.ctx,card.frames,t);
    }else if(['motion','caption','template','look'].includes(kind))drawTemplatePreview(card.ctx,scene,card.item.id,t,kind);else drawEffectPreview(card.ctx,scene,card.item.id,t);
    if(scene.real&&['effect','grade','look'].includes(kind)){const c=card.ctx;c.save();c.font='bold 13px system-ui';c.textAlign='center';c.fillStyle='#101318b8';c.fillRect(5,205,134,34);c.fillStyle='#fff';c.fillText(t<1.15?'HELLO!':'WELCOME TO',72,218);c.fillStyle='#ff4b55';c.fillText('STYLEMYVIDEO',72,232);c.restore();}
    card.drawn=true;
  }
  function schedule(){
    if(!disposed&&!frameId&&visible.size&&state.playing&&!document.hidden)frameId=requestAnimationFrame(tick);
  }
  function tick(now){
    frameId=0;if(disposed||!state.playing||document.hidden)return;
    if(now-last>=100&&container.getClientRects().length&&!busy()){
      const targets=[...visible].filter(card=>!card.button.hidden).sort((a,b)=>Number(b===hovered)-Number(a===hovered)).slice(0,4);
      for(const card of targets){
        card.started??=now;render(card,((now-card.started)/1000)%PREVIEW_SECONDS);
      }
      last=now;
    }
    schedule();
  }
  for(const item of items){
    const button=document.createElement('button');button.type='button';button.className='preset-card';button.dataset.presetId=item.id;
    button.title=item.description||item.name;button.setAttribute('aria-pressed',String(selected===item.id));button.setAttribute('aria-label',item.name);
    const canvas=defaultCanvas(PREVIEW_WIDTH,PREVIEW_HEIGHT);canvas.setAttribute('aria-hidden','true');
    const name=document.createElement('span');name.className='preset-name';name.textContent=item.name;
    button.append(canvas,name);grid.append(button);
    const card={button,item,ctx:canvas.getContext('2d'),poster:kind==='grade'?3.05:item.id==='through'?1.7:1.6};cards.push(card);
    const activate=()=>{hovered=card;card.started=undefined;schedule();};
    button.addEventListener('pointerenter',activate);button.addEventListener('focus',activate);
    button.addEventListener('pointerleave',()=>{if(hovered===card)hovered=null;});
    button.addEventListener('blur',()=>{if(hovered===card)hovered=null;});
    button.onclick=()=>onChoose(item);
    observer.observe(button);
  }
  function filter(){
    state.query=search.value;
    const query=state.query.trim().toLowerCase();
    let count=0;for(const card of cards){
      card.button.hidden=!(card.item.name+' '+(card.item.description||'')).toLowerCase().includes(query);
      if(card.button.hidden)visible.delete(card);else count++;
    }
    empty.hidden=!!count;schedule();
  }
  search.oninput=filter;
  play.onclick=()=>{state.playing=!state.playing;syncPlay();if(!state.playing){cancelAnimationFrame(frameId);frameId=0;}else schedule();};
  const visibility=()=>{if(document.hidden){cancelAnimationFrame(frameId);frameId=0;}else schedule();};
  document.addEventListener('visibilitychange',visibility);
  state.dispose=()=>{disposed=true;observer.disconnect();cancelAnimationFrame(frameId);document.removeEventListener('visibilitychange',visibility);};
  filter();grid.scrollTop=scroll;
}
