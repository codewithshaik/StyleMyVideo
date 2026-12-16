let detector, loading, surface, surfaceContext, track;
export const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const grayAt=(image,x,y)=>{
  const px=clamp(Math.round(x),0,image.width-1),py=clamp(Math.round(y),0,image.height-1),i=(py*image.width+px)*4;
  return image.data[i]*.299+image.data[i+1]*.587+image.data[i+2]*.114;
};

function grayscalePatch(image,cx,cy,side,size=12) {
  if(side>image.width||side>image.height)return undefined;
  const step=side/size;
  const values=new Float32Array(size*size);
  let mean=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const value=grayAt(image,cx+((x+.5)/size-.5)*side,cy+((y+.5)/size-.5)*side);
    values[y*size+x]=value;mean+=value;
  }
  mean/=values.length;
  let norm=0;
  for(let i=0;i<values.length;i++){values[i]-=mean;norm+=values[i]*values[i];}
  norm=Math.sqrt(norm);
  if(norm<1)return undefined;
  for(let i=0;i<values.length;i++)values[i]/=norm;
  return values;
}

export function createVisualTemplate(image,cx,cy,side,size=12) {
  return grayscalePatch(image,cx,cy,side,size);
}

export function matchVisualTemplate(image,template,center,side,radius,size=12) {
  if(!image?.data||!template||!center||side<4)return undefined;
  size=Math.round(Math.sqrt(template.length));
  if(size*size!==template.length)return undefined;
  const step=Math.max(2,Math.round(side/10));
  const candidate=new Float32Array(template.length);
  let best,score=-1;
  const left=Math.max(0,center.x-radius),right=Math.min(image.width-1,center.x+radius);
  const top=Math.max(0,center.y-radius),bottom=Math.min(image.height-1,center.y+radius);
  for(let y=Math.round(top);y<=bottom;y+=step)for(let x=Math.round(left);x<=right;x+=step){
    let mean=0;
    for(let py=0;py<size;py++)for(let px=0;px<size;px++){
      const i=py*size+px;
      candidate[i]=grayAt(image,x+((px+.5)/size-.5)*side,y+((py+.5)/size-.5)*side);
      mean+=candidate[i];
    }
    mean/=candidate.length;
    let norm=0,similarity=0;
    for(let i=0;i<candidate.length;i++){
      const centered=candidate[i]-mean;
      norm+=centered*centered;
      similarity+=template[i]*centered;
    }
    if(norm<1)continue;
    similarity/=Math.sqrt(norm);
    if(similarity>score){score=similarity;best={x,y,score};}
  }
  return best;
}

export async function loadHeadTracker() {
  loading ||= Promise.all([import('./vision/vision_bundle.mjs'),import('./headmodel.js')]).then(async ([vision,asset])=>{
    const files=await vision.FilesetResolver.forVisionTasks('/vision');
    const modelAssetBuffer=Uint8Array.from(atob(asset.default),letter=>letter.charCodeAt(0));
    detector=await vision.FaceDetector.createFromOptions(files,{
      baseOptions:{modelAssetBuffer,delegate:'CPU'},runningMode:'IMAGE',
      minDetectionConfidence:.28,minSuppressionThreshold:.35,
    });
    surface=document.createElement('canvas');
    surfaceContext=surface.getContext('2d',{willReadFrequently:true});
  }).catch(error=>{loading=undefined;throw error;});
  return loading;
}

export function clipFrame(width,height,sw,sh,zoom=1,face,lock) {
  const fit=Math.max(width/sw,height/sh);
  let scale=fit*Math.max(1,zoom);
  if(face && lock){
    const horizontal=Math.max(lock.x*width/Math.max(.02,face.x),(1-lock.x)*width/Math.max(.02,1-face.x))/sw;
    const vertical=Math.max(lock.y*height/Math.max(.02,face.y),(1-lock.y)*height/Math.max(.02,1-face.y))/sh;
    scale=Math.max(scale,Math.min(fit*2.5,Math.max(horizontal,vertical)));
  }
  const dw=sw*scale, dh=sh*scale;
  const x=face && lock ? lock.x*width-face.x*dw : (width-dw)/2;
  const y=face && lock ? lock.y*height-face.y*dh : (height-dh)/2;
  return {x:clamp(x,width-dw,0),y:clamp(y,height-dh,0),w:dw,h:dh};
}

export function smoothTrackingPoint(current,target,elapsed,confidence=1,playing=true){
  if(!target)return current;
  if(!current||!playing)return {...target};
  const rate=confidence<.55?10:confidence<.75?16:24;
  const amount=1-Math.exp(-Math.max(0,elapsed)*rate);
  return Object.fromEntries(['x','y','width','height'].map(key=>[
    key,Number(current[key]||0)+(Number(target[key]||0)-Number(current[key]||0))*amount,
  ]));
}

