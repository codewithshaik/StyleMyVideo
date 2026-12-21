import {presetStyle} from './kinetic.js';
export const demoAssets = [
 {id:'smv-sample-a',name:'Speaker · sample 01',url:'/media/demo/speaker-a.mp4',duration:8,kind:'video'},
 {id:'smv-sample-b',name:'Speaker · sample 02',url:'/media/demo/speaker-b.mp4',duration:8,kind:'video'},
];
export function createDemoProject(){
 const lines=['Hello!','Welcome to StyleMyVideo','Make every frame count','Your story. Your style.','Create. Edit. Deliver.','Let’s get started.'];
 return {name:'Welcome to StyleMyVideo',ratio:'9:16',clips:demoAssets.map((a,i)=>({id:a.id,asset:a.id,assetName:a.name,start:i*8,length:8,offset:0,muteSource:true,person:true,personBackdrop:i===0?'color':'blur',personBackdropColor:'#3a0c12',headMode:'both',headZoom:1.05,personText:'front'})),
 titles:lines.map((text,i)=>({id:'demo-caption-'+i,text,start:i*2.5,length:2.5,color:'#ffffff',caption:true,words:text.split(' ').map((text,j)=>({text,start:j*.35}))})),
 captionKit:{...presetStyle('bold-pop'),preset:'bold-pop',y:.78},layers:[],sounds:[]};
}
