export const matteEffects=new Set(['sticker','orbit','wall','headlines','break','green','paper','doodle','vertigo','rack','depth','clone','shatter']);
export const faceEffects=new Set(['blackout','spotlight','sticky','through']);
export const effects = [
  ['rack','Rack Focus','Pull focus to the subject with a slow push-in.',''],
  ['blackout','Blackout','Black out the scene outside the face.',''],
  ['spotlight','Spotlight','Follow the face with a tapered beam.',''],
  ['depth','Depth Scatter / 3D Layers','Separate five floating labels with |.','IDEA | FRAME | FOCUS | CUT | PLAY'],
  ['sticky','Sticky Text','Follow the tracked head.','SECRET'],
  ['scene','Scene Text','Place text on an angled plane.','IN FRAME'],
  ['clone','Clone','Slide two delayed matte echoes out from the subject.',''],
  ['shatter','Shatter 3D','Scatter rotating video tiles around the subject.',''],
  ['orbit','Orbit','Floating cards circle the shot.','EXPLORE'],
  ['wall','Couch Wall','Layered scene panels surround the shot.','THE STUDIO'],
  ['ui','UI World','The shot plays inside an animated interface.','PROJECT FILES'],
  ['break','Frame Break','A slice of the image crosses the frame border.',''],
  ['zoom','Digital Zoom','A quick punch-in emphasizes the shot.',''],
  ['phone','Phone Mockup','A phone frame surrounds the footage.',''],
  ['check','Checklist','Checks appear one line at a time.','Plan | Shoot | Edit'],
  ['headlines','Headline Wall','Headlines animate around the shot.','THE BIG IDEA | ON LOCATION | THE FINAL CUT'],
  ['through','Zoom-through Cut','Punch in at the tail and land on the next shot.',''],
  ['chart','Chart Grow','Animate bars. Edit the values as three numbers separated by vertical bars.','24 | 62 | 90'],
  ['reveal','Pull-back Reveal','Pull away from a close crop into a framed shot.',''],
  ['green','Green Screen','Replace saturated greens with a gradient. Best on green-screen footage.',''],
  ['paper','Paper Cut','A keyed subject or bordered cutout floats over paper.',''],
  ['doodle','Doodle Boil','Hand-drawn lines redraw at eight frames per second.','LOOK HERE'],
  ['vertigo','Vertigo','Opposing foreground and background zooms simulate a dolly zoom.',''],
  ['cover','Cover Story','Turn the shot into an animated magazine cover.','THE EDIT'],
  ['glass','Glass Type','Glass lettering reveals the video beneath it.','FRAME'],
  ['zine','Zine Collage','Layer paper, tape, and a punchy editorial title.','CUT | PASTE | MOVE'],
  ['split','Close / Wide Split','Compare a detail crop with the full framing.','DETAIL | WIDE'],
  // Motion-graphics looks in the spirit of pixelfx's (github.com/patch-gg/pixelfx) categorized effect
  // library — reimplemented here as full-resolution canvas overlays to match this editor's own look.
  ['fire','Fire Wipe','Flames rise from the bottom edge to reveal the shot.',''],
  ['lightning','Lightning Flash','A jagged bolt and white flash strike the frame.',''],
  ['frost','Frost Spread','Icy fractal lines spread out from the center.',''],
  ['pixel-shatter','Pixel Shatter','The shot breaks into tiles that fly outward.',''],
  // Two more full-resolution canvas looks, in the two techniques real viral Claude-made motion graphics
  // lean on most after plain canvas work (shader-style glow fields, and the depth-parallax look usually
  // built with Three.js) — reimplemented natively here with gradients and layered shots, no WebGL or a
  // 3D engine required.
  ['plasma','Plasma Glow','An animated glowing color field behind the shot, in the spirit of a shader look.',''],
  ['parallax','Parallax Drift','Layered depth copies of the shot drift past each other for a pseudo-3D dolly look.',''],
  // The rest of the creator effect list: stacked cards, editorial serif type, social overlays, comparisons and stickers.
  ['stack','The Stack','The shot and copies cascade in as cards stacked in 3D perspective.','ONE | TWO | THREE'],
  ['serif','Serif Flow','Editorial italic serif lines drift and settle across the shot.','a quiet | kind of | power'],
  ['comments','Comment Bubble','Social comment bubbles pop up one after another.','this is insane 🔥 | how did you do this?? | saving this'],
  ['chips','Chip Row','Pill tags pop in one at a time in a row.','FAST | SIMPLE | FREE'],
  ['prompt','Prompt Box','An AI prompt box types the text, then sends it.','make my video look cinematic'],
  ['before-after','Before + After','A wipe compares the flat original with the finished look.','BEFORE | AFTER'],
  ['sticker','Freeze Sticker','Freeze the frame, cut the subject out as a sticker and add a callout label.','THIS IS ME'],
].map(([id,name,description,defaultText]) => ({id,name,description,defaultText}));

const catalog = new Map(effects.map(effect => [effect.id,effect]));
const clamp = (value,min=0,max=1) => Math.min(max,Math.max(min,value));
const ease = value => {const t = clamp(value); return t*t*(3-2*t);};
let keyCanvas, textCanvas, shatterCanvas;