export function trackHead(source,clip,second,playing) {
  if(!detector || source.seeking) return track?.clip===clip.id ? track.point : undefined;
  const sw=source.videoWidth || source.naturalWidth;
  const sh=source.videoHeight || source.naturalHeight;
  const reset=track?.clip!==clip.id || track.source!==source || track.seed!==clip.headSubject
    || Math.abs(second-track.time)>.32 || second < track.time-.025;
  if(reset) track={clip:clip.id,source,seed:clip.headSubject,lastSample:-Infinity,lastSeen:-Infinity,time:second,status:'searching'};
  const frameTime=track.time;
  track.time=second;
  if(Math.abs(second-track.lastSample)>=1/13 || (!playing && second!==track.lastSample)){
    track.lastSample=second;
    const scale=480/Math.max(sw,sh);
    const w=Math.max(2,Math.round(sw*scale)),h=Math.max(2,Math.round(sh*scale));
    if(surface.width!==w || surface.height!==h){surface.width=w;surface.height=h;}
    surfaceContext.drawImage(source,0,0,w,h);
    const faces=detector.detect(surface).detections.flatMap(detection=>{
      const b=detection.boundingBox;
      if(!b || b.width<4 || b.height<4)return [];
      const confidence=detection.categories[0]?.score || .5;
      return [{x:(b.originX+b.width/2)/w,y:(b.originY+b.height*.48)/h,
        width:b.width/w,height:b.height/h,confidence}];
    });
    const frame=surfaceContext.getImageData(0,0,w,h);
    const target=track.goal || track.seed;
    const ordered=faces.sort((a,b)=>target ? distance(target,a)-distance(target,b) : b.width*b.confidence-a.width*a.confidence);
    let face=ordered[0];
    const detectionRadius=track.goal ? Math.max(.18,track.goal.width*1.35) : .22;
    const detectorMissedTarget=target&&face&&distance(target,face)>detectionRadius;
    if((!face||detectorMissedTarget)&&target){
      const center={x:target.x*w,y:target.y*h};
      const side=track.templateSide || Math.max(18,Math.min(w,h)*.075);
      track.template ||= grayscalePatch(frame,center.x,center.y,side);
      const match=matchVisualTemplate(frame,track.template,center,side,Math.max(12,Math.min(w,h)*.18));
      if(match?.score>=.42){
        face={x:match.x/w,y:match.y/h,width:side/w,height:side/h,confidence:match.score};
        const updated=grayscalePatch(frame,match.x,match.y,side);
        if(updated&&match.score>.67){
          for(let i=0;i<updated.length;i++)track.template[i]=track.template[i]*.88+updated[i]*.12;
        }
      }
      track.templateSide=side;
    }else if(face){
      const side=Math.max(18,Math.min(w,h)*Math.max(.075,face.width*.65));
      const updated=grayscalePatch(frame,face.x*w,face.y*h,side);
      if(updated){track.template=updated;track.templateSide=side;}
    }
    const radius=track.goal ? Math.max(.18,track.goal.width*1.35) : .22;
    const disjoint=target && face && distance(target,face)>radius;
    const lost=second-track.lastSeen;
    if(face && !disjoint){
      track.goal=face;
      track.lastSeen=second;
      track.status='tracking';
      track.point ||= {...face};
    }else track.status=track.point ? (lost>.60?'lost':'holding') : 'searching';
  }
  if(track.point && track.goal){
    track.point=smoothTrackingPoint(track.point,track.goal,second-frameTime,track.goal.confidence,playing);
  }
  return track.point;
}

export function headTrackingStatus(){return track?.status || 'searching';}

export const captionStyles=[
  ['halo','Head Halo · mixed type'],['karaoke','Karaoke highlight'],['float','Float'],['rise','Rise'],['pop','Pop'],
  ['bounce','Bounce'],['slide','Slide'],['type','Typewriter'],['fade','Fade'],
  ['scroll','Scroll'],['static','Static'],['stomp','Impact pop'],['drift','Soft drift'],
];

export const captionDesigns=[
  ['creator','Creator bold · outlined'],['marker','Marker highlight'],['box','Word pop box'],
  ['neon','Neon glow'],['editorial','Editorial serif'],['zine','Zine cutout'],['minimal','Clean minimal'],
];

export function captionAnimation(style,time,progress,size,duration,wordProgress){
  const n=1-clamp(progress,0,1);
  switch(style){
    case 'float': return {y:Math.sin(time*5)*size*.24,x:Math.sin(time*3)*size*.12};
    case 'rise': return {y:n*n*size*.8,alpha:1-n};
    case 'pop': return {scale:1-n*.36+Math.sin(progress*Math.PI)*.16};
    case 'bounce': return {y:-Math.abs(Math.sin(progress*Math.PI*2))*n*size*.9};
    case 'slide': return {x:n*n*size*2.7,alpha:1-n*.8};
    case 'fade': return {alpha:Math.min(1,time/.23,(duration-time)/.20)};
    case 'scroll': return {y:size*.60*(1-2*progress)};
    case 'karaoke': return {y:(1-wordProgress)*size*.25,highlight:true};
    case 'stomp': return {y:-n*size*.58,scale:.78+n*.22+Math.sin(progress*Math.PI)*.12};
    case 'drift': return {y:Math.sin(time*2.6)*size*.16,x:Math.sin(time*1.7)*size*.08};
    default: return {};
  }
}
