const red='#ff314a', cream='#fff3e5', dim='#c9a9a9';
const beat = (start,end,motion,text,color=cream) => ({start,length:end-start,motion,text,color});
export const motionStyles = [
  ['tunnel','Type tunnel'],['whip','Whip flash'],['wipe','Type wipe'],
  ['stack','Arced type + card stack'],['slam','Word slam'],['insert','Insert + word hits'],
  ['desk','Desk + orbit'],['leak','Light leak + type'],['wall','Wall type'],
  ['mosaic','Mosaic reveal'],['match','Silhouette match'],['orbit','Front/back type ring'],
  ['poster','Perspective poster'],['deck','Card deck'],['copy','Orbit + wall type'],
  ['blocks','Sliding blocks'],['outro','Bokeh end card'],
];
export const soundStyles = [
  ['boom','Sub boom'],['hit','Imprint hit'],['whoosh','Rising whoosh'],['tick','Click'],
  ['pop','Pop'],['swoosh','Fast swoosh'],['type','Typewriter key'],['blip','UI blip'],['riser','Riser'],
  ['shutter','Camera shutter'],['sting','Outro sting'],['glitch','Glitch burst'],['bell','Soft bell'],
  ['coin','Bright pickup'],['laser','Laser zap'],['powerup','Power-up sweep'],['explosion','Big explosion'],
  ['notify','Notification chime'],['success','Success ding'],['error','Error buzz'],['toggle','Toggle click'],
  ['wind','Wind swell'],['rain','Rain texture'],['arcade','Arcade blip'],['chip','Chiptune arpeggio'],
];

// Grouped the way earshot (github.com/Leonxlnx/earshot) and similar procedural-SFX catalogs organize a
// sound bank: by the job the cue plays, not by how it's synthesized. Every id in soundStyles appears in
// exactly one group here (see tests/motion-sfx.test.mjs).
export const soundCategories = {
  ui:['tick','blip','type','notify','success','error','toggle'],
  impact:['boom','hit','whoosh','swoosh','pop','sting','explosion'],
  game:['coin','laser','powerup'],
  broadcast:['shutter','riser','glitch','bell'],
  nature:['wind','rain'],
  retro:['arcade','chip'],
};

const referenceCopy=[
  'STEAL','GO AHEAD','IT|WON’T|WORK','Half this app|copied our transitions','BUT',
  'HIT|THE|SAME','EDITING|isn’t the only reason','IT WENT VIRAL','THE FIRST SENTENCE',
  'EVERY HOOK','ONE THING','First it tells you what you believe','THEN IT TELLS YOU|WHY THAT’S',
  'WRITE 10|USE THE ONE','YOU CAN|COPY','YOU CAN’T|COPY THE PEOPLE|THAT DO IT',
];
// Word-wrap into this file's own '|' line-break convention (see referenceCopy above), capped at a
// few short lines so it reads as a kinetic-caption card rather than a paragraph.
function wrapBeatText(text, maxChars = 22, maxLines = 3) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = []; let line = '';
  for (const word of words) {
    if (line && (line + ' ' + word).trim().length > maxChars) { lines.push(line.trim()); line = word; }
    else line = (line ? line + ' ' : '') + word;
  }
  if (line) lines.push(line.trim());
  return lines.slice(0, maxLines).join('|') || text;
}
const splitIntoSentences = script => (script || '').replace(/\s+/g, ' ').trim()
  .split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
function chunkWords(words, size) {
  const out = []; for (let i = 0; i < words.length; i += size) out.push(words.slice(i, i + size).join(' '));
  return out;
}

