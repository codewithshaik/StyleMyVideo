import {hitCue} from './motion.js';

export const editLooks=[
  ['halo','Head Halo typography'],['kinetic','Head-lock kinetic'],['neon','Neon showcase'],['paper','Ivory portrait cards'],
  ['walk','Floating street captions'],['cinema','Cinematic interview'],['zine','Handmade zine collage'],
  ['documentary','Editorial documentary'],['product','Product proof split-screen'],
];
export const frameLooks=[
  ['full','Full frame'],['neon','Neon showcase'],['paper','Ivory portrait cards'],
  ['studio','Gradient frame'],['focus','Soft-focus frame'],['zine','Cut-and-paste zine'],
  ['poster','Magazine poster'],['split','Split-screen comparison'],
];
const recipes={
  halo:{frames:['full'],styles:['halo'],design:'creator',colors:['#80eeff','#d7fa77','#b8bdff'],head:'captions',mix:.10},
  kinetic:{frames:['full','full','focus','full'],styles:['pop','karaoke','float','slide'],design:'creator',colors:['#66e9ff','#ddff60','#ffffff'],head:'both',mix:.132},
  neon:{frames:['neon','neon','focus','neon'],styles:['scroll','pop','karaoke','float'],design:'neon',colors:['#8decff','#b3bcff','#ffffff'],head:'both',mix:.116},
  paper:{frames:['paper','studio','paper','paper'],styles:['fade','rise','static','slide'],design:'editorial',colors:['#ffffff','#fff0e2','#f9fe99'],head:'captions',mix:.12},
  walk:{frames:['full','full','focus','full'],styles:['float','pop','rise','bounce'],design:'creator',colors:['#81f1ff','#dbff56','#ffffff','#ff6574'],head:'captions',mix:.12},
  cinema:{frames:['full','studio','full','focus'],styles:['rise','fade','slide','karaoke'],design:'editorial',colors:['#fff4e8','#ff687a','#ffffff'],head:'both',mix:.15},
  zine:{frames:['zine','poster','zine','full'],styles:['drift','stomp','type','slide'],design:'zine',colors:['#ffcf62','#ff684e','#fff3df'],head:'captions',mix:.13},
  documentary:{frames:['poster','focus','full','poster'],styles:['fade','rise','karaoke','drift'],design:'editorial',colors:['#f3e8d5','#e0b077','#ffffff'],head:'both',mix:.12},
  product:{frames:['split','full','split','focus'],styles:['pop','stomp','karaoke','slide'],design:'box',colors:['#d9ff62','#ffffff','#79e6ff'],head:'both',mix:.12},
};
export const frameTransitions=[['cut','Cut'],['flash','Flash'],['push','Vertical reveal'],['wipe','Color wipe'],['whip','Whip streak'],['match','Motion-match slash · manual'],['stomp','Impact ring']];
const meaningful=/\b(?:\d+|never|always|today|first|only|one|three|best|how|why|stop|start|now)\b/i;

export function planAutoCut(project,look,options={}){
  const recipe=recipes[look] || recipes.kinetic;
  const end=Math.max(0,...project.clips.map(clip=>clip.start+clip.length));
  const captions=project.titles.filter(cue=>cue.caption).sort((a,b)=>a.start-b.start);
  const boundaries=[0];
  const minimum=options.variation ? 2 : 3.4;
  for(const cue of captions){
    if(cue.start-boundaries.at(-1)>=minimum && end-cue.start>.65)boundaries.push(cue.start);
  }
  if(boundaries.length===1 && end>3.9){
    for(let time=minimum;time<end-.65;time+=minimum)boundaries.push(time);
  }
  const styles=boundaries.map((start,index)=>({
    id:crypto.randomUUID(),start,length:(boundaries[index+1]??end)-start,
    frame:recipe.frames[index%recipe.frames.length],text:frameLooks.find(([id])=>id===recipe.frames[index%recipe.frames.length])[1],
    color:'#fff',autoFrame:true,transition:index===0?'cut':look==='cinema'?'flash':index%3===0?'flash':'push',
  })).filter(cue=>cue.length>.01).filter(()=>look!=='halo');
  const styled=captions.map((cue,index)=>({
    ...cue,captionStyle:recipe.styles[(meaningful.test(cue.text)?1:index)%recipe.styles.length],
    captionDesign:recipe.design,accent:recipe.colors[index%recipe.colors.length],captionLook:look,
  }));
  const sounds=[];
  if(options.sounds!==false){
    // Every accent is placed by when it is HEARD: a whoosh peaks on the cut, a tick's attack on its word.
    const accents=[{time:0,kind:'boom'}];
    for(const cue of styles.slice(1)){
      accents.push({time:cue.start,kind:'whoosh',anchor:{id:cue.id}});
    }
    let previous=.35;
    for(const cue of styled){
      if(cue.start-previous<1.6 || !meaningful.test(cue.text)) continue;
      const word=cue.words?.find(word=>meaningful.test(word.text));
      const time=cue.start+(word?.start||0);
      if(accents.some(accent=>Math.abs(accent.time-time)<.22))continue;
      accents.push({time,kind:'tick',anchor:{id:cue.id,word:cue.words?.indexOf(word)??-1}});
      previous=time;
    }
    sounds.push(...accents.filter(accent=>end-accent.time>.1).map(({time,kind,anchor})=>({
      ...hitCue(kind,time,anchor?{anchor}:{}),gain:recipe.mix*(kind==='tick'?.72:1),autoSound:true,
    })));
  }
  return {
    titles:project.titles.filter(cue=>!cue.caption && !cue.autoFrame).concat(styled,styles),
    sounds:(project.sounds||[]).filter(cue=>!cue.autoSound).concat(sounds),
    clips:project.clips.map(clip=>({...clip,headMode:options.tracking===false?clip.headMode:recipe.head,
      captionStyle:recipe.styles[0],captionDesign:recipe.design,captionSide:look==='paper'?'above':'below'})),
  };
}

