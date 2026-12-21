import {curvesActive,curveTable,applyCurves} from './curves.js';
const clamp = (value,min=0,max=1) => Math.min(max,Math.max(min,value));
const colorWheelCenter=128/255;
const neutral = {exposure:0,contrast:1,pivot:.435,saturation:1,vibrance:0,hue:0,temperature:0,tint:0,lift:0,gamma:1,gain:1,
  liftColor:'#808080',gammaColor:'#808080',gainColor:'#ffffff',liftTint:.35,gammaTint:.35,gainTint:.35,lutAmount:1};

let gl, surface, program, sourceTexture, curveTexture, curveKey='', lutTextures=new Map(), uniforms={}, scopeScratch, lastScope=0;
let gradeError;
const cubes=new Map();

export const defaultColorGrade = () => ({...neutral});
export const colorCubes = () => [...cubes.values()];
export const colorCube = id => cubes.get(id);
export const colorGradeError = () => gradeError;
export function registerColorCube(cube){cubes.set(cube.id,cube);}

export function parseCube(text){
  let size,domainMin=[0,0,0],domainMax=[1,1,1];
  const values=[];
  for(const raw of text.split(/\r?\n/)){
    const line=raw.replace(/#.*$/,'').trim();
    if(!line)continue;
    const parts=line.split(/\s+/),key=parts[0].toUpperCase();
    if(key==='TITLE')continue;
    if(key==='LUT_1D_SIZE')throw new Error('This tool imports 3D .cube LUTs; 1D LUT files are not supported.');
    if(key==='LUT_3D_SIZE'){
      size=Number(parts[1]);
      if(!Number.isInteger(size)||size<2||size>64)throw new Error('LUT_3D_SIZE must be between 2 and 64.');
      continue;
    }
    if(key==='DOMAIN_MIN'||key==='DOMAIN_MAX'){
      const domain=parts.slice(1).map(Number);
      if(domain.length!==3||domain.some(value=>!Number.isFinite(value)))throw new Error('The .cube file has an invalid input domain.');
      if(key==='DOMAIN_MIN')domainMin=domain;else domainMax=domain;
      continue;
    }
    if(parts.length!==3)throw new Error('The .cube file contains an unsupported line: '+line.slice(0,48));
    const rgb=parts.map(Number);
    if(rgb.some(value=>!Number.isFinite(value)))throw new Error('The .cube file contains a non-numeric color value.');
    values.push(...rgb);
  }
  if(!size)throw new Error('The .cube file is missing LUT_3D_SIZE.');
  if(domainMin.some((value,index)=>domainMax[index]<=value))throw new Error('Every DOMAIN_MAX value must be greater than DOMAIN_MIN.');
  if(values.length!==size**3*3)throw new Error(`The .cube file needs ${size**3} RGB entries; found ${values.length/3}.`);
  return {size,domainMin,domainMax,data:Float32Array.from(values)};
}

function shader(type,source){
  const result=gl.createShader(type);
  gl.shaderSource(result,source);gl.compileShader(result);
  if(!gl.getShaderParameter(result,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(result)||'Color shader could not compile.');
  return result;
}
function setup(){
  surface=document.createElement('canvas');
  gl=surface.getContext('webgl2',{alpha:true,antialias:false,preserveDrawingBuffer:true,premultipliedAlpha:false});
  if(!gl)throw new Error('Color grading needs WebGL 2 in this browser.');
  const vertex=`#version 300 es
  out vec2 vUv;
  void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vUv=p;gl_Position=vec4(p*2.0-1.0,0.0,1.0);}`;
  const fragment=`#version 300 es
  precision highp float;
  precision highp sampler2D;
  precision highp sampler3D;
  in vec2 vUv;
  uniform sampler2D uImage;
  uniform sampler3D uLut;
  uniform sampler2D uCurve;
  uniform bool uHasLut;
  uniform bool uHasCurve;
  uniform int uFilm;
  uniform float uExposure,uContrast,uPivot,uSaturation,uVibrance,uHue,uTemperature,uTint,uLift,uGamma,uGain;
  uniform float uLiftTint,uGammaTint,uGainTint,uLutAmount;
  uniform vec3 uLiftColor,uGammaColor,uGainColor,uDomainMin,uDomainMax;
  out vec4 outColor;
  vec3 rotateHue(vec3 c,float degrees){
    float y=dot(c,vec3(.299,.587,.114));
    float i=dot(c,vec3(.596,-.274,-.322));
    float q=dot(c,vec3(.211,-.523,.312));
    float a=radians(degrees),co=cos(a),si=sin(a);
    float ii=i*co-q*si,qq=i*si+q*co;
    return vec3(y+.956*ii+.621*qq,y-.272*ii-.647*qq,y-1.106*ii+1.703*qq);
  }
  void main(){
    vec4 original=texture(uImage,vUv);
    vec3 c=original.rgb*exp2(uExposure);
    c=(c-vec3(uPivot))*uContrast+vec3(uPivot);
    c+=vec3(uTemperature*.08-uTint*.035,uTint*.08,-uTemperature*.08-uTint*.035);
    float luma=dot(c,vec3(.2126,.7152,.0722));
    float shadows=1.0-smoothstep(.05,.62,luma);
    float highlights=smoothstep(.40,.95,luma);
    float midtones=max(0.0,1.0-shadows-highlights);
    c+=vec3(uLift*shadows)+(uLiftColor-vec3(128.0/255.0))*uLiftTint*shadows;
    c=pow(max(c,vec3(0.0)),vec3(1.0/max(.05,uGamma)));
    c+=vec3(uGammaColor-vec3(128.0/255.0))*uGammaTint*midtones;
    c*=uGain;
    c+=(uGainColor-vec3(1.0))*uGainTint*highlights;
    luma=dot(c,vec3(.2126,.7152,.0722));
    float chroma=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
    float saturation=uSaturation*(1.0+uVibrance*(1.0-clamp(chroma,0.0,1.0)));
    c=mix(vec3(luma),c,saturation);
    c=rotateHue(c,uHue);
    if(uHasCurve){
      vec3 k=clamp(c,0.0,1.0)*(255.0/256.0)+vec3(.5/256.0);
      c=vec3(texture(uCurve,vec2(k.r,.5)).r,texture(uCurve,vec2(k.g,.5)).g,texture(uCurve,vec2(k.b,.5)).b);
    }
    if(uHasLut){
      vec3 coordinate=clamp((c-uDomainMin)/max(uDomainMax-uDomainMin,vec3(.0001)),0.0,1.0);
      c=mix(c,texture(uLut,coordinate).rgb,uLutAmount);
    }
    if(uFilm==1 && original.r>.45 && original.r>original.b*1.55 && original.r>original.g*.95)c=original.rgb;
    if(uFilm==2)c+=vec3((fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.043);
    outColor=vec4(clamp(c,0.0,1.0),original.a);
  }`;
  program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||'Color shader could not link.');
  gl.useProgram(program);
  gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
  sourceTexture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,sourceTexture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  uniforms={};
  for(const name of ['uFilm','uImage','uLut','uHasLut','uCurve','uHasCurve','uExposure','uContrast','uPivot','uSaturation','uVibrance','uHue','uTemperature','uTint','uLift','uGamma','uGain','uLiftTint','uGammaTint','uGainTint','uLutAmount','uLiftColor','uGammaColor','uGainColor','uDomainMin','uDomainMax'])uniforms[name]=gl.getUniformLocation(program,name);
}
function rgb(hex,fallback){
  const value=String(hex||'').match(/^#?([\da-f]{6})$/i)?.[1];
  return value?[parseInt(value.slice(0,2),16)/255,parseInt(value.slice(2,4),16)/255,parseInt(value.slice(4,6),16)/255]:fallback;
}
function ensureLut(cube){
  if(lutTextures.has(cube.id))return lutTextures.get(cube.id);
  const bytes=new Uint8Array(cube.size**3*4);
  for(let i=0,j=0;i<cube.data.length;i+=3,j+=4){bytes[j]=255*clamp(cube.data[i]);bytes[j+1]=255*clamp(cube.data[i+1]);bytes[j+2]=255*clamp(cube.data[i+2]);bytes[j+3]=255;}
  const texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_3D,texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,cube.size,cube.size,cube.size,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_WRAP_R,gl.CLAMP_TO_EDGE);
  lutTextures.set(cube.id,texture);
  return texture;
}
function gradeActive(grade,cube){
  return Boolean(cube && grade.lutAmount>0) || curvesActive(grade.curves) || ['exposure','vibrance','hue','temperature','tint','lift','liftTint','gammaTint','gainTint'].some(key=>Math.abs((grade[key]??neutral[key]??0)-(neutral[key]??0))>.0001)
    || ['contrast','saturation','gamma','gain','pivot'].some(key=>Math.abs((grade[key]??neutral[key])-(neutral[key]))>.0001)
    || [['liftColor','liftTint'],['gammaColor','gammaTint'],['gainColor','gainTint']].some(([color,strength])=>grade[color]!==neutral[color]&&(grade[strength]??neutral[strength])>0);
}

export function paintColorGrade(ctx,grade){
  const cube=grade?.lutId?cubes.get(grade.lutId):undefined;
  if(!grade||!gradeActive(grade,cube))return false;
  try{
    if(!gl)setup();
    const {width,height}=ctx.canvas;
    if(surface.width!==width||surface.height!==height){surface.width=width;surface.height=height;}
    gl.viewport(0,0,width,height);gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,sourceTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,ctx.canvas);
    gl.uniform1i(uniforms.uImage,0);
    gl.activeTexture(gl.TEXTURE1);
    if(cube)gl.bindTexture(gl.TEXTURE_3D,ensureLut(cube));
    // Every sampler needs its own unit even when unused: a 3D and a 2D sampler sharing unit 0 makes the draw fail and paints black.
    gl.uniform1i(uniforms.uLut,1);gl.uniform1i(uniforms.uCurve,2);
    gl.uniform1i(uniforms.uHasLut,cube?1:0);
    const curves=curvesActive(grade.curves);
    if(curves){
      const key=JSON.stringify(grade.curves);
      if(!curveTexture){curveTexture=gl.createTexture();}
      gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,curveTexture);
      if(key!==curveKey){
        const table=curveTable(grade.curves),bytes=new Uint8Array(256*4);
        for(let i=0;i<256;i++){for(let c=0;c<3;c++)bytes[i*4+c]=Math.round(255*table[i*3+c]);bytes[i*4+3]=255;}
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,1,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        for(const [name,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,name,value);
        curveKey=key;
      }
    }
    gl.uniform1i(uniforms.uHasCurve,curves?1:0);
    const value=(key,fallback=neutral[key])=>Number.isFinite(grade[key])?grade[key]:fallback;
    for(const [key,uniform] of [['exposure','uExposure'],['contrast','uContrast'],['pivot','uPivot'],['saturation','uSaturation'],['vibrance','uVibrance'],['hue','uHue'],['temperature','uTemperature'],['tint','uTint'],['lift','uLift'],['gamma','uGamma'],['gain','uGain'],['liftTint','uLiftTint'],['gammaTint','uGammaTint'],['gainTint','uGainTint'],['lutAmount','uLutAmount']])gl.uniform1f(uniforms[uniform],value(key));
    for(const [key,uniform,fallback] of [['liftColor','uLiftColor',[.5,.5,.5]],['gammaColor','uGammaColor',[.5,.5,.5]],['gainColor','uGainColor',[1,1,1]]])gl.uniform3fv(uniforms[uniform],rgb(grade[key],fallback));
    gl.uniform3fv(uniforms.uDomainMin,cube?.domainMin||[0,0,0]);
    gl.uniform3fv(uniforms.uDomainMax,cube?.domainMax||[1,1,1]);
    gl.uniform1i(uniforms.uFilm,grade.film==='Sin City'?1:(grade.film==='Her'||grade.film==='Saving Private Ryan')?2:0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    ctx.clearRect(0,0,width,height);ctx.drawImage(surface,0,0,width,height);
    gradeError=undefined;
    return true;
  }catch(error){
    if(gradeError!==error.message){gradeError=error.message;console.warn('Color grading unavailable:',error);}
    return false;
  }
}

function transform(color,grade,cube){
  let c=color.map(value=>value*Math.pow(2,grade.exposure??0));
  const pivot=grade.pivot??neutral.pivot,contrast=grade.contrast??1;
  c=c.map(value=>(value-pivot)*contrast+pivot);
  const temp=grade.temperature??0,tint=grade.tint??0;
  c[0]+=temp*.08-tint*.035;c[1]+=tint*.08;c[2]+=-temp*.08-tint*.035;
  let luma=.2126*c[0]+.7152*c[1]+.0722*c[2];
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
  const shadows=1-smooth(.05,.62,luma),highlights=smooth(.4,.95,luma),midtones=Math.max(0,1-shadows-highlights);
  const liftColor=rgb(grade.liftColor,[.5,.5,.5]),gammaColor=rgb(grade.gammaColor,[.5,.5,.5]),gainColor=rgb(grade.gainColor,[1,1,1]);
  c=c.map((value,i)=>value+(grade.lift??0)*shadows+(liftColor[i]-colorWheelCenter)*(grade.liftTint??0)*shadows);
  const gamma=Math.max(.05,grade.gamma??1);c=c.map(value=>Math.pow(Math.max(0,value),1/gamma));
  c=c.map((value,i)=>value+(gammaColor[i]-colorWheelCenter)*(grade.gammaTint??0)*midtones);
  c=c.map((value,i)=>value*(grade.gain??1)+(gainColor[i]-1)*(grade.gainTint??0)*highlights);
  luma=.2126*c[0]+.7152*c[1]+.0722*c[2];
  const chroma=Math.max(...c)-Math.min(...c),sat=(grade.saturation??1)*(1+(grade.vibrance??0)*(1-clamp(chroma)));
  c=c.map(value=>luma+(value-luma)*sat);
  const y=.299*c[0]+.587*c[1]+.114*c[2],i=.596*c[0]-.274*c[1]-.322*c[2],q=.211*c[0]-.523*c[1]+.312*c[2];
  const angle=(grade.hue??0)*Math.PI/180,ii=i*Math.cos(angle)-q*Math.sin(angle),qq=i*Math.sin(angle)+q*Math.cos(angle);
  c=[y+.956*ii+.621*qq,y-.272*ii-.647*qq,y-1.106*ii+1.703*qq];
  if(curvesActive(grade.curves))c=applyCurves(c,curveTable(grade.curves));
  if(cube&&grade.lutAmount>0){
    const coord=c.map((value,index)=>clamp((value-cube.domainMin[index])/(cube.domainMax[index]-cube.domainMin[index])));
    const n=cube.size,at=(r,g,b)=>{const index=((b*n+g)*n+r)*3;return [cube.data[index],cube.data[index+1],cube.data[index+2]];};
    const p=coord.map(value=>value*(n-1)),lo=p.map(Math.floor),hi=p.map(value=>Math.min(n-1,Math.ceil(value))),f=p.map((value,index)=>value-lo[index]);
    const mix=(a,b,t)=>a+(b-a)*t;
    const sample=(channel)=>{
      const c00=mix(at(lo[0],lo[1],lo[2])[channel],at(hi[0],lo[1],lo[2])[channel],f[0]);
      const c10=mix(at(lo[0],hi[1],lo[2])[channel],at(hi[0],hi[1],lo[2])[channel],f[0]);
      const c01=mix(at(lo[0],lo[1],hi[2])[channel],at(hi[0],lo[1],hi[2])[channel],f[0]);
      const c11=mix(at(lo[0],hi[1],hi[2])[channel],at(hi[0],hi[1],hi[2])[channel],f[0]);
      return mix(mix(c00,c10,f[1]),mix(c01,c11,f[1]),f[2]);
    };
    c=c.map((value,channel)=>mix(value,sample(channel),clamp(grade.lutAmount)));
  }
  if(grade.film==='Sin City'&&color[0]>.45&&color[0]>color[2]*1.55&&color[0]>color[1]*.95)return color;
  return c.map(value=>clamp(value));
}

// CPU thumbnail transform uses the same color maths as LUT export, without
// borrowing the editor's WebGL context or changing the active grade.
export function previewGradePixels(image,grade){
  const pixels=image.data,cache=new Map();
  for(let i=0;i<pixels.length;i+=4){
    const key=(pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2];
    let mapped=cache.get(key);
    if(!mapped){
      mapped=transform([pixels[i]/255,pixels[i+1]/255,pixels[i+2]/255],grade,null);
      cache.set(key,mapped);
    }
    const grain=(grade.film==='Her'||grade.film==='Saving Private Ryan')?((Math.sin(i*12.9898)*43758.5453)%1)*.021:0;
    for(let j=0;j<3;j++)pixels[i+j]=Math.round(clamp(mapped[j]+grain)*255);
  }
  return image;
}

export function bakeCube(grade,cube,size=17){
  const rows=['TITLE "Style My Video look"','LUT_3D_SIZE '+size,'DOMAIN_MIN 0.0 0.0 0.0','DOMAIN_MAX 1.0 1.0 1.0'];
  for(let b=0;b<size;b++)for(let g=0;g<size;g++)for(let r=0;r<size;r++){
    const color=transform([r/(size-1),g/(size-1),b/(size-1)],grade,cube);
    rows.push(color.map(value=>value.toFixed(6)).join(' '));
  }
  return rows.join('\n')+'\n';
}

export function drawRgbScope(target,source){
  if(!target||!source||performance.now()-lastScope<100)return;
  lastScope=performance.now();
  const width=128,height=72;
  scopeScratch ||= document.createElement('canvas');
  if(scopeScratch.width!==width||scopeScratch.height!==height){scopeScratch.width=width;scopeScratch.height=height;}
  const sample=scopeScratch.getContext('2d',{willReadFrequently:true});
  sample.drawImage(source,0,0,width,height);
  const pixels=sample.getImageData(0,0,width,height).data,bins=64;
  const counts=[new Uint32Array(bins),new Uint32Array(bins),new Uint32Array(bins)];let peak=1;
  for(let index=0;index<pixels.length;index+=16){for(let channel=0;channel<3;channel++){const bin=Math.min(bins-1,pixels[index+channel]>>2);peak=Math.max(peak,++counts[channel][bin]);}}
  const ctx=target.getContext('2d');
  ctx.clearRect(0,0,target.width,target.height);ctx.fillStyle='#111318';ctx.fillRect(0,0,target.width,target.height);
  ctx.strokeStyle='#343740';ctx.lineWidth=1;
  for(let row=1;row<4;row++){ctx.beginPath();ctx.moveTo(0,target.height*row/4);ctx.lineTo(target.width,target.height*row/4);ctx.stroke();}
  const colors=['#ff667d','#65e1a2','#73a6ff'];
  for(let channel=0;channel<3;channel++){
    ctx.beginPath();
    for(let bin=0;bin<bins;bin++){const x=bin/(bins-1)*target.width,y=target.height-counts[channel][bin]/peak*(target.height-5);if(bin===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
    ctx.lineTo(target.width,target.height);ctx.lineTo(0,target.height);ctx.closePath();ctx.globalAlpha=.2;ctx.fillStyle=colors[channel];ctx.fill();ctx.globalAlpha=.85;ctx.strokeStyle=colors[channel];ctx.stroke();
  }
  ctx.globalAlpha=1;
}

// Creative interpretations, independent of external LUTs.
export const filmGrades=[
  ['Blade Runner 2049',.79,1.33,1.16,'#087782','#ff9922'],
  ['La La Land',.12,1.09,1.5,'#3547b9','#ffbb88'],
  ['The Godfather',.42,1.48,.69,'#563819','#da993f'],
  ['The Matrix',-.08,1.39,.78,'#194f2c','#49b755'],
  ['Dune',.38,1.22,.48,'#494340','#d8a562'],
  ['Joker',-.09,1.24,1.08,'#631a74','#80ae42'],
  ['Mad Max: Fury Road',.25,1.36,1.66,'#009ca8','#fc8a24'],
  ['Amélie',.27,1.18,1.46,'#566918','#eabe48'],
  ['Her',.19,.88,.98,'#cb6876','#ff9399'],
  ['Moonlight',-.39,1.27,1.22,'#005891','#ad588e'],
  ['Barbie',.06,.97,1.53,'#d968b1','#ff79bc'],
  ['The Grand Budapest Hotel',.13,.84,1.05,'#77bfb3','#ffa4a4'],
  ['The Lighthouse',0,1.54,0,'#808080','#808080'],
  ['Sin City',0,1.85,0,'#808080','#808080'],
  ['Chungking Express',.15,1.39,1.45,'#945212','#55ab53'],
  ['The Revenant',-.32,1.12,.55,'#3d4a4c','#7f8f86'],
  ['Traffic',.62,1.3,.85,'#2a4f86','#e0b043'],
  ['The Wizard of Oz',.3,1.2,1.7,'#3a5fa8','#ffcf3a'],
  ['Saving Private Ryan',-.1,1.42,.32,'#3f4440','#9a9888'],
  ['Drive',-.12,1.45,1.35,'#1b2a6b','#ff3fa4'],
].map(([name,temperature,contrast,saturation,liftColor,gammaColor])=>[name,{...neutral,film:name,temperature,contrast,saturation,liftColor,gammaColor,liftTint:.42,gammaTint:.34}]);