// Turns narration text someone (or the calling agent) already wrote into a timed, styled motion-graphics
// plan using this file's own catalog — one beat per sentence/phrase, paced from its word count, cycling
// through motionStyles and closing on 'outro'. This is the general form of editorialSequence() above: it
// does no research, writing, text-to-speech or image generation — see build_reel_from_script in
// api/mcp.js for what it hands back to the caller for those steps.
export function planReel(script, options = {}) {
  const {platform = 'reels', wordsPerSecond = 2.5, addSoundCues = true, subtitleDesign = 'creator', subtitleAnimation = 'karaoke'} = options;
  const sentences = splitIntoSentences(script);
  const chunks = sentences.flatMap(sentence => {
    const words = sentence.split(/\s+/).filter(Boolean);
    return words.length > 10 ? chunkWords(words, 8) : [sentence];
  }).filter(Boolean);
  if (!chunks.length) chunks.push((script || '').trim() || 'Add a script to generate a reel.');
  const hitSounds = ['whoosh', 'hit', 'tick', 'boom', 'swoosh'];
  const cycleStyles = motionStyles.map(([id]) => id).filter(id => id !== 'outro');
  let cursor = 0;
  const titles = [], sounds = [];
  chunks.forEach((chunk, i) => {
    const words = chunk.split(/\s+/).filter(Boolean).length;
    const length = Math.min(6, Math.max(.9, words / wordsPerSecond));
    const motion = i === chunks.length - 1 ? 'outro' : cycleStyles[i % cycleStyles.length];
    const color = words <= 3 ? red : cream;
    titles.push({...beat(cursor, cursor + length, motion, wrapBeatText(chunk), color), id: crypto.randomUUID()});
    if (addSoundCues) sounds.push(hitCue(hitSounds[i % hitSounds.length], cursor, {anchor:{id:titles[titles.length - 1].id}}));
    cursor += length;
  });
  const wordCount = (script || '').trim().split(/\s+/).filter(Boolean).length;
  return {
    format: 'style-my-video-reel-plan', version: 1, platform,
    totalDuration: Math.round(cursor * 100) / 100, beatCount: titles.length,
    titles, sounds,
    subtitles: {design: subtitleDesign, animation: subtitleAnimation},
    narration: {script, wordCount, estimatedSeconds: Math.round(cursor * 100) / 100},
    voiceover: {provider: 'bring-your-own', steps: [
      'This tool does not call a text-to-speech provider. Generate narration audio for the script yourself (ElevenLabs or any other TTS) outside this tool — no API keys are handled here.',
      'Import that audio into Style My Video on the audio track.',
      'Use Titles → Transcribe timeline to get real word timings from the recording, then nudge these beat start times to match — this plan\'s timing is only a word-count estimate.',
    ]},
  };
}

export function editorialSequence(useReferenceCopy=false) {
  const titles = [
    beat(0,1.20,'tunnel','MAKE|IT|MATTER'),
    beat(1.20,2,'whip','LOOK AGAIN'),
    beat(2,3.10,'wipe','THE|CUT|ALONE'),
    beat(3.10,5.70,'stack','Anyone can|copy the motion'),
    beat(5.70,6.23,'slam','BUT',red),
    beat(6.23,8.17,'insert','TIMING|CHANGES|EVERYTHING'),
    beat(8.17,10.25,'desk','CONTEXT|sets the pace'),
    beat(10.25,11.50,'leak','WHAT STICKS',red),
    beat(11.50,13.10,'wall','THE FIRST LINE',red),
    beat(13.10,14.25,'mosaic','THE HOOK'),
    beat(14.25,15,'match','ONE IDEA','#1b1319'),
    beat(15,17,'orbit','Make the audience listen',red),
    beat(17,18.75,'poster','GIVE IT|A POINT OF VIEW'),
    beat(18.75,24,'deck','WRITE TEN|KEEP ONE'),
    beat(24,26,'copy','YOU CAN|COPY',red),
    beat(26,30,'blocks','THE CUT|HAS A|POINT OF VIEW'),
    beat(30,34.34,'outro','STYLE MY VIDEO|EDIT WITH INTENT'),
  ];
  const hits = [
    [.50,'boom'],[.76,'whoosh'],[2.90,'boom'],[2.96,'whoosh'],[3.58,'whoosh'],
    [4.02,'tick'],[4.52,'hit'],[5.72,'hit'],[7.18,'hit'],[7.66,'hit'],[7.96,'hit'],
    [9.07,'whoosh'],[9.30,'hit'],[10.76,'hit'],[12.20,'hit'],[13.16,'hit'],
    [13.60,'tick'],[14,'tick'],[14.60,'hit'],[15.28,'whoosh'],[15.61,'whoosh'],
    [16.70,'whoosh'],[17.37,'whoosh'],[18.44,'boom'],[24.31,'whoosh'],[26.12,'boom'],
    [28.70,'hit'],[30.90,'tick'],[31.33,'hit'],[31.60,'tick'],[32.10,'tick'],
    [32.43,'hit'],[32.80,'tick'],[33.50,'tick'],
  ];
  return {
    titles:titles.map((item,index)=>({...item,text:useReferenceCopy ? referenceCopy[index] ?? item.text : item.text,id:crypto.randomUUID()})),
    sounds:hits.map(([start,sound])=>soundCue(sound,start)),
  };
}