let copy;
const round=(ctx,x,y,w,h,r)=>{
  ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(w,h,r));
};
function label(ctx,text,x,y,size,color,align='left'){
  ctx.fillStyle=color;ctx.font='750 '+Math.round(size)+'px system-ui';ctx.textAlign=align;
  ctx.textBaseline='middle';ctx.fillText(text,x,y);
}
function inset(ctx,frame,rotation=0){
  const {x,y,w,h}=frame;
  ctx.save();
  ctx.translate(x+w/2,y+h/2);ctx.rotate(rotation);
  round(ctx,-w/2,-h/2,w,h,w*.048);
  ctx.shadowColor='#080a1975';ctx.shadowBlur=w*.095;ctx.shadowOffsetY=w*.036;
  ctx.fillStyle='#141520';ctx.fill();
  ctx.shadowColor='transparent';
  ctx.clip();
  ctx.drawImage(copy,-w/2,-h/2,w,h);
  ctx.restore();
}

export function paintFrame(ctx,style,time,cueStart,background){
  if (!style || style==='full') return null;
  const {width:w,height:h}=ctx.canvas;
  const s=Math.min(w,h);
  copy ||= document.createElement('canvas');
  if(copy.width!==w||copy.height!==h){copy.width=w;copy.height=h;}
  copy.getContext('2d').drawImage(ctx.canvas,0,0);
  ctx.save();
  let rect;
  const custom=()=>{
    if(!background?.naturalWidth)return;
    const scale=Math.max(w/background.naturalWidth,h/background.naturalHeight);
    ctx.save();ctx.globalAlpha=.78;ctx.drawImage(background,(w-background.naturalWidth*scale)/2,(h-background.naturalHeight*scale)/2,background.naturalWidth*scale,background.naturalHeight*scale);ctx.restore();
  };
  if(style==='paper'){
    const grad=ctx.createLinearGradient(0,0,w,h);
    grad.addColorStop(0,'#fffdf7');grad.addColorStop(1,'#c7c4c0');
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);custom();
    const cardH=h*.68,cardW=Math.min(w*.62,cardH*w/h);
    inset(ctx,{x:w*.09,y:h*.17,w:cardW*.7,h:cardH*.7},-.13);
    rect={x:w*.23,y:h*.095,w:cardW,h:cardH};
    inset(ctx,rect);
    label(ctx,'PORTRAIT STUDY',w*.50,h*.845,s*.057,'#1d2027','center');
    label(ctx,'STYLE MY VIDEO',w*.50,h*.90,s*.024,'#545660','center');
  }else if(style==='zine'){
    ctx.fillStyle='#efdfbf';ctx.fillRect(0,0,w,h);custom();
    ctx.save();ctx.translate(w*.50,h*.50);ctx.rotate(-.045);ctx.fillStyle='#d95c43';ctx.fillRect(-w*.43,-h*.39,w*.86,h*.78);ctx.restore();
    inset(ctx,{x:w*.13,y:h*.12,w:w*.73,h:h*.70},.025*Math.sin(time*1.7));
    ctx.save();ctx.translate(w*.29,h*.87);ctx.rotate(-.09);ctx.fillStyle='#f6c94b';ctx.fillRect(-w*.19,-s*.035,w*.38,s*.07);ctx.restore();
    label(ctx,'CUT / PASTE / MOVE',w*.50,h*.925,s*.035,'#211b22','center');
  }else if(style==='poster'){
    ctx.fillStyle='#f2eee7';ctx.fillRect(0,0,w,h);custom();
    const x=w*.085,y=h*.12,pw=w*.83,ph=h*.70;
    ctx.fillStyle='#161821';ctx.fillRect(x,y,pw,ph);
    ctx.save();round(ctx,x+s*.018,y+s*.018,pw-s*.036,ph-s*.036,s*.006);ctx.clip();ctx.drawImage(copy,x+s*.018,y+s*.018,pw-s*.036,ph-s*.036);ctx.restore();
    label(ctx,'FRAME / STORY',w*.50,h*.075,s*.036,'#22232a','center');
    label(ctx,'A MOMENT, REFRAMED',w*.50,h*.865,s*.045,'#25232a','center');
    label(ctx,'STYLE MY VIDEO  ·  EDITORIAL SERIES',w*.50,h*.925,s*.022,'#5a5860','center');
  }else if(style==='split'){
    ctx.fillStyle='#0d1118';ctx.fillRect(0,0,w,h);custom();
    const x=w*.055,y=h*.12,pw=w*.435,ph=h*.72,gap=w*.02;
    const panel=(px,zoom,titleText)=>{
      ctx.save();round(ctx,px,y,pw,ph,s*.025);ctx.clip();
      const scale=Math.max(pw/w,ph/h)*zoom,sw=w*scale,sh=h*scale;
      ctx.drawImage(copy,px+(pw-sw)*.5,y+(ph-sh)*.5,sw,sh);ctx.restore();
      ctx.strokeStyle='#ffffffaa';ctx.lineWidth=s*.004;round(ctx,px,y,pw,ph,s*.025);ctx.stroke();
      label(ctx,titleText,px+pw/2,y+ph+s*.06,s*.034,'#fff','center');
    };
    panel(x,1.35,'DETAIL');panel(x+pw+gap,1,'WIDE');
    ctx.fillStyle='#deff61';ctx.fillRect(w*.495,h*.12,w*.01,h*.72);
  }else{
    const grad=ctx.createRadialGradient(w*.5,h*.82,0,w*.5,h*.5,h*.8);
    grad.addColorStop(0,style==='neon'?'#392874':'#283a55');
    grad.addColorStop(1,'#0d101c');
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);custom();
    if(style==='focus'){
      ctx.save();ctx.globalAlpha=.54;ctx.filter='blur(18px) saturate(.72)';
      ctx.drawImage(copy,-w*.06,-h*.06,w*1.12,h*1.12);ctx.restore();
    }
    if(style==='neon'){
      ctx.fillStyle='#cae3ff24';
      for(let x=0;x<w;x+=s*.020)ctx.fillRect(x,0,s*.0017,h);
    }
    const cardH=h*.82,cardW=Math.min(w*.82,cardH*w/h);
    rect={x:(w-cardW)/2,y:(h-cardH)/2,w:cardW,h:cardH};
    inset(ctx,rect);
    label(ctx,style==='neon'?'STYLE MY VIDEO / SHOWCASE':'STYLE MY VIDEO / EDIT',rect.x,h*.055,s*.025,'#e1eaff');
    if(style==='neon'){
      ctx.fillStyle='#89dcff';
      ctx.fillRect(rect.x,h*.935,rect.w*Math.min(1,Math.max(0,(time-cueStart)/1.8)),s*.004);
    }
  }
  ctx.restore();
  return rect;
}

