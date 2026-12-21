import {createMcpHandler,McpServer} from '@modelcontextprotocol/server';
import {registerAppResource,registerAppTool,RESOURCE_MIME_TYPE} from '@modelcontextprotocol/ext-apps/server';
import {z} from 'zod';
import {editorActions,editorActionUrl} from '../public/editor-actions.js';
import {detectOnsets,estimateTempo} from '../public/audio-analysis.js';
import {findSilences} from '../public/silence.js';
import {bakeCube,parseCube,defaultColorGrade} from '../public/color.js';
import {loadProject} from '../mcp/project-ops.js';
import {motionStyles,soundStyles,soundCategories,planReel} from '../public/motion.js';
import {editLooks,frameLooks,frameTransitions} from '../public/autocut.js';
import {captionStyles,captionDesigns} from '../public/tracking.js';
import {layerTypes,layerBands,enterPresets,exitPresets,shapeKinds,fxKinds,deviceFrames} from '../public/layers.js';
import {transitionKinds} from '../public/transitions.js';
import {maskShapes} from '../public/masks.js';
import {textPresets} from '../public/kinetic.js';
import {clipEffectCatalog,colorGradeCatalog,normalizePresetSelection,presetHandoffUrl} from '../public/preset-handoff.js';
import {registerProjectTools,editorCatalog,projectUri,skillCatalog} from '../mcp/project-tools.js';
import {registerStudioTools} from '../mcp/studio-tools.js';
import {projectWidgetHtml} from '../mcp/project-widget-html.js';
import {motionTemplateCatalog} from '../mcp/motion-templates.js';
import {presetGalleryCss} from '../mcp/preset-gallery-css.js';

