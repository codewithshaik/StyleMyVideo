let detector, loading, surface, track;
export const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

export async function loadHeadTracker() {
  loading ||= Promise.all([import('./vision/vision_bundle.mjs'),import('./headmodel.js')]).then(async ([vision,asset])=>{
    const files=await vision.FilesetResolver.forVisionTasks('/vision');
    const modelAssetBuffer=Uint8Array.from(atob(asset.default),letter=>letter.charCodeAt(0));
    detector=await vision.FaceDetector.createFromOptions(files,{
      baseOptions:{modelAssetBuffer,delegate:'CPU'},runningMode:'IMAGE',
      minDetectionConfidence:.46,minSuppressionThreshold:.35,
    });
    surface=document.createElement('canvas');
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

export function trackHead(source,clip,second,playing) {
  if(!detector || source.seeking) return track?.clip===clip.id ? track.point : undefined;
  const sw=source.videoWidth || source.naturalWidth;
  const sh=source.videoHeight || source.naturalHeight;
  const reset=track?.clip!==clip.id || track.source!==source || track.seed!==clip.headSubject
    || Math.abs(second-track.time)>.32 || second < track.time-.025;
  if(reset) track={clip:clip.id,source,seed:clip.headSubject,lastSample:-Infinity,lastSeen:-Infinity,time:second};
  const frameTime=track.time;
  track.time=second;
  if(Math.abs(second-track.lastSample)>=1/13 || (!playing && second!==track.lastSample)){
    track.lastSample=second;
    const scale=320/Math.max(sw,sh);
    const w=Math.max(2,Math.round(sw*scale)),h=Math.max(2,Math.round(sh*scale));
    if(surface.width!==w || surface.height!==h){surface.width=w;surface.height=h;}
    surface.getContext('2d').drawImage(source,0,0,w,h);
    const faces=detector.detect(surface).detections.flatMap(detection=>{
      const b=detection.boundingBox;
      if(!b || b.width<4 || b.height<4)return [];
      const confidence=detection.categories[0]?.score || .5;
      return [{x:(b.originX+b.width/2)/w,y:(b.originY+b.height*.48)/h,
        width:b.width/w,height:b.height/h,confidence}];
    });
    const target=track.goal || track.seed;
    const ordered=faces.sort((a,b)=>target ? distance(target,a)-distance(target,b) : b.width*b.confidence-a.width*a.confidence);
    const face=ordered[0];
    const radius=track.goal ? Math.max(.18,track.goal.width*1.35) : .22;
    const disjoint=target && face && distance(target,face)>radius;
    const lost=second-track.lastSeen;
    if(face && (!disjoint || (!track.seed && lost>.45))){
      track.goal=face;
      track.lastSeen=second;
      track.point ||= {...face};
    }else if(lost>.60){
      track.goal=undefined;
      track.point=undefined;
    }
  }
  if(track.point && track.goal){
    const amount=!playing ? 1 : 1-Math.exp(-Math.max(0,second-frameTime)*23);
    for(const key of ['x','y','width','height']) track.point[key]+=(track.goal[key]-track.point[key])*amount;
  }
  return track.point;
}

export const captionStyles=[
  ['halo','Head Halo · mixed type'],['karaoke','Karaoke highlight'],['float','Float'],['rise','Rise'],['pop','Pop'],
  ['bounce','Bounce'],['slide','Slide'],['type','Typewriter'],['fade','Fade'],
  ['scroll','Scroll'],['static','Static'],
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
    default: return {};
  }
}