function rounded(ctx,x,y,w,h,r) {
  ctx.beginPath();
  ctx.roundRect(x,y,w,h,Math.min(r,w/2,h/2));
}
function box(ctx,x,y,w,h,r,fill,stroke,width=2) {
  rounded(ctx,x,y,w,h,r);
  if (fill) {ctx.fillStyle=fill;ctx.fill();}
  if (stroke) {ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
}
function shot(ctx,source,x,y,w,h,zoom=1,r=0,focusX=.5,focusY=.5,contain=false) {
  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  const scale = (contain ? Math.min(w/sw,h/sh) : Math.max(w/sw,h/sh)) * zoom;
  ctx.save();
  rounded(ctx,x,y,w,h,r);
  ctx.clip();
  ctx.drawImage(source,x+(w-sw*scale)*focusX,y+(h-sh*scale)*focusY,sw*scale,sh*scale);
  ctx.restore();
}
function fitTextFont(ctx,value,size,max){
  const font=px=>'800 '+Math.max(1,Math.round(px))+'px Arial, sans-serif';
  ctx.font=font(size);
  if(max){
    const width=ctx.measureText(value)?.width??0;
    if(width>max)ctx.font=font(size*max/width);
  }
}
function text(ctx,value,x,y,size,color='#fff',align='center',max) {
  fitTextFont(ctx,value,size,max);
  ctx.textAlign=align;
  ctx.textBaseline='middle';
  ctx.fillStyle=color;
  ctx.fillText(value,x,y);
}
function surface(canvas,w,h) {
  canvas ||= document.createElement('canvas');
  if (canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h;}
  return canvas;
}
function keyed(source,w,h) {
  // A capped processing surface keeps CPU keying usable during a draft export.
  const scale=Math.min(1,480/Math.max(w,h));
  const kw=Math.round(w*scale), kh=Math.round(h*scale);
  keyCanvas=surface(keyCanvas,kw,kh);
  const c=keyCanvas.getContext('2d',{willReadFrequently:true});
  c.clearRect(0,0,kw,kh);
  shot(c,source,0,0,kw,kh);
  const frame=c.getImageData(0,0,kw,kh);
  const pixels=frame.data;
  let removed=0;
  for(let i=0;i<pixels.length;i+=4) {
    const red=pixels[i],green=pixels[i+1],blue=pixels[i+2];
    const excess=green-Math.max(red,blue);
    if(green>78 && excess>24 && green>1.17*Math.max(red,blue)) {
      const alpha=1-clamp((excess-24)/45);
      pixels[i+3]=255*alpha;
      pixels[i+1]=Math.min(green,Math.max(red,blue)+23);
      if(alpha<.25) removed++;
    }
  }
  c.putImageData(frame,0,0);
  return {canvas:keyCanvas, hasKey:removed>kw*kh*.04};
}
function wash(ctx,w,h,colors) {
  const gradient=ctx.createLinearGradient(0,0,w,h);
  colors.forEach((color,index)=>gradient.addColorStop(index/(colors.length-1),color));
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,w,h);
}
function card(ctx,source,x,y,w,h,angle,front,unit) {
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  const r=unit*.025;
  box(ctx,-w/2,-h/2,w,h,r,front?'#e7e9ef':'#25263a','#ffffff8c',unit*.003);
  shot(ctx,source,-w*.46,-h*.43,w*.92,h*.76,front?1:1.6,r);
  box(ctx,-w*.35,h*.38,w*.7,unit*.008,unit*.01,front?'#a1a1b7':'#737698');
  ctx.restore();
}