const lengths={boom:.58,hit:.23,whoosh:.47,tick:.075,pop:.12,swoosh:.3,type:.06,blip:.11,riser:1.6,shutter:.18,sting:1.3,glitch:.35,bell:1.2,
  coin:.18,laser:.3,powerup:.55,explosion:.9,notify:.35,success:.5,error:.3,toggle:.1,wind:1.4,rain:1,arcade:.14,chip:.5};
export function soundCue(sound,start) {
  return {id:crypto.randomUUID(),sound,start,length:lengths[sound],gain:.23};
}
// The synthesized sound itself, as samples, so the editor's player and the sync timing read the same wave.
export function synthesize(kind,sampleRate) {
  const values=new Float32Array(Math.ceil(sampleRate*lengths[kind]));
  let seed=12345678,low=0;
  for(let i=0;i<values.length;i++) {
    const t=i/sampleRate, f=i/values.length;
    seed=(Math.imul(seed,1664525)+1013904223)|0;
    const noise=seed/2147483648;
    low=.9*low+.1*noise;
    const tone=frequency=>Math.sin(2*Math.PI*frequency*t);
    const value={
      boom:()=> (.69*tone(36+28*Math.exp(-t*8))+.27*low)*Math.exp(-t*6),
      hit:()=> (.64*tone(80+30*Math.exp(-t*21))+.26*noise)*Math.exp(-t*20),
      whoosh:()=> (.85*low+.18*noise)*Math.sin(Math.PI*f**2.3)**2,
      tick:()=> (.5*noise+.35*tone(1800))*Math.exp(-t*120),
      pop:()=> .8*Math.sin(2*Math.PI*(380*t+2600*t*t))*Math.exp(-t*38),
      swoosh:()=> (.9*low+.25*noise)*Math.sin(Math.PI*f)**3,
      type:()=> (.6*noise*Math.exp(-t*260)+.3*tone(2400)*Math.exp(-t*400)),
      blip:()=> .45*(tone(f<.5?1320:1760))*Math.exp(-t*24),
      riser:()=> (.35*low+.25*Math.sin(2*Math.PI*(120*t+220*t*t)))*f**2.2,
      shutter:()=> (.7*noise*(Math.exp(-t*90)+.7*Math.exp(-Math.max(0,t-.07)*110)*(t>.07))),
      sting:()=> (.55*tone(55)+.3*tone(110)+.2*low+.25*noise*Math.exp(-t*30))*Math.exp(-t*2.4),
      glitch:()=> (Math.sign(Math.sin(2*Math.PI*(90+600*((i>>9)%5))*t))*.35*(((i>>10)%3)?1:.2)+.15*noise)*Math.exp(-t*4),
      bell:()=> (.45*tone(880)+.25*tone(1320)+.12*tone(2640))*Math.exp(-t*3.2),
      // Added designs, same technique as above (noise/tone + exponential envelopes), covering the
      // game/ui/nature/retro job-categories earshot (github.com/Leonxlnx/earshot) groups a sound bank by.
      coin:()=> (.6*tone(1200+600*Math.min(1,t*14))+.25*tone(1800))*Math.exp(-t*9),
      laser:()=> (.7*tone(2200*Math.exp(-t*9)+120)+.2*noise)*Math.exp(-t*7),
      powerup:()=> .65*tone(220+900*f)*Math.exp(-(1-f)*1.2),
      explosion:()=> (.5*tone(30+40*Math.exp(-t*5))+.32*noise+.15*low)*Math.exp(-t*3.2),
      notify:()=> .5*(tone(880)*Math.exp(-t*14)+tone(1320)*Math.exp(-Math.max(0,t-.12)*14)),
      success:()=> .3*(tone(660)*Math.exp(-t*10)+tone(880)*Math.exp(-Math.max(0,t-.14)*10)+tone(1100)*Math.exp(-Math.max(0,t-.28)*10)),
      error:()=> .55*Math.sign(tone(260-180*f))*Math.exp(-t*7),
      toggle:()=> .5*(noise*Math.exp(-t*220)+(t>.045?noise*Math.exp(-(t-.045)*220):0)),
      wind:()=> .8*low*Math.sin(Math.PI*f),
      rain:()=> (noise-low)*.6,
      arcade:()=> .5*Math.sign(tone(880))*Math.exp(-t*9),
      chip:()=> .45*Math.sign(tone(t<.16?523:t<.32?659:784))*Math.exp(-t*4),
    }[kind]();
    values[i]=value*Math.min(1,t/.004)*Math.min(1,(1-f)*18);
  }
  return values;
}
const audioBuffers=new WeakMap();
export function soundBuffer(context,kind) {
  if (!audioBuffers.has(context)) audioBuffers.set(context,new Map());
  const cache=audioBuffers.get(context);
  if(cache.has(kind)) return cache.get(kind);
  const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*lengths[kind]),context.sampleRate);
  buffer.getChannelData(0).set(synthesize(kind,context.sampleRate).subarray(0,buffer.length));
  cache.set(kind,buffer);
  return buffer;
}