const siteUrl=(process.env.MCP_PUBLIC_SITE_URL||'https://stylemyvideo.vercel.app').replace(/\/$/,'');
const resourceUri='ui://style-my-video/edit-builder-v2.html';
// The host chooses its sandbox origin; this is our public app/navigation domain.
const appDomain=new URL(siteUrl).origin;
const pairs=values=>values.map(item=>Array.isArray(item)?({id:item[0],name:item[1]}):({id:item.id,name:item.name}));
const styles={
  automaticEdits:pairs(editLooks),
  motionTemplates:motionTemplateCatalog,
  skills:skillCatalog,
  motionGraphics:pairs(motionStyles),
  soundEffects:pairs(soundStyles),soundCategories,clipEffects:clipEffectCatalog,colorGrades:colorGradeCatalog,editor:editorCatalog,
  frameDesigns:pairs(frameLooks),
  frameTransitions:pairs(frameTransitions),
  captions:{animations:pairs(captionStyles),designs:pairs(captionDesigns),textPresets:pairs(textPresets)},
  transitions:pairs(transitionKinds),masks:pairs(maskShapes),
  layers:{types:pairs(layerTypes),bands:pairs(layerBands),entryAnimations:pairs(enterPresets),exitAnimations:pairs(exitPresets),shapes:pairs(shapeKinds),overlays:pairs(fxKinds),deviceFrames:pairs(deviceFrames)},
};
const styleIds=[...new Set([...editLooks,...motionStyles,...frameLooks].map(([id])=>id))];
const captionDesignIds=captionDesigns.map(([id])=>id);
const captionAnimationIds=captionStyles.map(([id])=>id);
const widgetHtml=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Style My Video · Edit builder</title><style>
:root{color-scheme:dark;font:14px/1.45 ui-sans-serif,system-ui,sans-serif;color:var(--color-text-primary,#f4f4f5);background:var(--color-background-secondary,#141518)}*{box-sizing:border-box}body{margin:0;padding:16px;background:transparent}.card{max-width:900px;margin:auto;border:1px solid var(--color-border-primary,#33363d);border-radius:18px;overflow:hidden;background:var(--color-background-primary,#181a1e)}header{padding:20px 22px;border-bottom:1px solid var(--color-border-primary,#33363d);display:flex;align-items:center;gap:12px}.logo{width:35px;height:35px;border-radius:11px;background:#dfff61;color:#141610;display:grid;place-items:center;font-weight:900;font-size:21px}h1{font-size:18px;margin:0;letter-spacing:-.04em}header p{margin:2px 0 0;color:var(--color-text-secondary,#a6a7b0);font-size:12px}.body{padding:20px 22px;display:grid;grid-template-columns:1fr 1fr;gap:20px}.field{display:grid;gap:6px;margin-bottom:12px}.field label{font-size:11px;color:var(--color-text-secondary,#b6b8c2);font-weight:700}select,input{width:100%;padding:10px;border:1px solid var(--color-border-primary,#383b43);border-radius:9px;color:inherit;background:var(--color-background-secondary,#141518)}.toggles{display:grid;gap:9px;margin:5px 0 14px}.toggle{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--color-text-secondary,#c4c5cd)}.toggle input{width:auto;accent-color:#dfff61}.preview{border:1px solid var(--color-border-primary,#33363d);border-radius:14px;padding:16px;background:linear-gradient(140deg,#20242b,#15171b);min-height:190px}.preview .tag{font:10px ui-monospace,monospace;letter-spacing:.08em;color:#dfff61}.preview h2{font-size:22px;line-height:1.05;letter-spacing:-.05em;margin:12px 0 8px}.preview p{color:var(--color-text-secondary,#b2b4bd);font-size:12px}.result{max-height:220px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:10px/1.5 ui-monospace,monospace;color:#dfe3d4}.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}button,a.button{border:0;border-radius:9px;padding:10px 13px;font-weight:800;cursor:pointer;text-decoration:none;font-size:12px}.primary{background:#dfff61;color:#10130b}.secondary{background:#30323a;color:inherit}.status{min-height:18px;color:var(--color-text-secondary,#a6a7b0);font-size:11px;margin-top:8px}@media(max-width:650px){body{padding:8px}.body{grid-template-columns:1fr;padding:14px}header{padding:14px}}
${presetGalleryCss}</style></head><body><main class="card"><header><span class="logo">◈</span><div><h1>Style My Video edit builder</h1><p>Choose an editing direction and build an importable plan.</p></div></header><section class="body"><div><div class="field"><label for="format">Format</label><select id="format"><option value="reels">9:16 · Instagram Reels</option><option value="shorts">9:16 · YouTube Shorts</option><option value="tiktok">9:16 · TikTok</option><option value="youtube">16:9 · YouTube / landscape</option><option value="square">1:1 · Square</option></select></div><div class="field"><label for="style">Editing style</label><select id="style"></select></div><div class="field"><label for="design">Subtitle design</label><select id="design"></select></div><div class="field"><label for="animation">Subtitle animation</label><select id="animation"></select></div><details class="preset-section" open><summary>Animated clip effects</summary><div id="effect-gallery"></div><div class="field"><label for="effect-text">Effect text (optional)</label><input id="effect-text" maxlength="140"></div><div class="field"><label for="effect-start">Start on clip (seconds)</label><input id="effect-start" type="number" min="0" max="3600" step=".05" placeholder="0"></div><div class="field"><label for="effect-duration">Duration (seconds)</label><input id="effect-duration" type="number" min="0" max="3600" step=".05" placeholder="Until clip ends"></div><div class="field" id="word-field" hidden><label for="effect-word">Blackout trigger word (timed captions)</label><input id="effect-word" maxlength="64"></div></details><details class="preset-section"><summary>Cinematic color grades</summary><div id="grade-gallery"></div></details><div class="toggles"><label class="toggle"><input id="tracking" type="checkbox" checked> Follow the selected person's head</label><label class="toggle"><input id="isolation" type="checkbox"> Separate person onto a foreground layer</label><label class="toggle"><input id="sfx" type="checkbox" checked> Add beat and word-hit sound cues</label></div><button id="build" class="primary" type="button" disabled>Build edit recipe</button><p class="status" id="status" role="status">Connecting to the editing tools…</p></div><div class="preview"><span class="tag">STYLE MY VIDEO · MCP APP</span><h2 id="preview-title">A clear edit plan for your footage</h2><p>Animated examples are rendered from a demo scene. Choose a preset, build the recipe, and open the editor to apply it to your footage.</p><pre class="result" id="result">The project file stays in your browser. This connector only returns editing instructions and a recipe.</pre><div class="actions"><a class="button secondary" id="open" href="${siteUrl}/studio.html" target="_blank" rel="noopener noreferrer">Open video editor</a></div></div></section></main><script type="module" src="${siteUrl}/mcp-widget.js?v=3"></script></body></html>`;

function registerTools(server){
  for(const uri of [resourceUri,'ui://style-my-video/edit-builder.html'])registerAppResource(server,uri===resourceUri?'Style My Video edit builder':'Style My Video edit builder (legacy)',uri,{description:'Interactive style and edit recipe builder.'},async()=>({contents:[{
    uri,mimeType:RESOURCE_MIME_TYPE,text:widgetHtml,
    _meta:{ui:{domain:appDomain,prefersBorder:true,csp:{resourceDomains:[appDomain],connectDomains:[appDomain],frameDomains:[],baseUriDomains:[]}},
      "openai/ui":{availableDisplayModes:["inline","fullscreen"],preferredDisplayMode:"fullscreen"},
      "openai/widgetDomain":appDomain,"openai/widgetCSP":{resource_domains:[appDomain],connect_domains:[appDomain],redirect_domains:[appDomain]}},
  }]}));

  registerAppResource(server,'Style My Video project studio',projectUri,{description:'Shows the edited project timeline and lets the user keep editing it.'},async()=>({contents:[{
    uri:projectUri,mimeType:RESOURCE_MIME_TYPE,text:projectWidgetHtml(siteUrl),
    _meta:{ui:{domain:appDomain,prefersBorder:true,csp:{resourceDomains:[appDomain],connectDomains:[appDomain],frameDomains:[],baseUriDomains:[]}}, "openai/ui":{availableDisplayModes:["inline","fullscreen"],preferredDisplayMode:"fullscreen"},"openai/widgetDomain":appDomain,"openai/widgetCSP":{resource_domains:[appDomain],connect_domains:[appDomain],redirect_domains:[appDomain]}},
  }]}));
  registerProjectTools(server);
  registerStudioTools(server,siteUrl,appDomain);

  const resultOf=data=>({content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data});
  const readOnly={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
  server.registerTool('open_editor_action',{_meta:{ui:{visibility:['model','app']},'openai/widgetAccessible':true},title:'Open a device editing action',description:'Prepare a link to a local-media operation. Media, AI generation, transcription, tracking, real scopes and rendering remain on the editor device. No operation starts automatically.',inputSchema:z.object({action:z.enum(Object.keys(editorActions))}),annotations:readOnly},async({action})=>resultOf({format:'style-my-video-device-action',action,...editorActions[action],url:editorActionUrl(siteUrl,action)}));
  for(const [action,entry] of Object.entries(editorActions)){
    server.registerTool('device_'+action,{title:entry.label,description:entry.detail+' Opens the matching local editor control without starting the operation.',inputSchema:z.object({}),annotations:readOnly,_meta:{ui:{visibility:['model','app']},'openai/widgetAccessible':true}},async()=>resultOf({format:'style-my-video-device-action',action,...entry,url:editorActionUrl(siteUrl,action)}));
  }
  server.registerTool('analyze_audio_samples',{_meta:{ui:{visibility:['model','app']},'openai/widgetAccessible':true},title:'Analyze supplied audio samples',description:'Compute beat onsets, estimated tempo and silent source-time ranges from supplied mono PCM samples. No media is fetched. Apply results using edit_audio.',inputSchema:z.object({assetId:z.string(),samples:z.array(z.number().min(-1).max(1)).min(1).max(1000000),sampleRate:z.number().int().min(8000).max(192000),threshold:z.number().min(-60).max(-20).default(-38),minSilence:z.number().min(.2).max(2).default(.45),padding:z.number().min(0).max(.3).default(.08)}),annotations:readOnly},async(args)=>{
    const pcm=Float32Array.from(args.samples),onsets=detectOnsets(pcm,args.sampleRate);
    return resultOf({format:'style-my-video-audio-analysis',assetId:args.assetId,onsets,tempo:estimateTempo(onsets),silences:findSilences(pcm,args.sampleRate,args).map(range=>({assetId:args.assetId,...range}))});
  });
  server.registerTool('export_grade_lut',{_meta:{ui:{visibility:['model','app']},'openai/widgetAccessible':true},title:'Bake a color grade to 3D LUT',description:'Export a selected project clip’s grade as a .cube LUT. If the grade uses a custom LUT, supply its cube text; no device files are accessed.',inputSchema:z.object({project:z.union([z.string(),z.record(z.string(),z.unknown())]),clipId:z.string(),cubeText:z.string().max(8000000).optional(),size:z.union([z.literal(17),z.literal(33)]).default(17)}),annotations:readOnly},async(args)=>{
    try{const project=loadProject(args.project),clip=project.clips.find(item=>item.id===args.clipId);if(!clip)throw Error('Select a valid clip.');
      if(clip.grade?.lutId&&!args.cubeText)throw Error('The clip uses a local LUT; supply the original cube text.');
      return resultOf({format:'style-my-video-lut',filename:'style-my-video-look.cube',cube:bakeCube({...defaultColorGrade(),...clip.grade},args.cubeText?parseCube(args.cubeText):undefined,args.size)});
    }catch(e){return {isError:true,content:[{type:'text',text:e.message}]};}
  });

  // The studio app builds a form for every tool from this list, so each tool and option has UI.
  registerAppTool(server,'describe_tools',{
    title:'Describe Style My Video tools',description:'Returns every Style My Video tool with its input schema. Used by the studio app to build its tool dock.',
    inputSchema:z.object({}),annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
    _meta:{ui:{resourceUri:projectUri,visibility:['app']}},
  },async()=>{
    const response=await handler.fetch(new Request('http://127.0.0.1/api/mcp',{method:'POST',
      headers:{'content-type':'application/json','accept':'application/json, text/event-stream','mcp-protocol-version':'2025-06-18'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}));
    const text=await response.text();
    const line=text.split(/\r?\n/).find(item=>item.startsWith('data: '));
    const list=JSON.parse(line?line.slice(6):text).result.tools.filter(tool=>tool.name!=='describe_tools');
    const result={tools:list.map(({name,title,description,inputSchema})=>({name,title,description,inputSchema}))};
    return{content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result};
  });

  server.registerTool('list_style_catalog',{
    _meta:{ui:{visibility:['model','app']},'openai/widgetAccessible':true},
    title:'List video editing styles',description:'Lists every skill by its /name (list_skills searches them), the motion-engine templates (each with themes, a skill, a style sheet, per-reference instructions and an asset library), and the editing, subtitle, motion graphic, sound, clip effects, cinematic grades, transition, mask and layer options that Style My Video currently supports.',
    inputSchema:z.object({category:z.enum(['all','editor','motionTemplates','skills','automaticEdits','motionGraphics','soundEffects','soundCategories','clipEffects','colorGrades','frameDesigns','frameTransitions','captions','transitions','masks','layers']).default('all')}),
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },async({category})=>{
    const result=category==='all'?styles:{[category]:styles[category]};
    return{content:[{type:'text',text:JSON.stringify(result,null,2)}],structuredContent:result};
  });

  server.registerTool('get_editor_guide',{_meta:{ui:{visibility:['model','app']},'openai/widgetAccessible':true},
    title:'Get editor capabilities and workflow',description:'Explains the editor workflow, tracking and compositing capabilities, local processing, and current export limits.',
    inputSchema:z.object({}),annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },async()=>{
    const guide={editorUrl:`${siteUrl}/studio.html`,projectFormat:'style-my-video-project v1',presets:{clipEffects:clipEffectCatalog.length,colorGrades:colorGradeCatalog.length,animatedPreviews:true,application:'Use build_edit_recipe for a local preset link, or edit_clip_look to edit a supplied project JSON.'},workflow:['Import clips and audio.','Set the project ratio and apply an automatic edit look.','Add word-timed captions, then choose animation, design, font and position.','Use Layers to isolate a person, follow the head, place text behind the person, and style the background.','Fine-tune clip trims, transitions, effects, keyframes, color grade, LUTs and audio.','Export from the Deliver panel; rendering uses the browser device.'],
      available:{timeline:['split','trim','reorder','duplicate','delete','zoom','ruler seek'],tracking:['face detection','manual face selection','head lock','subtitle follow'],compositing:['person matte','background replace or blur','foreground and background layers','shape and text masks'],color:['exposure','contrast','saturation','temperature','tint','3D LUT import and export'],audio:['SFX cues','gain','pan','fades','ducking','onset detection'],export:['MP4 where browser and codec support it; WebM fallback',"render happens on the user's device"]},
      boundaries:['The connector cannot see or edit a local project file until the user opens and imports it.','The MCP tools return recipes or updated project JSON and never change your open project or upload media.','Local creative assets stay on the editor host machine unless that host publishes a licensed catalog.']};
    return{content:[{type:'text',text:JSON.stringify(guide,null,2)}],structuredContent:guide};
  });

  registerAppTool(server,'build_edit_recipe',{
    title:'StyleMyVideo edit builder',description:'Opens the interactive StyleMyVideo MCP edit builder beside the chat and creates an edit recipe. Use when the user asks to open the StyleMyVideo UI or build an editing recipe. It does not access media or modify projects.',
    inputSchema:z.object({
      platform:z.enum(['reels','shorts','tiktok','youtube','square']).default('reels'),
      style:z.enum(styleIds).default('stack'),
      subtitleDesign:z.enum(captionDesignIds).default('creator'),
      subtitleAnimation:z.enum(captionAnimationIds).default('karaoke'),
      followHead:z.boolean().default(true),separatePerson:z.boolean().default(false),addSoundCues:z.boolean().default(true),
      visualDirection:z.string().trim().max(300).default(''),
      clipEffect:z.enum(['none',...clipEffectCatalog.map(item=>item.id)]).default('none'),
      colorGrade:z.enum(['none',...colorGradeCatalog.map(item=>item.id)]).default('none'),
      effectText:z.string().max(140).optional(),effectStart:z.number().min(0).max(3600).optional(),
      effectDuration:z.number().min(0).max(3600).optional(),effectWord:z.string().max(64).optional(),

    }),
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
    _meta:{ui:{resourceUri,visibility:['model','app']},
      'openai/ui':{entrypoints:[{type:'thread'}]},
      'openai/outputTemplate':resourceUri,'openai/widgetAccessible':true,
      'openai/toolInvocation/invoking':'Opening StyleMyVideo…','openai/toolInvocation/invoked':'StyleMyVideo edit builder ready'},
  },async(args)=>{
    const ratios={reels:'9:16',shorts:'9:16',tiktok:'9:16',youtube:'16:9',square:'1:1'};
    const lookup=(items,id)=>items.find(([key])=>key===id)?.[1]||id;
    let presets;
    try{presets=normalizePresetSelection(args);}catch(error){return {isError:true,content:[{type:'text',text:error.message}]};}
    const editorUrl=`${siteUrl}/studio.html`;
    const recipe={format:'style-my-video-edit-recipe',version:1,projectFormat:'style-my-video-project v1',editorUrl:`${siteUrl}/studio.html`,
      platform:args.platform,aspectRatio:ratios[args.platform],
      style:{id:args.style,name:lookup([...editLooks,...motionStyles,...frameLooks],args.style)},
      subtitles:{design:args.subtitleDesign,designName:lookup(captionDesigns,args.subtitleDesign),animation:args.subtitleAnimation,animationName:lookup(captionStyles,args.subtitleAnimation),placement:args.followHead?'follow selected face; offset above or below':'fixed position inside platform safe zones'},
      subject:{followHead:args.followHead,separateForegroundLayer:args.separatePerson,manualReselectAvailable:true},
      sound:{addCues:args.addSoundCues,rule:'Place short hits on emphasized words and start whooshes just before major cuts; keep voice clear.'},
      visualDirection:args.visualDirection||null,
      presets,clipEffect:clipEffectCatalog.find(item=>item.id===presets.clipEffect)||null,
      colorGrade:colorGradeCatalog.find(item=>item.id===presets.colorGrade)||null,
      presetEditorUrl:presetHandoffUrl(editorUrl,presets),
      workflow:['Import the source clips in Style My Video.','Open Auto edit and apply the selected style.','Open Layers, select the subject to track, then enable head lock and subtitle following.','Enable person separation only when the footage supports a clean matte.','Choose the effect and cinematic look in the animated galleries, then open the preset link and select a clip to apply them.','Review caption placement and key moments before exporting.'],
      constraints:['This is a recipe, not a rendered video.','Head tracking and person separation depend on footage quality and need review.','The MCP tool does not read local media or write to the editor project.']};
    return{content:[{type:'text',text:JSON.stringify(recipe,null,2)}],structuredContent:recipe};
  });
  server.registerTool('build_reel_from_script',{
    title:'Build a word-synced reel plan from a script',
    description:'Turns narration text you already researched and wrote into a timed, styled motion-graphics plan using this editor’s own catalog: one beat per sentence or phrase, each given a motion style and paced from its word count, plus matching sound cues and a subtitle design/animation. This tool does not do research, does not write the script, and does not call a text-to-speech provider or generate images — bring your own narration text; the returned "voiceover" field explains how to add real audio and get exact word timing afterward.',
    inputSchema:z.object({
      script:z.string().trim().min(1).max(4000),
      platform:z.enum(['reels','shorts','tiktok','youtube','square']).default('reels'),
      wordsPerSecond:z.number().min(1).max(4).default(2.5),
      addSoundCues:z.boolean().default(true),
      subtitleDesign:z.enum(captionDesignIds).default('creator'),
      subtitleAnimation:z.enum(captionAnimationIds).default('karaoke'),
    }),
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
  },async(args)=>{
    const plan=planReel(args.script,args);
    return{content:[{type:'text',text:JSON.stringify(plan,null,2)}],structuredContent:plan};
  });
}

const handler=createMcpHandler(()=>{
  const server=new McpServer({name:'Style My Video',version:'1.1.0'});
  registerTools(server);return server;
});
export default handler;