export function paintEffect(ctx,source,{id,copy,secondary,elapsed,length,incoming,outgoing,baseZoom,subject,head,echoes,nextFrame}) {
  const effect=catalog.get(id);
  if (!effect && !incoming) return false;
  const {width:w,height:h}=ctx.canvas;
  const s=Math.min(w,h), a=clamp(elapsed/Math.max(length,.01));
  const enter=ease(elapsed/.65), tail=ease((elapsed-(length-.42))/.42);
  const title=copy || effect?.defaultText || '';
  const lines=title.split('|').map(line=>line.trim()).filter(Boolean).slice(0,5);
  const accent='#deff61', center=w/2;
  const full=(value=1)=>shot(ctx,source,0,0,w,h,value);
  ctx.save();
  const hx=head?.x??center,hy=head?.y??h*.34;
  switch(id) {
    case 'rack': {
      const z=1+.08*a;
      ctx.save();ctx.translate(w/2,h/2);ctx.scale(z,z);ctx.translate(-w/2,-h/2);
      ctx.filter='blur('+s*.027*ease(a)+'px)';full(1.04);ctx.filter='none';
      if(subject)ctx.drawImage(subject,0,0);
      ctx.restore();break;
    }
    case 'blackout':
    case 'spotlight': {
      full();
      const radius=Math.max(s*.16,(head?.height||0)*.78);
      const light=ctx.createRadialGradient(hx,hy,radius*.65,hx,hy,radius*1.5);
      light.addColorStop(0,'#0000');light.addColorStop(1,id==='blackout'?'#000':'rgba(0,0,0,.7)');
      ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
      if(id==='spotlight'){
        const beam=ctx.createLinearGradient(0,0,0,h);
        beam.addColorStop(0,'#fff2bd48');beam.addColorStop(1,'#fff2bd00');
        ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(hx-radius*.3,0);ctx.lineTo(hx+radius*.3,0);
        ctx.lineTo(hx+radius*2,h);ctx.lineTo(hx-radius*2,h);ctx.fill();
      }
      break;
    }
    case 'depth': {
      full();
      for(let i=0;i<5;i++){
        if(i===3&&subject)ctx.drawImage(subject,0,0);
        ctx.save();if(i>2)ctx.filter='blur('+s*.003*(i-2)+'px)';
        text(ctx,lines[i%lines.length]||'DEPTH',w*(.5+.25*Math.cos(i*2)+.025*(i+1)*Math.sin(elapsed)),h*(.19+i*.15),s*(.048+i*.019),i%2?accent:'#fff','center',w*.6);
        ctx.restore();
      }break;
    }
    case 'sticky':
      full();text(ctx,title,clamp(hx,w*.25,w*.75),Math.max(.07*h,hy-(head?.height||s*.28)*.77),s*.105,accent,'center',w*.49);break;
    case 'scene':
      full();ctx.translate(w*.12,h*.37);ctx.transform(1,-.23,0,1,0,0);
      text(ctx,title,0,0,s*.14,'#fff','left',w*.76);break;
    case 'clone':
      full();
      if(subject){
        for(const sign of [-1,1]){
          ctx.save();ctx.globalAlpha*=.86;ctx.drawImage(echoes?.[sign<0?0:1]||subject,sign*w*.28*enter,0,w,h);ctx.restore();
        }
        ctx.drawImage(subject,0,0);
      }break;
    case 'shatter': {
      const p=ease(a),cols=7,rows=Math.round(7*h/w),tw=w/cols,th=h/rows;
      ctx.fillStyle='#090910';ctx.fillRect(0,0,w,h);
      for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
        const x=(i+.5)*tw,y=(j+.5)*th,k=Math.sin(i*37+j*19),z=1+p*(.8+k*.3);
        ctx.save();ctx.translate(center+(x-center)*z,h/2+(y-h/2)*z);ctx.rotate(k*p*2);
        ctx.scale(z*Math.cos(p*k*2),z);ctx.beginPath();ctx.rect(-tw/2,-th/2,tw+.5,th+.5);ctx.clip();
        ctx.translate(-x,-y);full();ctx.restore();
      }
      if(subject)ctx.drawImage(subject,0,0);break;
    }

    case 'orbit': {
      full();
      const ring=Array.from({length:6},(_,i)=>elapsed*1.35+i*Math.PI/3).sort((a,b)=>Math.sin(a)-Math.sin(b));
      for(const [i,phase] of ring.entries()){
        if(i===3&&subject)ctx.drawImage(subject,0,0);
        const d=Math.sin(phase),scale=.8+.25*d;
        card(ctx,secondary||source,center+Math.cos(phase)*w*.34,h*.45+d*h*.17,w*.26*scale,h*.2*scale,Math.cos(phase)*.2,d>0,s);
      }
      text(ctx,title,center,h*.84,s*.08,accent,'center',w*.82);
      break;
    }
    case 'wall':
      wash(ctx,w,h,['#251d34','#0f1420']);
      for(let i=0;i<4;i++){
        const progress=ease((elapsed-i*.1)/.32);
        if(!progress)continue;
        const scale=progress+.15*Math.sin(progress*Math.PI);
        card(ctx,source,w*(.16+.68*(i%2)),h*(.25+.46*Math.floor(i/2)),w*.32*scale,h*.31*scale,(i%2?.13:-.13)*progress,false,s);
      }
      if(subject)ctx.drawImage(subject,0,0);else card(ctx,source,center,h*.51,w*.65,h*.57,-.03,true,s);
      text(ctx,title,center,h*.87,s*.068,'#fff','center',w*.9);
      break;
    case 'ui': {
      wash(ctx,w,h,['#171820','#303341']);
      shot(ctx,source,0,h*.45,w,h*.55);
      const fade=ctx.createLinearGradient(0,h*.45,0,h*.52);
      fade.addColorStop(0,'#222430');fade.addColorStop(1,'#22243000');
      ctx.fillStyle=fade;ctx.fillRect(0,h*.45,w,h*.07);
      box(ctx,w*.07,h*.085,w*.86,h*.29,s*.035,'#383945');
      for(let i=0;i<3;i++)shot(ctx,source,w*(.12+i*.19),h*(.11+.07*(1-ease((elapsed-i*.13)/.5))),w*.16,h*.1,1+i*.26,s*.012);
      text(ctx,title.slice(0,Math.floor(elapsed*13)),w*.12,h*.29,s*.046,'#fff','left',w*.59);
      text(ctx,'↑',w*.84,h*.29,s*(elapsed>title.length/13?.072:.055),accent);
      break;
    }
    case 'break': {
      wash(ctx,w,h,['#302538','#10141c']);
      const y=h*(.29+.1*(1-enter));
      box(ctx,w*.1,y,w*.8,h*.6,s*.012,'#fff');
      shot(ctx,source,w*.115,y+s*.015,w*.77,h*.6-s*.03,1.25,0,.5,.68);
      if(subject){
        ctx.save();ctx.beginPath();ctx.rect(0,0,w,y+h*.16);ctx.clip();
        const scale=.77*1.25;
        ctx.drawImage(subject,w*(1-scale)/2,y+s*.015+(h*.6-s*.03-h*scale)*.68,w*scale,h*scale);ctx.restore();
      }
      break;
    }
    case 'zoom':
      full(1+.36*ease(elapsed/.25)+.12*a);
      break;
    case 'phone': {
      full();const y=h*(1-.82*enter);
      box(ctx,w*.5,y,w*.46,h*.55,s*.05,'#08080a','#ccc',s*.005);
      shot(ctx,secondary||source,w*.515,y+w*.015,w*.43,h*.55-w*.03,1,s*.04);
      box(ctx,w*.67,y+w*.026,w*.12,s*.023,s*.012,'#111');
      const tap=(elapsed-2)/.48;
      if(tap>=0&&tap<1){ctx.strokeStyle='#fff';ctx.lineWidth=s*.006;ctx.globalAlpha*=1-tap;ctx.beginPath();ctx.arc(w*.73,y+h*.35,s*(.02+tap*.09),0,7);ctx.stroke();}
      break;
    }
    case 'check': {
      full();ctx.fillStyle='#06071168';ctx.fillRect(0,0,w,h);
      const row=s*.112,gap=s*.018, panel=w*.77;
      lines.forEach((line,i)=>{
        const reveal=ease((elapsed-i*.22)/.35);
        if(!reveal)return;
        ctx.globalAlpha=reveal;
        const x=(w-panel)/2+(1-reveal)*s*.16,y=h*.23+i*(row+gap);
        box(ctx,x,y,panel,row,s*.025,'#151826ee','#ffffff50');
        text(ctx,'✓',x+row*.48,y+row*.5,row*.55,accent);
        text(ctx,line,x+row*.91,y+row*.5,row*.46,'#fff','left',panel-row*1.1);
      });
      break;
    }
    case 'headlines':
      full(1.08);ctx.fillStyle='#12122573';ctx.fillRect(0,0,w,h);
      lines.forEach((line,i)=>{
        const slide=ease((elapsed-i*.10)/.35);
        if(!slide)return;
        const y=h*(.16+i*.142), x=w*(.12+(i%2)*.08)+(1-slide)*w*(i%2?1:-1);
        ctx.save();ctx.translate(x,y);ctx.rotate(i%2?.06:-.04);
        const punch=1+.12*Math.sin(Math.PI*slide);
        ctx.scale(punch,punch);
        ctx.shadowColor=accent;ctx.shadowBlur=s*.05*(1-slide);
        box(ctx,0,0,w*.7,s*.105,s*.009,i%2?accent:'#faf4e5');
        text(ctx,line,w*.35,s*.054,s*.055,'#151320','center',w*.65);
        ctx.restore();
      });
      if(subject)ctx.drawImage(subject,0,0);
      break;
    case 'through': {
      const p=Math.max(outgoing?tail:0,incoming?1-ease(elapsed/.28):0);
      shot(ctx,source,0,0,w,h,1+2.6*p,0,hx/w,hy/h);
      if(nextFrame&&tail>0){
        ctx.beginPath();ctx.arc(center,h/2,Math.hypot(w,h)*.51*tail,0,Math.PI*2);ctx.clip();
        shot(ctx,nextFrame,0,0,w,h,3.6);
      }
      break;
    }
    case 'chart': {
      full();ctx.fillStyle='#080b21a8';ctx.fillRect(0,0,w,h);
      const values=lines.map(Number).filter(n=>Number.isFinite(n)&&n>=0).slice(0,5);
      const bars=values.length?values:[24,62,90];
      const max=Math.max(1,...bars);
      const width=w*.76/bars.length;
      bars.forEach((value,i)=>{
        const ht=h*.49*value/max*ease((elapsed-i*.12)/.88);
        const x=w*.12+width*(i+.22);
        if(ht>1) box(ctx,x,h*.76-ht,width*.55,ht,s*.018,i%2?'#a9a0ff':accent);
        if(ht>8) text(ctx,String(value),x+width*.275,h*.76-ht-s*.055,s*.043);
      });
      box(ctx,w*.11,h*.76,w*.78,s*.004,s*.005,'#ffffff8a');
      break;
    }
    case 'reveal': {
      wash(ctx,w,h,['#080912','#3b3d60']);
      for(let i=0;i<3;i++)for(let j=0;j<5;j++)box(ctx,w*(.05+j*.18),h*(.8+i*.05),w*.17,h*.038,3,['#4976b8','#8d65c0','#318877'][i]);
      const x=w*.25*enter,y=h*.25*enter;
      box(ctx,x-3,y-3,w-2*x+6,h-2*y+6,s*.026,'#eee8ff');
      shot(ctx,source,x,y,w-2*x,h-2*y,1.75-.75*enter,s*.025);
      break;
    }
    case 'green':
      if(subject){if(secondary)shot(ctx,secondary,0,0,w,h);else wash(ctx,w,h,['#28244b','#f1b783']);ctx.drawImage(subject,0,0);break;}

    case 'paper':
      if(subject){
        if(secondary)shot(ctx,secondary,0,0,w,h);else wash(ctx,w,h,['#d8b787','#99754c']);
        // Stable kraft fibres so static shots do not flicker.
        for(let i=0;i<900;i++){
          ctx.fillStyle=i%2?'#fff4d52a':'#452f171a';
          ctx.fillRect((i*.618034%1)*w,(i*i*.034157%1)*h,s*.009,s*.002);
        }
        ctx.shadowColor='#372311';ctx.shadowOffsetX=s*.024;ctx.shadowOffsetY=s*.024;
        ctx.filter='contrast(1.6) saturate(.65)';ctx.drawImage(subject,0,0);break;
      }
       {
      const layer=keyed(source,w,h);
      wash(ctx,w,h,id==='green'?['#2c1657','#27886c']:['#f7d8ab','#d6c6fc']);
      if (secondary) shot(ctx,secondary,0,0,w,h);
      if(id==='green'){
        ctx.drawImage(layer.canvas,0,0,w,h);
      }else{
        const dw=w*.82,dh=h*.78,x=(w-dw)/2,y=(h-dh)/2;
        ctx.translate(center,h/2);ctx.rotate(-.05+(1-enter)*.16);ctx.translate(-center,-h/2);
        if(layer.hasKey){
          ctx.shadowColor='#39204d9c';ctx.shadowBlur=s*.035;ctx.shadowOffsetY=s*.02;
          ctx.drawImage(layer.canvas,x,y,dw,dh);
        }else{
          box(ctx,x-s*.017,y-s*.017,dw+s*.034,dh+s*.034,s*.028,'#fff7e2');
          shot(ctx,source,x,y,dw,dh,1,s*.019);
        }
      }
      break;
    }
    case 'doodle': {
      full();
      const frame=Math.floor(elapsed*8);
      for(let pass=0;pass<2;pass++){
        ctx.beginPath();
        for(let i=0;i<=36;i++){
          const theta=i*Math.PI*2/36;
          const jitter=1+Math.sin(i*7.7+frame*11.3+pass)*.043;
          const x=center+Math.cos(theta)*w*.319*jitter;
          const y=h*.52+Math.sin(theta)*h*.335*jitter;
          if(i) ctx.lineTo(x,y); else ctx.moveTo(x,y);
        }
        ctx.closePath();
        ctx.strokeStyle=pass?accent:'#f7f5ff';
        ctx.lineWidth=s*(pass?.004:.006);ctx.lineJoin='round';
        ctx.stroke();
      }
      for(let i=0;i<3;i++){
        const x=w*(.69+.065*i), y=h*(.27-.022*i)+Math.sin(i+frame)*s*.012;
        ctx.beginPath();ctx.moveTo(x-s*.02,y);ctx.lineTo(x+s*.025,y-s*.055);ctx.stroke();
      }
      text(ctx,title,center,h*.89,s*.066,accent,'center',w*.82);
      break;
    }
    case 'vertigo': {
      full(1+.48*ease(a));if(subject)ctx.drawImage(subject,0,0);
      break;
    }
    case 'cover':
      wash(ctx,w,h,['#faead4','#f8c393']);
      shot(ctx,source,w*.09,h*.19,w*.82,h*.68,1.10-.1*enter,s*.006);
      text(ctx,title,center,h*.128,s*.11,'#211926','center',w*.9);
      text(ctx,'MOTION • IMAGE • SOUND',center,h*.914,s*.035,'#241925','center',w*.9);
      break;
    case 'glass': {
      full(1.04);
      textCanvas=surface(textCanvas,w,h);
      const t=textCanvas.getContext('2d');
      t.clearRect(0,0,w,h);
      text(t,title,center,h*.49,s*.225,'#fff','center',w*.86);
      t.globalCompositeOperation='source-in';t.filter='blur(3px) brightness(1.85) saturate(.72)';
      shot(t,source,0,0,w,h,1.15+enter*.09);
      t.filter='none';t.globalCompositeOperation='source-over';
      ctx.fillStyle='#14162758';ctx.fillRect(0,0,w,h);
      ctx.drawImage(textCanvas,0,0);
      fitTextFont(ctx,title,s*.225,w*.86);ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.strokeStyle='#ffffffa9';ctx.lineWidth=s*.003;
      ctx.strokeText(title,center,h*.49);
      break;
    }
    case 'zine': {
      full(1.05);ctx.fillStyle='#21152242';ctx.fillRect(0,0,w,h);
      ctx.save();ctx.translate(center,h*.50);ctx.rotate(-.035);
      box(ctx,-w*.43,-h*.35,w*.86,h*.70,s*.012,'#f1dfbe','#f2cf61',s*.007);
      ctx.restore();
      ctx.save();ctx.translate(w*.5,h*.47);ctx.rotate(-.035);
      text(ctx,lines[0]||title,w*.02,0,s*.115,'#fff4de','center',w*.8);
      ctx.strokeStyle='#1b1721';ctx.lineWidth=s*.012;ctx.strokeText(lines[0]||title,w*.02,0);
      ctx.restore();
      ctx.save();ctx.translate(w*.25,h*.79);ctx.rotate(-.08);ctx.fillStyle='#deff61';ctx.fillRect(-w*.13,-s*.028,w*.26,s*.056);ctx.restore();
      break;
    }
    case 'split': {
      ctx.fillStyle='#10131b';ctx.fillRect(0,0,w,h);
      const y=h*.08,height=h*.84,pane=w*.435,gap=w*.02,x=w*.055;
      shot(ctx,source,x,y,pane,height,1.34,s*.025);
      shot(ctx,secondary||source,x+pane+gap,y,pane,height,1,s*.025);
      ctx.fillStyle=accent;ctx.fillRect(w*.495,y,w*.01,height);
      text(ctx,lines[0]||'DETAIL',x+pane/2,y+height+s*.06,s*.034,'#fff');
      text(ctx,lines[1]||'WIDE',x+pane+gap+pane/2,y+height+s*.06,s*.034,'#fff');
      break;
    }
    case 'fire': {
      full(1.08);
      const rise=ease(elapsed/.55);
      const grad=ctx.createLinearGradient(0,h,0,h*(1-rise*1.05));
      grad.addColorStop(0,'#ff6a00');grad.addColorStop(.5,'#ff2d1f80');grad.addColorStop(1,'#ff2d1f00');
      ctx.fillStyle=grad;ctx.fillRect(0,h*(1-rise),w,h*rise);
      for(let i=0;i<7;i++){
        const x=w*(.08+i*.13)+Math.sin(elapsed*6+i)*w*.02;
        const flameH=h*(.12+.06*Math.sin(elapsed*9+i*1.7))*rise;
        ctx.fillStyle='#ffb347cc';
        ctx.beginPath();ctx.moveTo(x,h);ctx.lineTo(x-w*.03,h-flameH*.5);ctx.lineTo(x,h-flameH);ctx.lineTo(x+w*.03,h-flameH*.5);ctx.closePath();ctx.fill();
      }
      text(ctx,title,center,h*.14,s*.07,'#fff','center',w*.82);
      break;
    }
    case 'lightning': {
      full(1.05);
      if(elapsed%.8<.07){
        ctx.fillStyle='rgba(255,255,255,.55)';ctx.fillRect(0,0,w,h);
        ctx.strokeStyle='#eaffff';ctx.lineWidth=s*.006;
        ctx.beginPath();
        let x=w*(.3+.4*((elapsed*53)%1)),y=0;
        ctx.moveTo(x,y);
        for(let i=0;i<6;i++){y+=h/6;x+=(Math.sin(i*7.3+elapsed*20)-.5)*w*.08;ctx.lineTo(x,y);}
        ctx.stroke();
      }
      text(ctx,title,center,h*.88,s*.065,'#eaffff','center',w*.82);
      break;
    }
    case 'frost': {
      full();
      const grow=ease(elapsed/.6);
      ctx.save();ctx.globalCompositeOperation='screen';
      for(let i=0;i<10;i++){
        const angle=i*Math.PI*2/10, len=s*.5*grow;
        ctx.strokeStyle='#bdeaffb0';ctx.lineWidth=s*.004;
        ctx.beginPath();ctx.moveTo(center,h/2);ctx.lineTo(center+Math.cos(angle)*len,h/2+Math.sin(angle)*len);ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle='rgba(180,230,255,'+.22*grow+')';ctx.fillRect(0,0,w,h);
      text(ctx,title,center,h*.9,s*.06,'#eaffff','center',w*.82);
      break;
    }
    case 'pixel-shatter': {
      ctx.fillStyle='#090910';ctx.fillRect(0,0,w,h);
      shatterCanvas=surface(shatterCanvas,w,h);
      const sc=shatterCanvas.getContext('2d');
      sc.clearRect(0,0,w,h);
      shot(sc,source,0,0,w,h);
      const cols=8,rows=5,cw=w/cols,ch=h/rows,burst=ease(elapsed/.6);
      for(let cx=0;cx<cols;cx++) for(let cy=0;cy<rows;cy++){
        const seed=Math.sin(cx*12.9898+cy*78.233)*43758.5453, frac=seed-Math.floor(seed);
        const angle=frac*Math.PI*2, dist=s*.5*burst*(.3+frac);
        ctx.save();ctx.globalAlpha=1-burst*.9;
        ctx.drawImage(shatterCanvas,cx*cw,cy*ch,cw,ch,cx*cw+Math.cos(angle)*dist,cy*ch+Math.sin(angle)*dist,cw,ch);
        ctx.restore();
      }
      text(ctx,title,center,h*.9,s*.06,accent,'center',w*.82);
      break;
    }
    case 'plasma': {
      wash(ctx,w,h,['#05030d','#0b0620']);
      ctx.save();
      ctx.globalCompositeOperation='lighter';
      const hues=[300,190,55];
      hues.forEach((hue,i)=>{
        const t=elapsed*(.5+i*.18)+i*2.1;
        const px=center+Math.sin(t*1.3+i)*w*.28, py=h*.5+Math.cos(t*1.7+i*1.4)*h*.24;
        const r=s*(.38+.08*Math.sin(t*2));
        const glow=ctx.createRadialGradient(px,py,0,px,py,r);
        glow.addColorStop(0,`hsla(${hue},95%,62%,.55)`);
        glow.addColorStop(1,'hsla(0,0%,0%,0)');
        ctx.fillStyle=glow;
        ctx.beginPath();ctx.arc(px,py,r,0,Math.PI*2);ctx.fill();
      });
      ctx.restore();
      shot(ctx,source,w*.22,h*.22,w*.56,h*.56,1,s*.03);
      text(ctx,title,center,h*.88,s*.065,'#fff','center',w*.85);
      break;
    }
    case 'parallax': {
      wash(ctx,w,h,['#111018','#1c1a2b']);
      [.55,.85,1.15].forEach((depth,i)=>{
        const drift=(elapsed-length/2)*w*.09*depth*(i%2?1:-1);
        const scale=.62+depth*.3;
        ctx.save();
        ctx.globalAlpha=i===1?1:.72;
        if(i!==1) ctx.filter=`blur(${(s*.006*(1.2-depth)).toFixed(2)}px) brightness(${(.55+depth*.3).toFixed(2)})`;
        card(ctx,source,center+drift,h*.5,w*scale,h*scale*.82,0,i===1,s);
        ctx.restore();
      });
      text(ctx,title,center,h*.9,s*.07,accent,'center',w*.85);
      break;
    }
    case 'stack': {
      wash(ctx,w,h,['#0d0e16','#1d1730']);
      const cards=Math.max(3,lines.length);
      for(let i=cards-1;i>=0;i--){
        const land=ease((elapsed-i*.14)/.45);
        if(!land)continue;
        ctx.save();ctx.globalAlpha=land;
        ctx.translate(center+(i-(cards-1)/2)*w*.05,h*.48+i*h*.035-(1-land)*h*.35);
        ctx.transform(1,0,-.18+i*.05,1,0,0);ctx.rotate((i-(cards-1)/2)*.05);
        const cw=w*.7,ch=h*.5;
        ctx.shadowColor='#0009';ctx.shadowBlur=s*.04;
        box(ctx,-cw/2,-ch/2,cw,ch,s*.03,'#e9eaf0');ctx.shadowBlur=0;
        shot(ctx,source,-cw/2+s*.012,-ch/2+s*.012,cw-s*.024,ch*.82,1+i*.08,s*.024);
        if(lines[i])text(ctx,lines[i],0,ch*.41,s*.045,'#17151f','center',cw*.9);
        ctx.restore();
      }
      break;
    }
    case 'serif': {
      full(1.03);
      const veil=ctx.createLinearGradient(0,h*.45,0,h);veil.addColorStop(0,'#0000');veil.addColorStop(1,'#000c');ctx.fillStyle=veil;ctx.fillRect(0,0,w,h);
      lines.forEach((line,i)=>{
        const p=ease((elapsed-.15-i*.32)/.7);
        if(!p)return;
        ctx.save();ctx.globalAlpha=p;ctx.filter='blur('+(s*.012*(1-p)).toFixed(2)+'px)';
        ctx.font='italic 400 '+Math.round(s*.085)+'px "Instrument Serif", "Playfair Display", Georgia, serif';
        ctx.textAlign=i%2?'right':'left';ctx.textBaseline='middle';ctx.fillStyle=i===1?accent:'#fff7ea';
        ctx.fillText(line,i%2?w*.9-(1-p)*s*.06:w*.1+(1-p)*s*.06,h*(.62+i*.095)+(1-p)*s*.03);
        ctx.restore();
      });
      break;
    }
    case 'comments': {
      full();
      lines.forEach((line,i)=>{
        const pop=clamp((elapsed-.2-i*.55)/.22);
        if(!pop)return;
        const scale=pop<1?.6+.5*Math.sin(pop*Math.PI*.75):1;
        const bw=Math.min(w*.8,s*.08+line.length*s*.026),bh=s*.1,x=i%2?w*.92-bw:w*.08,y=h*(.52+i*.13);
        ctx.save();ctx.translate(x+bw/2,y+bh/2);ctx.scale(scale,scale);ctx.translate(-bw/2,-bh/2);
        ctx.shadowColor='#0008';ctx.shadowBlur=s*.025;box(ctx,0,0,bw,bh,s*.05,'#ffffff');ctx.shadowBlur=0;
        ctx.fillStyle=['#ff5c8a','#5cc8ff','#ffc94d'][i%3];ctx.beginPath();ctx.arc(bh*.5,bh*.5,bh*.3,0,7);ctx.fill();
        text(ctx,line,bh*.95,bh*.5,s*.036,'#111','left',bw-bh*1.1);
        ctx.restore();
      });
      break;
    }
    case 'chips': {
      full();
      const gap=s*.02,sizes=lines.map(line=>s*.07+line.length*s*.028),total=sizes.reduce((a,b)=>a+b,0)+gap*(lines.length-1);
      let x=(w-Math.min(total,w*.94))/2;
      lines.forEach((line,i)=>{
        const pop=clamp((elapsed-.15-i*.16)/.2),cw=sizes[i]*Math.min(1,w*.94/total);
        if(pop){
          const k=pop<1?.5+.6*Math.sin(pop*Math.PI*.8):1;
          ctx.save();ctx.translate(x+cw/2,h*.74);ctx.scale(k,k);
          box(ctx,-cw/2,-s*.035,cw,s*.07,s*.035,i===0?accent:'#ffffffe6');
          text(ctx,line,0,0,s*.034,'#111','center',cw*.86);ctx.restore();
        }
        x+=cw+gap;
      });
      break;
    }
    case 'prompt': {
      full();ctx.fillStyle='#0006';ctx.fillRect(0,0,w,h);
      const bw=w*.84,bh=s*.16,x=(w-bw)/2,y=h*.62,sent=clamp((elapsed-(.4+title.length*.045))/.3);
      ctx.globalAlpha=1-sent*.85;
      ctx.shadowColor='#000a';ctx.shadowBlur=s*.04;box(ctx,x,y-sent*h*.08,bw,bh,s*.035,'#1b1c24f2','#ffffff30',s*.003);ctx.shadowBlur=0;
      const typed=title.slice(0,Math.max(0,Math.floor((elapsed-.3)/.045)));
      text(ctx,typed+(Math.floor(elapsed*2)%2&&!sent?'▍':''),x+s*.04,y-sent*h*.08+bh*.42,s*.04,'#f2f2f5','left',bw-s*.2);
      ctx.fillStyle=typed.length>=title.length?accent:'#555';ctx.beginPath();ctx.arc(x+bw-s*.06,y-sent*h*.08+bh*.5,s*.032,0,7);ctx.fill();
      text(ctx,'↑',x+bw-s*.06,y-sent*h*.08+bh*.5,s*.035,'#111');
      break;
    }
    case 'before-after': {
      const edge=w*(.12+.76*(.5+.5*Math.sin(Math.min(1,elapsed/Math.max(.8,length))*Math.PI*2-Math.PI/2)));
      ctx.filter='saturate(.25) contrast(.82) brightness(1.06)';full();ctx.filter='none';
      ctx.save();ctx.beginPath();ctx.rect(edge,0,w-edge,h);ctx.clip();full();ctx.restore();
      ctx.fillStyle='#fff';ctx.fillRect(edge-s*.003,0,s*.006,h);
      ctx.beginPath();ctx.arc(edge,h/2,s*.035,0,7);ctx.fill();text(ctx,'⇆',edge,h/2,s*.04,'#111');
      text(ctx,lines[0]||'BEFORE',w*.06,h*.08,s*.04,'#fff','left');text(ctx,lines[1]||'AFTER',w*.94,h*.08,s*.04,accent,'right');
      break;
    }
    case 'sticker': {
      const p=ease(elapsed/.35);
      ctx.filter='blur('+(s*.012*p).toFixed(2)+'px) brightness('+(1-.35*p).toFixed(2)+')';full(1.05);ctx.filter='none';
      const tilt=-.05*p,lift=1+.04*p;
      ctx.save();ctx.translate(center,h/2);ctx.rotate(tilt);ctx.scale(lift,lift);ctx.translate(-center,-h/2);
      if(subject){
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]]){ctx.save();ctx.filter='brightness(0) invert(1)';ctx.drawImage(subject,dx*s*.012,dy*s*.012);ctx.restore();}
        ctx.shadowColor='#0009';ctx.shadowBlur=s*.03;ctx.drawImage(subject,0,0);ctx.shadowBlur=0;
      }else{
        box(ctx,w*.14,h*.18,w*.72,h*.56,s*.01,'#fff');shot(ctx,source,w*.16,h*.195,w*.68,h*.46);
      }
      ctx.restore();
      const label=clamp((elapsed-.35)/.25);
      if(label){
        ctx.globalAlpha=label;
        const lx=Math.min(w*.62,hx+s*.18),ly=Math.max(h*.1,hy-s*.22);
        ctx.strokeStyle=accent;ctx.lineWidth=s*.008;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(lx,ly+s*.05);ctx.quadraticCurveTo(lx-s*.04,hy-s*.06,hx+s*.06,hy-s*.03);ctx.stroke();
        box(ctx,lx-s*.02,ly-s*.035,Math.min(w*.4,s*.06+title.length*s*.028),s*.075,s*.02,accent);
        text(ctx,title,lx+s*.02,ly+s*.003,s*.036,'#111','left',w*.36);
      }
      break;
    }
    default:
      full(incoming ? baseZoom+(3.6-baseZoom)*(1-ease(elapsed/.28)) : baseZoom);
  }
  if(incoming && id!=='through' && elapsed<.28){
    ctx.fillStyle='rgba(230,235,255,'+.7*(1-ease(elapsed/.28))+')';
    ctx.fillRect(0,0,w,h);
  }
  ctx.restore();
  return true;
}

