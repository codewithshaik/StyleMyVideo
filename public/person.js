let engine, loading, last;
let input, mask, subject;
const frameSize = 256;
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));

export function loadPersonModel() {
  loading ||= import('./vision/vision_bundle.mjs').then(async ({FilesetResolver,ImageSegmenter}) => {
    const files = await FilesetResolver.forVisionTasks('/vision');
    engine = await ImageSegmenter.createFromOptions(files,{
      baseOptions:{modelAssetPath:'/vision/person.tflite',delegate:'CPU'},
      runningMode:'IMAGE',
      outputConfidenceMasks:true,
      outputCategoryMask:false,
    });
    input = document.createElement('canvas');
    mask = document.createElement('canvas');
    subject = document.createElement('canvas');
  }).catch(error => {
    loading = undefined;
    throw error;
  });
  return loading;
}

export function retainPersonMask(previous,source,frame,second,bounds,maxAge=.32){
  if(bounds)return {source,frame,bounds,validAt:second,stale:false};
  if(previous?.source===source&&second>=previous.validAt&&second-previous.validAt<=maxAge){
    return {...previous,frame,stale:true};
  }
  return {source,frame,bounds:null,validAt:second,stale:false};
}

export function personLayer(source,width,height,second,crop) {
  if (!engine) return null;
  const video = source instanceof HTMLVideoElement || source.offlineFrame === true;
  const frame = video ? Math.round(second*(source.offlineFrame?30:12)) : 0;
  if (last?.source !== source || last?.frame !== frame) {
    const previous=last?.source===source?last:undefined;
    const sw=source.videoWidth || source.naturalWidth;
    const sh=source.videoHeight || source.naturalHeight;
    const scale=frameSize/Math.max(sw,sh);
    input.width=Math.max(2,Math.round(sw*scale));
    input.height=Math.max(2,Math.round(sh*scale));
    input.getContext('2d').drawImage(source,0,0,input.width,input.height);
    let bounds;
    try{
      engine.segment(input,result => {
        const field = result.confidenceMasks?.[0];
        if (!field) return;
        const isBackground = result.confidenceMasks.length > 1;
        const pixels = field.getAsFloat32Array();
        const w = field.width, h = field.height;
        const ctx = mask.getContext('2d');
        const alpha = ctx.createImageData(w,h);
        let left=w, top=h, right=0, bottom=0, count=0;
        for (let i=0;i<pixels.length;i++) {
          const probability = isBackground ? 1-pixels[i] : pixels[i];
          const edge=clamp((probability-.38)/.36,0,1);
          alpha.data[4*i+3] = 255*edge*edge*(3-2*edge);
          if (probability>.67) {
            const x=i%w,y=Math.floor(i/w);
            left=Math.min(left,x);right=Math.max(right,x);
            top=Math.min(top,y);bottom=Math.max(bottom,y);
            count++;
          }
        }
        if (count < w*h*.012 || right <= left || bottom <= top) return;
        mask.width=w;mask.height=h;
        mask.getContext('2d').putImageData(alpha,0,0);
        bounds = [left/w,top/h,(right+1)/w,(bottom+1)/h];
      });
    }catch{}
    last=retainPersonMask(previous,source,frame,second,bounds);
  }
  if (!last.bounds) return null;
  if (subject.width !== width || subject.height !== height) {
    subject.width = width;
    subject.height = height;
  }
  const ctx=subject.getContext('2d');
  ctx.clearRect(0,0,width,height);
  ctx.drawImage(source,crop.x,crop.y,crop.w,crop.h);
  ctx.globalCompositeOperation='destination-in';
  ctx.drawImage(mask,crop.x,crop.y,crop.w,crop.h);
  ctx.globalCompositeOperation='source-over';
  const [l,t,r,b]=last.bounds;
  const bounds=[(crop.x+l*crop.w)/width,(crop.y+t*crop.h)/height,(crop.x+r*crop.w)/width,(crop.y+b*crop.h)/height].map(value=>clamp(value,0,1));
  return {subject,bounds};
}

export function drawPersonCircle(ctx,bounds,seconds,boil) {
  const {width:w,height:h}=ctx.canvas;
  const [left,top,right,bottom]=bounds;
  const x=(left+right)*w/2,y=(top+bottom)*h/2;
  const rx=Math.min(w*.49,(right-left)*w*.55+w*.04);
  const ry=Math.min(h*.49,(bottom-top)*h*.55+h*.035);
  const frame=Math.floor(seconds*8);
  ctx.save();
  ctx.lineWidth=Math.min(w,h)*.009;
  ctx.lineJoin='round';
  ctx.strokeStyle='#ff4b55';
  ctx.beginPath();
  for(let i=0;i<=48;i++) {
    const angle=i%48*Math.PI/24;
    const jitter=boil ? 1+Math.sin((i%48)*7.7+frame*11.3)*.035 : 1;
    const px=x+Math.cos(angle)*rx*jitter,py=y+Math.sin(angle)*ry*jitter;
    if(i) ctx.lineTo(px,py); else ctx.moveTo(px,py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

export function drawPersonOutline(ctx,subject,seconds) {
  const {width:w,height:h}=ctx.canvas;
  ctx.save();
  ctx.shadowColor='#ff4b55';
  ctx.shadowBlur=Math.min(w,h)*(.013+.004*Math.sin(Math.floor(seconds*8)));
  for (const [x,y] of [[3,0],[-3,0],[0,3],[0,-3]]) ctx.drawImage(subject,x,y);
  ctx.restore();
}
