import {paintEffect} from './effects.js';
import {paintFrameTransition} from './autocut.js';
import {paintEditorial,motionStyles} from './motion.js';
import {defaultColorGrade,paintColorGrade} from './color.js';
import {loadHeadTracker,trackHead,clipFrame} from './tracking.js';
import {loadPersonModel,personLayer} from './person.js';

const $=id=>document.getElementById(id),canvas=$('preview'),ctx=canvas.getContext('2d');
let video,objectUrl,running=false;
const status=value=>$('status').textContent=value;
async function loadVideo(blob,name){
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  objectUrl=URL.createObjectURL(blob);video=document.createElement('video');
  video.preload='auto';video.muted=true;video.playsInline=true;video.src=objectUrl;
  await new Promise((resolve,reject)=>{
    video.addEventListener('loadeddata',resolve,{once:true});
    video.addEventListener('error',()=>reject(new Error('Could not decode '+name+'.')),{once:true});
  });
  status('Loaded '+name+' · stays on this device.');
}
async function loadProjectVideo(){
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('reelcraft',1);r.onupgradeneeded=()=>r.result.createObjectStore('studio');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  try{
    const records=await new Promise((resolve,reject)=>{const r=db.transaction('studio','readonly').objectStore('studio').getAll(IDBKeyRange.bound('asset:','asset:\uffff'));r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const asset=records.find(item=>item.kind==='video'&&item.blob);
    if(!asset)throw new Error('No saved project video. Choose a local file instead.');
    await loadVideo(asset.blob,asset.name);
  }finally{db.close();}
}
function seek(time){
  if(Math.abs(video.currentTime-time)<.012)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Timed out seeking the test clip.')),3000);
    video.addEventListener('seeked',()=>{clearTimeout(timer);resolve();},{once:true});video.currentTime=time;
  });
}
function outputSize(longEdge){
  const portrait=video.videoHeight>video.videoWidth,ratio=video.videoWidth/video.videoHeight;
  return portrait?[Math.round(longEdge*ratio),longEdge]:[longEdge,Math.round(longEdge/ratio)];
}
const percentile=(values,p)=>values.slice().sort((a,b)=>a-b)[Math.min(values.length-1,Math.floor(values.length*p))]||0;
async function run(){
  if(running)return;
  if(!video)return status('Load footage from the local project or choose a file.');
  running=true;$('run').disabled=true;
  const count=Number($('frames').value),[w,h]=outputSize(Number($('size').value));
  canvas.width=w;canvas.height=h;
  const clip={id:'load-test',headMode:'both',headAnchor:{x:.5,y:.39},headZoom:1.25};
  const frameTimes=[],headTimes=[],matteTimes=[];let held=0;
  try{
    if($('head').checked){status('Loading head tracking model…');await loadHeadTracker();}
    if($('person').checked){status('Loading person cutout model…');await loadPersonModel();}
    const duration=Math.max(.1,Math.min(video.duration,20)),started=performance.now();
    for(let i=0;i<count;i++){
      const frameStart=performance.now(),time=i/count*duration;
      await seek(time);
      const sourceTime=video.currentTime,headStart=performance.now();
      const face=$('head').checked?trackHead(video,clip,sourceTime,true):undefined;
      if($('head').checked)headTimes.push(performance.now()-headStart);
      const crop=clipFrame(w,h,video.videoWidth,video.videoHeight,1.04,face,clip.headAnchor);
      ctx.fillStyle='#11131b';ctx.fillRect(0,0,w,h);
      const matteStart=performance.now(),layers=$('person').checked?personLayer(video,w,h,sourceTime,crop):null;
      if($('person').checked)matteTimes.push(performance.now()-matteStart);
      if(layers){
        const background=ctx.createLinearGradient(0,0,w,h);background.addColorStop(0,'#182037');background.addColorStop(1,'#663c68');
        ctx.fillStyle=background;ctx.fillRect(0,0,w,h);ctx.drawImage(layers.subject,0,0);if(layers.stale)held++;
      }else ctx.drawImage(video,crop.x,crop.y,crop.w,crop.h);
      for(const id of ['orbit','headlines','phone'])paintEffect(ctx,video,{id,copy:'TRACK | CUT | MOVE',elapsed:time,length:duration,incoming:false,outgoing:false,baseZoom:1.04});
      paintEditorial(ctx,{start:0,length:duration,motion:motionStyles[i%motionStyles.length][0],text:'MAKE|IT|MOVE',color:'#fff'},time,{front:false,hasSubject:Boolean(layers),hasMedia:true,photos:[video]});
      paintFrameTransition(ctx,{transition:i%2?'flash':'push',start:time-.16,length:.4},time);
      if($('grade').checked)paintColorGrade(ctx,{...defaultColorGrade(),exposure:.12,contrast:1.08,saturation:1.1,temperature:.08});
      frameTimes.push(performance.now()-frameStart);
      if(i%5===0||i===count-1){status(`Frame ${i+1}/${count} · ${Math.round(100*(i+1)/count)}%`);$('results').textContent=`Running ${w}×${h} · ${count} frames\nHead tracking ${$('head').checked?'on':'off'} · person cutout ${$('person').checked?'on':'off'} · grade ${$('grade').checked?'on':'off'}\nNo footage is uploaded.`;}
      if(i+1<count)await new Promise(requestAnimationFrame);
    }
    const seconds=(performance.now()-started)/1000,avg=frameTimes.reduce((a,b)=>a+b,0)/count;
    const dropped=frameTimes.filter(value=>value>1000/30).length,heap=performance.memory?.usedJSHeapSize;
    $('results').textContent=[
      `Completed ${count} frames at ${w}×${h} in ${seconds.toFixed(1)} s`,
      `Effective rate ${(count/seconds).toFixed(1)} fps · average frame work ${avg.toFixed(1)} ms`,
      `p95 frame work ${percentile(frameTimes,.95).toFixed(1)} ms · over 33 ms ${dropped} (${(100*dropped/count).toFixed(1)}%)`,
      `Head-analysis average ${headTimes.length?(headTimes.reduce((a,b)=>a+b,0)/headTimes.length).toFixed(1)+' ms':'off'}`,
      `Matte average ${matteTimes.length?(matteTimes.reduce((a,b)=>a+b,0)/matteTimes.length).toFixed(1)+' ms':'off'} · held frames ${held}`,
      `JS heap ${heap?`${(heap/1048576).toFixed(0)} MB`:'not exposed by this browser'}`,
      'This run measures the current device, browser, codec and thermal state.',
    ].join('\n');status('Load test complete · results stayed on this device.');
  }catch(error){status(error.message);$('results').textContent='Test stopped. '+error.message;}
  finally{running=false;$('run').disabled=false;}
}
$('footage').onchange=async()=>{const file=$('footage').files?.[0];if(file)try{await loadVideo(file,file.name);}catch(error){status(error.message);}};
$('project-footage').onclick=async()=>{try{await loadProjectVideo();}catch(error){status(error.message);}};
$('run').onclick=run;