// ---- Sound sync: when each sound is HEARD, measured on its own wave.
// Hits (pop, tick, hit, boom, type, toggle...) are heard at their attack, the first moment the envelope
// reaches half its peak. Swells (whoosh, swoosh, riser, wind, powerup) are heard at their peak. A cue
// placed with hitCue() starts early by that much, so what you hear lands on the frame you see.
export const swellSounds=new Set(['whoosh','swoosh','riser','wind','powerup','rain']);
const hitOffsets=new Map();
export function soundHitOffset(kind) {
  if(!lengths[kind]) return 0;
  if(hitOffsets.has(kind)) return hitOffsets.get(kind);
  const rate=8000, wave=synthesize(kind,rate), win=Math.max(1,Math.round(rate*.005));
  const env=new Float32Array(wave.length);
  let sum=0;
  for(let i=0;i<wave.length;i++){ sum+=Math.abs(wave[i]); if(i>=win) sum-=Math.abs(wave[i-win]); env[i]=sum/Math.min(win,i+1); }
  let peak=0;
  for(let i=1;i<env.length;i++) if(env[i]>env[peak]) peak=i;
  let attack=peak;
  for(let i=0;i<=peak;i++) if(env[i]>=env[peak]*.5){ attack=i; break; }
  const offset=Math.round((swellSounds.has(kind)?peak:attack)/rate*1000)/1000;
  hitOffsets.set(kind,offset);
  return offset;
}
/** Move a cue so it is heard at `hitAt`. A hit that would need to start before 0 s starts at 0 and skips into the sound (offset). */
export function placeCueHit(cue,hitAt) {
  const lead=cue.asset?0:soundHitOffset(cue.sound), start=Math.round((hitAt-lead)*1000)/1000;
  cue.start=Math.max(0,start);
  if(start<0) cue.offset=Math.round(-start*1000)/1000; else delete cue.offset;
  cue.hitAt=Math.round(hitAt*1000)/1000;
  return cue;
}
/** A sound cue that is heard at `hitAt` (its attack, or a swell's peak, lands there). */
export function hitCue(sound,hitAt,extra={}) {
  return placeCueHit({...soundCue(sound,0),...extra},hitAt);
}
export const cueHit=cue=>cue.asset?cue.start:cue.start+soundHitOffset(cue.sound)-(Number(cue.offset)||0);