export function paintFrameTransition(ctx,cue,time){
  if(!cue || cue.transition==='cut')return;
  const phase=(time-cue.start)/(cue.transition==='flash'?.12:.23);
  if(phase<0 || phase>=1)return;
  const {width:w,height:h}=ctx.canvas;
  const falloff=(1-phase)**3;
  ctx.save();
  if(cue.transition==='flash'){
    ctx.fillStyle='rgba(236,245,255,'+.52*falloff+')';
    ctx.fillRect(0,0,w,h);
  }else if(cue.transition==='push'){
    const height=h*.16*falloff;
    const gradient=ctx.createLinearGradient(0,0,0,height);
    gradient.addColorStop(0,'rgba(28,24,52,'+.7*falloff+')');
    gradient.addColorStop(1,'#14122500');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,height);
  }else if(cue.transition==='wipe'){
    const height=h*(1-phase)*.74;
    const gradient=ctx.createLinearGradient(0,0,0,Math.max(1,height));
    gradient.addColorStop(0,'rgba(222,55,79,'+.62*falloff+')');gradient.addColorStop(1,'rgba(20,15,25,0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,height);
  }else if(cue.transition==='whip'){
    const x=w*((1-phase)*1.35-.2);
    const gradient=ctx.createLinearGradient(x-w*.22,0,x+w*.22,0);
    gradient.addColorStop(0,'rgba(255,255,255,0)');gradient.addColorStop(.5,'rgba(220,240,255,'+.66*falloff+')');gradient.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=gradient;ctx.fillRect(x-w*.22,0,w*.44,h);
  }else if(cue.transition==='stomp'){
    ctx.strokeStyle='rgba(222,255,97,'+.62*falloff+')';ctx.lineWidth=Math.max(1,Math.min(w,h)*.012*falloff);
    ctx.beginPath();ctx.arc(w*.5,h*.43,Math.min(w,h)*(.14+phase*.9),0,Math.PI*2);ctx.stroke();
  }else if(cue.transition==='match'){
    const x=w*(phase*1.5-.25),band=Math.min(w,h)*.12;
    ctx.fillStyle='rgba(233,241,255,'+.42*falloff+')';
    ctx.beginPath();ctx.moveTo(x-band,0);ctx.lineTo(x+band,0);ctx.lineTo(x+band+h,h);ctx.lineTo(x-band+h,h);ctx.closePath();ctx.fill();
  }
  ctx.restore();
}
