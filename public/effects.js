export const effects = [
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
  ['shatter','Pixel Shatter','The shot breaks into tiles that fly outward.',''],
  // Two more full-resolution canvas looks, in the two techniques real viral Claude-made motion graphics
  // lean on most after plain canvas work (shader-style glow fields, and the depth-parallax look usually
  // built with Three.js) — reimplemented natively here with gradients and layered shots, no WebGL or a
  // 3D engine required.
  ['plasma','Plasma Glow','An animated glowing color field behind the shot, in the spirit of a shader look.',''],
  ['parallax','Parallax Drift','Layered depth copies of the shot drift past each other for a pseudo-3D dolly look.',''],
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
function text(ctx,value,x,y,size,color='#fff',align='center',max) {
  ctx.font = '850 ' + Math.round(size) + 'px system-ui';
  ctx.textAlign=align;
  ctx.textBaseline='middle';
  ctx.fillStyle=color;
  if (max) ctx.fillText(value,x,y,max);
  else ctx.fillText(value,x,y);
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

export function paintEffect(ctx,source,{id,copy,secondary,elapsed,length,incoming,outgoing,baseZoom}) {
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
  switch(id) {
    case 'orbit': {
      full(1.09);
      ctx.fillStyle='#07071564';ctx.fillRect(0,0,w,h);
      const angle=elapsed*1.35;
      for(let i=0;i<5;i++){
        const phase=angle+i*Math.PI*2/5;
        const depth=Math.sin(phase);
        const scale=.8+.23*depth;
        card(ctx,source,center+Math.cos(phase)*w*.32,h*.48+depth*h*.19,w*.26*scale,h*.22*scale,Math.cos(phase)*.2,depth>0,s);
      }
      text(ctx,title,center,h*.84,s*.08,accent,'center',w*.82);
      break;
    }
    case 'wall':
      wash(ctx,w,h,['#251d34','#0f1420']);
      for(let i=0;i<4;i++) card(ctx,source,w*(.16+.68*(i%2)),h*(.25+.46*Math.floor(i/2)),w*.32,h*.31,(i%2?.13:-.13)*enter,false,s);
      card(ctx,source,center,h*.51,w*.65,h*.57,-.03,true,s);
      text(ctx,title,center,h*.87,s*.068,'#fff','center',w*.9);
      break;
    case 'ui':
      wash(ctx,w,h,['#b8b9ff','#eeebff']);
      box(ctx,w*.09,h*.12,w*.82,h*.77,s*.04,'#f8f6ff');
      box(ctx,w*.09,h*.12,w*.82,h*.12,s*.04,'#28224e');
      text(ctx,title,w*.16,h*.18,s*.046,'#fff','left',w*.69);
      shot(ctx,source,w*.15,h*.29,w*.7,h*.46,1,s*.016);
      box(ctx,w*.15,h*.79,w*.7*enter,s*.017,s*.014,'#785efb');
      break;
    case 'break':
      full(1.16);
      ctx.fillStyle='#09091bab';ctx.fillRect(0,0,w,h);
      box(ctx,w*.13,h*.18,w*.74,h*.64,s*.025,'#131522','#deff61',s*.009);
      shot(ctx,source,w*.16,h*.21,w*.68,h*.58,1,s*.018);
      ctx.save();
      ctx.translate(w*.08*enter,-h*.11*enter);
      ctx.rotate(.045*enter);
      shot(ctx,source,w*.37,h*.18,w*.43,h*.64,1.3,s*.032);
      ctx.restore();
      break;
    case 'zoom':
      full(1+.36*ease(elapsed/.25)+.12*a);
      break;
    case 'phone': {
      full(1.12);ctx.fillStyle='#060711bb';ctx.fillRect(0,0,w,h);
      const bodyH=h*.86,bodyW=Math.min(w*.71,bodyH*.56), x=(w-bodyW)/2, y=h*.07+(1-enter)*h*.09;
      box(ctx,x,y,bodyW,bodyH,s*.057,'#101117','#d7daf1',s*.007);
      shot(ctx,source,x+s*.016,y+s*.016,bodyW-s*.032,bodyH-s*.032,1,s*.044);
      box(ctx,center-bodyW*.12,y+s*.025,bodyW*.24,s*.025,s*.018,'#06070a');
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
        const slide=ease((elapsed-i*.16)/.45);
        if(!slide)return;
        const y=h*(.16+i*.142), x=w*(.12+(i%2)*.08)+(1-slide)*w*(i%2?1:-1);
        ctx.save();ctx.translate(x,y);ctx.rotate(i%2?.06:-.04);
        box(ctx,0,0,w*.7,s*.105,s*.009,i%2?accent:'#faf4e5');
        text(ctx,line,w*.35,s*.054,s*.055,'#151320','center',w*.65);
        ctx.restore();
      });
      break;
    case 'through': {
      const punch=outgoing?tail:0, land=incoming?1-ease(elapsed/.28):0;
      full(1+2.6*Math.max(punch,land));
      ctx.fillStyle='rgba(225,233,255,'+.52*Math.max(punch,land)**5+')';
      ctx.fillRect(0,0,w,h);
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
      const x=w*.10*enter,y=h*.12*enter;
      box(ctx,x-3,y-3,w-2*x+6,h-2*y+6,s*.026,'#eee8ff');
      shot(ctx,source,x,y,w-2*x,h-2*y,1.75-.75*enter,s*.025);
      break;
    }
    case 'green':
    case 'paper': {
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
      full(1.05+a*.68);
      ctx.save();
      const ellipseX=w*.26*(1-.18*a),ellipseY=h*.36*(1-.18*a);
      ctx.beginPath();ctx.ellipse(center,h*.49,ellipseX,ellipseY,0,0,2*Math.PI);ctx.clip();
      full(1.30-a*.29);ctx.restore();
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
      ctx.font='850 '+Math.round(s*.225)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.strokeStyle='#ffffffa9';ctx.lineWidth=s*.003;
      ctx.strokeText(title,center,h*.49,w*.86);
      break;
    }
    case 'zine': {
      full(1.05);ctx.fillStyle='#21152242';ctx.fillRect(0,0,w,h);
      ctx.save();ctx.translate(center,h*.50);ctx.rotate(-.035);
      box(ctx,-w*.43,-h*.35,w*.86,h*.70,s*.012,'#f1dfbe','#f2cf61',s*.007);
      ctx.restore();
      ctx.save();ctx.translate(w*.5,h*.47);ctx.rotate(-.035);
      text(ctx,lines[0]||title,w*.02,0,s*.115,'#fff4de','center',w*.8);
      ctx.strokeStyle='#1b1721';ctx.lineWidth=s*.012;ctx.strokeText(lines[0]||title,w*.02,0,w*.8);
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
    case 'shatter': {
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
    default:
      full(baseZoom);
  }
  if(incoming && id!=='through' && elapsed<.28){
    ctx.fillStyle='rgba(230,235,255,'+.7*(1-ease(elapsed/.28))+')';
    ctx.fillRect(0,0,w,h);
  }
  ctx.restore();
  return true;
}