const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>1-(1-clamp(n))**3;
const word=(context,text,x,y,size,color=cream,max,bold=true)=>{
  context.font=(bold?'900 ':'italic 550 ')+Math.round(Math.max(1,size))+'px system-ui';
  context.textAlign='center';context.textBaseline='middle';context.fillStyle=color;
  if(max) context.fillText(text,x,y,max);else context.fillText(text,x,y);
};
function gradient(ctx,w,h,light='#501622',dark='#0b090f') {
  const paint=ctx.createRadialGradient(w*.62,h*.38,0,w*.51,h*.47,h*.74);
  paint.addColorStop(0,light);paint.addColorStop(1,dark);
  ctx.fillStyle=paint;ctx.fillRect(0,0,w,h);
}
function flare(ctx,w,h,amount,white=false,y=.42) {
  if(amount<=0)return;
  ctx.save();
  ctx.globalCompositeOperation='screen';
  ctx.globalAlpha=clamp(amount);
  const glow=ctx.createRadialGradient(w*.23,h*y,0,w*.23,h*y,w*1.07);
  glow.addColorStop(0,white?'#fff8e6':'#ff2a42');glow.addColorStop(.24,'#ae2537');glow.addColorStop(1,'#000');
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  ctx.restore();
}
function card(ctx,x,y,w,h,angle,number,highlight=false,photo) {
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.shadowColor='#000b';ctx.shadowBlur=w*.10;ctx.shadowOffsetY=w*.07;
  ctx.fillStyle=highlight?'#ebd4c7':'#421824';
  ctx.beginPath();ctx.roundRect(-w/2,-h/2,w,h,w*.075);ctx.fill();
  ctx.shadowColor='transparent';
  if(photo?.naturalWidth){
    const sw=photo.naturalWidth,sh=photo.naturalHeight,aw=w*.82,ah=h*.53;
    const scale=Math.max(aw/sw,ah/sh);
    ctx.save();ctx.beginPath();ctx.rect(-aw/2,-h*.4,aw,ah);ctx.clip();
    ctx.drawImage(photo,-sw*scale/2,-h*.4+(ah-sh*scale)/2,sw*scale,sh*scale);ctx.restore();
  } else {
    ctx.fillStyle=highlight?'#94172d':'#9e2537';
    ctx.fillRect(-w*.4,-h*.36,w*.8,h*.47);
    for(let i=0;i<5;i++){
      ctx.fillStyle=i%2?'#f4786b':'#48111d';
      ctx.beginPath();ctx.arc(w*(i*.13-.27),-h*.14,w*.095,0,Math.PI*2);ctx.fill();
    }
  }
  word(ctx,String(number).padStart(2,'0'),0,h*.32,w*.31,highlight?'#711e2c':cream);
  ctx.restore();
}
function ring(ctx,w,h,t,text,color,front) {
  const characters=Array.from(text.toUpperCase()).slice(0,50);
  if (!characters.length) return;
  for(let i=0;i<characters.length;i++){
    const angle=i*2*Math.PI/characters.length+t*1.64;
    const depth=Math.sin(angle);
    if((depth>=0)!==front) continue;
    const size=w*(.034+.016*Math.abs(depth));
    ctx.save();
    ctx.globalAlpha=front?1:.5;
    ctx.translate(w*.5+w*.42*Math.cos(angle),h*.49+h*.19*depth);
    ctx.rotate(.40*Math.cos(angle));
    if(!front) ctx.scale(-1,1);
    word(ctx,characters[i],0,0,size,color);
    ctx.restore();
  }
}
function arcWords(ctx,w,h,t,text,color) {
  const words=text.split(/\s+/).slice(0,10);
  words.forEach((value,i)=>{
    const shown=ease((t-i*.13)/.24);
    if(!shown)return;
    const angle=(i-(words.length-1)/2)*.24;
    ctx.save();
    ctx.globalAlpha=shown;
    ctx.translate(w*.5+Math.sin(angle)*w*.67,h*.57-Math.cos(angle)*h*.125+(1-shown)*h*.05);
    ctx.rotate(angle);
    word(ctx,value,0,0,w*.060,i===words.length-1?color:cream,w*.33);
    ctx.restore();
  });
}