export function effectWindow(clip,position,titles=[]){
  let start=clip.effectStart||0;
  const word=clip.effectWord?.trim().toLowerCase();
  if(word&&clip.effect==='blackout'){
    const hits=titles.filter(t=>t.caption).flatMap(t=>(t.words||[]).filter(w=>w.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')===word).map(w=>t.start+w.start-clip.start));
    start=Math.min(...hits.filter(t=>t>=start&&t<clip.length));
    if(!Number.isFinite(start))return null;
  }
  const length=Math.min(clip.length-start,clip.effectDuration||(word && clip.effect==='blackout' ? .65 : clip.length));
  const elapsed=position-clip.start-start;
  return elapsed>=0&&elapsed<length?{elapsed,length}:null;
}

// Keep a bounded, reduced-resolution history for temporal effects. Reset on seeks.
export function frameHistory(create){
  let frames=[],key,last;
  return (source,id,time,delays)=>{
    if(id!==key||time<last||time-last>.25)frames=[];
    key=id;last=time;
    if(!frames.length||time-frames.at(-1).time>=.032){
      const scale=Math.min(1,480/Math.max(source.width,source.height));
      const frame=create(Math.max(1,Math.round(source.width*scale)),Math.max(1,Math.round(source.height*scale)));
      frame.getContext('2d').drawImage(source,0,0,frame.width,frame.height);
      frames.push({frame,time});
      while(frames.length>1&&frames[1].time<time-.85)frames.shift();
    }
    return delays.map(delay=>(frames.findLast(f=>f.time<=time-delay)||frames[0]).frame);
  };
}