function stagePerson(ctx,w,h,t,framing,push=1) {
  const scale=[1,1.18,1.07][framing]*push;
  ctx.save();
  ctx.translate(w*.52,h*.56);
  ctx.scale(scale,scale);
  const sleeve=ctx.createLinearGradient(-w*.28,0,w*.3,h*.14);
  sleeve.addColorStop(0,'#5b3345');sleeve.addColorStop(.51,'#d4918b');sleeve.addColorStop(1,'#6b3549');
  ctx.fillStyle='#341b2b';ctx.beginPath();ctx.roundRect(-w*.31,-h*.07,w*.66,h*.39,w*.09);ctx.fill();
  ctx.fillStyle=sleeve;
  ctx.beginPath();ctx.ellipse(0,h*.066,w*.245,h*.145,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#aa5965';ctx.fillRect(-w*.049,-h*.086,w*.10,h*.083);
  const skin=ctx.createLinearGradient(-w*.13,-h*.2,w*.11,-h*.07);
  skin.addColorStop(0,'#65364a');skin.addColorStop(.64,'#df9f8f');skin.addColorStop(1,'#f3bf97');
  ctx.fillStyle='#24141f';ctx.beginPath();ctx.ellipse(0,-h*.14,w*.137,h*.102,-.13,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=skin;ctx.beginPath();ctx.ellipse(w*.01,-h*.14,w*.106,h*.077,-.13,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#763c50';ctx.lineWidth=w*.007;
  ctx.beginPath();ctx.moveTo(-w*.044,-h*.151);ctx.lineTo(-w*.012,-h*.150);
  ctx.moveTo(w*.033,-h*.151);ctx.lineTo(w*.064,-h*.149);ctx.stroke();
  ctx.beginPath();ctx.ellipse(w*.009,-h*.112,w*.033,h*(.003+.002*Math.abs(Math.sin(t*7))),0,0,Math.PI*2);ctx.stroke();
  ctx.restore();
}
let matteSurface, revealSurface, pixelSurface;
function surface(canvas,w,h){
  canvas ||= document.createElement('canvas');
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  return canvas;
}

const plates=new Set(['wipe','insert','desk','mosaic','match','deck','outro']);
export function motionUsesPlate(style){return plates.has(style);}
export function motionPunch(style){
  return style==='whip'?1.18:['slam','wall','poster','copy'].includes(style)?1.10:1;
}

export function paintEditorial(ctx,cue,position,{front=false,hasSubject=false,hasMedia=false,photos=[]}={}) {
  const {width:w,height:h}=ctx.canvas;
  const t=position-cue.start, a=clamp(t/cue.length), reveal=ease(t/.32);
  const [first,second='',third='']=cue.text.split('|');
  const color=cue.color||cream, style=cue.motion;
  const type=(text,y,size,fill=color,max=w*.89)=>word(ctx,text,w*.5,h*y,w*size,fill,max);
  const subject=!hasMedia&&!plates.has(style);
  ctx.save();
  if (front) {
    if(subject) stagePerson(ctx,w,h,position,style==='whip'?1:style==='blocks'?0:2,style==='tunnel'?1+a*.14:1);
    if(style==='orbit'||style==='copy') ring(ctx,w,h,t,style==='orbit'?cue.text:first,cream,true);
    if(style==='stack') arcWords(ctx,w,h,t,[first,second].join(' '),red);
    if(style==='whip') flare(ctx,w,h,1-ease(t/.23),true);
    if(style==='leak') flare(ctx,w,h,1-ease(t/.50),false);
    if(style==='poster') flare(ctx,w,h,clamp((a-.91)*12),true);
    ctx.restore();return;
  }
  if(subject) gradient(ctx,w,h);
  switch(style){
    case 'tunnel':
      for(let i=5;i>=0;i--){
        const depth=((i+a*2.7)%6)/6, size=.14+depth*.92;
        ctx.save();ctx.translate(w*.5,h*(.32+depth*.60));ctx.globalAlpha=.28+depth*.52;
        ctx.rotate((i%2?.13:-.13)*depth);word(ctx,[first,second||first,third||first][i%3],0,0,w*size,i%3===0?red:cream,w*(.48+depth*.63));ctx.restore();
      }
      break;
    case 'whip':
      ctx.save();ctx.translate(w*(1-reveal)*.44,0);
      if(t<.11)ctx.filter='blur(8px)';
      type(first,.40,.22,red);ctx.restore();break;
    case 'wipe':
      gradient(ctx,w,h,'#4e0818','#070609');
      if(a<.37){
        const expansion=ease(a/.37);
        type(first,.48,.20+expansion**3*2.5,cream,w*2.3);
        if(expansion>.64){
          matteSurface=surface(matteSurface,w,h);
          const matte=matteSurface.getContext('2d');
          matte.clearRect(0,0,w,h);
          word(matte,first,w/2,h*.48,w*(.20+expansion**3*2.5),'#fff',w*2.3);
          revealSurface=surface(revealSurface,w,h);
          const next=revealSurface.getContext('2d');
          gradient(next,w,h,'#390716','#080709');
          word(next,second,w/2,h*.51,w*.37,red,w*.89);
          matte.globalCompositeOperation='source-in';
          matte.drawImage(revealSurface,0,0);
          matte.globalCompositeOperation='source-over';
          ctx.drawImage(matteSurface,0,0);
        }
      }else if(a<.70){
        type(second,.51,.37,red);
      }else{
        ctx.fillStyle=cream;ctx.fillRect(0,h*.38,w,h*.24);
        type(third,.51,.31,'#151015');
      }
      break;
    case 'stack':
      for(let i=0;i<4;i++){
        const step=ease((t-i*.12)/.51);
        if(step>0)card(ctx,w*(.29+i*.15),h*(.25-i*.014)+(1-step)*h*.23,w*.24,h*.28,(i-1.6)*.18*step,i+1,false,photos[i%Math.max(1,photos.length)]);
      }
      if(t<.28)flare(ctx,w,h,1-ease(t/.28));
      break;
    case 'slam': type(first,.47,.42+.14*(1-reveal),color);break;
    case 'insert': {
      gradient(ctx,w,h,'#5c1420','#100b0e');
      ctx.fillStyle='#1f1017';ctx.fillRect(w*.04,h*.48,w*.91,h*.44);
      ctx.strokeStyle='#9d3e48';ctx.lineWidth=w*.008;ctx.strokeRect(w*.04,h*.48,w*.91,h*.44);
      for(let i=0;i<3;i++){ctx.save();ctx.translate(w*.47,h*.76);ctx.rotate(i*.12-.15);ctx.fillStyle=i%2?'#d0a6a2':cream;ctx.fillRect(-w*.29,-h*.03+i*h*.018,w*.58,h*.085);ctx.restore();}
      const points=[.95,1.43,1.73];
      const index=points.findLastIndex(time=>t>=time);
      if(index<0) arcWords(ctx,w,h,t,'CHANGE THE RHYTHM',red);
      else {
        const impact=ease((t-points[index])/.15);
        const smear=index===2 ? ease((t-1.79)/.13) : 0;
        ctx.save();
        if(smear) ctx.filter='blur('+Math.round(smear*12)+'px)';
        type([first,second,third][index],.34,.235+.07*(1-impact),index%2?red:cream);
        ctx.restore();
      }
      break;
    }
    case 'desk':
      gradient(ctx,w,h,'#3a223a','#101014');
      type(first,.32,.28,'#9b1d32');
      card(ctx,w*.50,h*.58,w*.39,h*.20,0,'',false,photos[0]);
      arcWords(ctx,w,h,t,second,red);
      break;
    case 'leak': type(first,.39,.244,color);break;
    case 'wall': type(first,.38,.26,color);break;
    case 'mosaic': {
      gradient(ctx,w,h,'#751828','#1d0915');
      const block=Math.round(1+(1-ease(t/.63))*35);
      const dw=Math.ceil(w/block),dh=Math.ceil(h/block);
      pixelSurface=surface(pixelSurface,dw,dh);
      const px=pixelSurface.getContext('2d');
      px.clearRect(0,0,dw,dh);
      word(px,first,dw/2,dh*.39,dw*.255,color,dw*.89);
      ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(pixelSurface,0,0,w,h);ctx.restore();
      stagePerson(ctx,w,h,t,0);break;
    }
    case 'match':
      ctx.fillStyle=cream;ctx.fillRect(0,0,w,h);
      type(first,.28,.21,color);
      ctx.save();ctx.filter='brightness(.19) saturate(.35)';stagePerson(ctx,w,h,t,1);ctx.restore();break;
    case 'orbit':
      ring(ctx,w,h,t,cue.text,color,false);
      type(first,.32,.10,color);break;
    case 'poster':
      card(ctx,w*.30,h*.32,w*.37,h*.38,(1-reveal)*-1.2-.15,1,true,photos[0]);
      type(second,.49,.27,red);break;
    case 'deck': {
      gradient(ctx,w,h,'#341724','#08080e');
      const count=Math.floor(ease(t/3.5)*9)+1;
      for(let i=0;i<count;i++){
        const spread=(i-4.5)*(w*.037);
        const lift=i===count-1?ease((t-3.6)/.55):0;
        card(ctx,w*.5+spread+lift*w*.12,h*.55-lift*h*.11,w*.36,h*.34,(i-4.5)*.11-lift*.10,i+1,lift>.55);
      }
      type(t<3.6?first:second,.22,.21,t<3.6?cream:red);
      flare(ctx,w,h,.28,false,.23);break;
    }
    case 'copy':
      type(second || first,.43,.45,red);
      ring(ctx,w,h,t,first,cream,false);break;
    case 'blocks':
      [first,second,third].forEach((value,i)=>{
        const advance=ease((t-i*.64)/.63);
        if(advance)word(ctx,value,w*.5+(1-advance)*w*(i%2?-.72:.72),h*(.39+i*.087),w*.138,i===1?red:cream,w*.9);
      });
      if(t>2.65&&t<3.18)flare(ctx,w,h,Math.sin((t-2.65)/.53*Math.PI)*.82);
      break;
    case 'outro':
      gradient(ctx,w,h,'#280f20','#07070a');
      ctx.globalAlpha=reveal;
      for(let i=0;i<7;i++){
        ctx.fillStyle=i%2?'#e9334866':'#ffbca448';
        ctx.beginPath();ctx.arc(w*(.10+i*.144),h*(.22+.56*((i*17%11)/11)+.04*Math.sin(t+i)),w*(.016+(i%3)*.017),0,Math.PI*2);ctx.fill();
      }
      type('◈',.38,.14,red); type(first,.51,.17,cream);
      ctx.globalAlpha=ease((t-.85)/.42);type(second,.62,.045,dim);
      break;
  }
  if(hasSubject&&style==='slam') flare(ctx,w,h,.14*(1-reveal));
  ctx.restore();
}
