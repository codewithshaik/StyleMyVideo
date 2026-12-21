// MCP tools that edit a Style My Video project file, one tool per editor panel.
// Every tool is a pure function of its input: it never reads media, uploads anything
// or touches the user's open editor. It returns the edited project, which the user
// opens in the editor (Graphics → Open project file) or loads with styleMyVideo.loadProject().
import {registerAppTool} from '@modelcontextprotocol/ext-apps/server';
import {z} from 'zod';
import {createDemoProject} from '../public/demo-project.js';
import {editorActions} from '../public/editor-actions.js';
import {motionStyles, soundStyles} from '../public/motion.js';
import {editLooks, frameLooks, frameTransitions} from '../public/autocut.js';
import {captionStyles} from '../public/tracking.js';
import {layerTypes, layerBands, enterPresets, exitPresets, shapeKinds, fxKinds, deviceFrames, hudStyles, layoutKinds} from '../public/layers.js';
import {transitionKinds} from '../public/transitions.js';
import {maskShapes} from '../public/masks.js';
import {textPresets, wordAnimations, revealModes, decorations, textPaths} from '../public/kinetic.js';
import {effects as clipEffects} from '../public/effects.js';
import {clipLooks} from '../public/clipfx.js';
import {filmGrades} from '../public/color.js';
import {safeZoneOptions} from '../public/safezones.js';
import {fontOptions} from '../public/fonts.js';
import {easingNames} from '../public/keyframes.js';
import {builtInTemplates} from '../public/templates.js';
import {buildFromPrompt, enginePresets} from './prompt-video.js';
import {motionTemplates, templateJob, motionTemplateDocs, motionTemplateCatalog} from './motion-templates.js';
import {manifestFromProject, renderWithEngine, mergeEngineCheck, findEngine} from './motion-engine.js';
import {qaLoop, reportText, checks as qaChecks} from './qa.js';
import {buildSkillCatalog, findSkill, searchSkills, addEngineSkill, removeEngineSkill, engineEffects} from './skills.js';
import {newProject, loadProject, projectFile, summarize, editTimeline, editClipLook, editPerson, editText, editLayers, editAudio, applyStyle, editSettings, gradePresets, quickLooks} from './project-ops.js';

const ids = list => list.map(item => Array.isArray(item) ? item[0] : item.id);
const oneOf = list => z.enum(ids(list));
const color = z.string().regex(/^#[0-9a-f]{3,8}$/i, 'Use a hex colour like #ffd84a');
const seconds = z.number().min(0).max(3600);
const anyObject = z.record(z.string(), z.unknown());
const projectInput = z.union([z.string(), anyObject]).describe('The project: the contents of a .smv.json file, the object from styleMyVideo.getProject() in the editor, or the "project" returned by the previous Style My Video tool call.');
const clipTarget = z.string().optional().describe('Clip id from inspect_project, or "all" for every clip. Defaults to all clips.');

export const projectUri = 'ui://style-my-video/project-studio.html';
export const editorCatalog = {
  deviceActions:editorActions,templates:builtInTemplates.map(({id, name, description}) => ({id, name, description})),
  quickLooks:Object.keys(quickLooks), gradePresets:Object.keys(gradePresets),
  clipLooks:clipLooks.map(([id, name]) => ({id, name})),
  layouts:layoutKinds.map(([id, name]) => ({id, name})), hudStyles:hudStyles.map(([id, name]) => ({id, name})),
  textPresets:textPresets.map(({id, name}) => ({id, name})),
  textStyle:{wordAnimations:ids(wordAnimations), reveal:ids(revealModes), decorations:ids(decorations), paths:ids(textPaths)},
  fonts:ids(fontOptions()), easings:easingNames, safeZones:ids(safeZoneOptions),
  master:['natural', 'punchy', 'hot', 'off'], speeds:[.25, .5, .75, 1, 1.25, 1.5, 2, 3, 4],
};

const transitionInput = z.object({type:oneOf(transitionKinds), duration:z.number().min(.04).max(3).optional()});
const maskInput = z.object({shape:oneOf(maskShapes).optional(), w:z.number().min(.05).max(2).optional(), h:z.number().min(.05).max(2).optional(),
  x:z.number().optional(), y:z.number().optional(), reveal:z.number().min(0).max(10).optional(), background:color.optional(), text:z.string().max(40).optional(), invert:z.boolean().optional(), feather:z.number().min(0).max(1).optional()});
const transformInput = z.object({scale:z.number().optional(), x:z.number().optional(), y:z.number().optional(), rotation:z.number().optional(), opacity:z.number().min(0).max(1).optional(),
  blend:z.enum(['source-over', 'screen', 'multiply', 'overlay', 'lighter']).optional()});
const gradeInput = z.object({exposure:z.number().min(-4).max(4).optional(), contrast:z.number().min(0).max(2).optional(), pivot:z.number().min(.1).max(.9).optional(),
  saturation:z.number().min(0).max(2).optional(), vibrance:z.number().min(-1).max(1).optional(), hue:z.number().min(-180).max(180).optional(),
  temperature:z.number().min(-1).max(1).optional(), tint:z.number().min(-1).max(1).optional(),
  lift:z.number().min(-.2).max(.2).optional(), gamma:z.number().min(.5).max(2).optional(), gain:z.number().min(.5).max(1.5).optional(),
  liftColor:color.optional(), gammaColor:color.optional(), gainColor:color.optional(),
  liftTint:z.number().min(0).max(1).optional(), gammaTint:z.number().min(0).max(1).optional(), gainTint:z.number().min(0).max(1).optional(), lutAmount:z.number().min(0).max(1).optional()});
const textStyleInput = z.object({font:z.string().optional(), size:z.number().min(.01).max(.4).optional(), weight:z.number().min(100).max(900).optional(),
  color:color.optional(), accentColor:color.optional(), italic:z.boolean().optional(), uppercase:z.boolean().optional(),
  animation:oneOf(wordAnimations).optional(), wordDuration:z.number().min(.02).max(2).optional(), groupSize:z.number().int().min(1).max(30).optional(),
  reveal:oneOf(revealModes).optional(), decoration:oneOf(decorations).optional(), decorationColor:color.optional(),
  accentFont:z.string().optional(), accentScale:z.number().min(.5).max(3).optional(), accentItalic:z.boolean().optional(), autoEmphasis:z.boolean().optional(),
  path:oneOf(textPaths).optional(), bend:z.number().min(0).max(1.5).optional(), strokeWidth:z.number().min(0).max(.4).optional(), stroke:color.optional(),
  shadowBlur:z.number().min(0).max(2).optional(), shadow:z.string().optional(), background:z.string().optional(), maxWidth:z.number().min(.1).max(1).optional(),
  letterSpacing:z.number().min(-.1).max(.5).optional(), cursor:z.boolean().optional(), y:z.number().min(.05).max(.95).optional()}).describe('Kinetic text style fields; sizes are fractions of the frame.');
const wordsInput = z.array(z.object({text:z.string(), start:z.number().min(0)})).describe('Words with start times in seconds from the caption start.');

const tools = [
  ['create_project', 'Create a new video project',
    'Starts an empty Style My Video project (name, aspect ratio, safe zones). Add media to it with edit_timeline add_media. Use this when the user has no project yet; otherwise pass their project to the edit tools.',
    {name:z.string().max(80).default('Untitled project'), ratio:z.enum(['9:16', '16:9', '1:1']).default('9:16'), safeZone:oneOf(safeZoneOptions).optional()},
    (project, args) => { editSettings(project, args); return `Created "${project.name}" (${project.ratio}).`; }, true],
  ['create_sample_project','Open sample talking-head project','Create a fresh, muted sample project with sample captions, background removal and head tracking.',{},project=>{Object.assign(project,createDemoProject());return 'Sample project ready.'},true],
  ['inspect_project', 'Inspect a video project',
    'Lists the project timeline with every id: clips, titles and captions, graphic layers, sound cues and media, plus project settings. Call it to find the ids the other tools need.',
    {}, () => 'Project summary below.'],
  ['edit_timeline', 'Edit the timeline (clips)',
    'Timeline panel: add_media (video, image or audio by the editor asset id), split, set_duration / trim_end, set_source_in / trim_start, move (reorder), duplicate, remove (ripple delete), set_speed, freeze, mute. Clips sit on one magnetic track, so later clips ripple.',
    {action:z.enum(['add_media', 'split', 'set_duration', 'trim_end', 'set_source_in', 'trim_start', 'move', 'duplicate', 'remove', 'set_speed', 'freeze', 'mute']),
      clipId:z.string().optional(), assetId:z.string().optional().describe('add_media: the media id from styleMyVideo.assets() in the editor.'), assetName:z.string().optional(),
      kind:z.enum(['video', 'image', 'audio']).optional(), duration:z.number().min(.1).max(3600).optional().describe('add_media: media length in seconds.'),
      sourceIn:seconds.optional(), at:seconds.optional().describe('add_media: timeline time to insert at (default end). split: timeline time to cut at.'),
      length:z.number().min(.1).max(3600).optional(), delta:z.number().optional(), offset:seconds.optional(), index:z.number().int().min(0).optional(),
      speed:z.number().optional(), enabled:z.boolean().optional()},
    (project, args) => editTimeline(project, args)],
  ['edit_clip_look', 'Style clips: effects, looks, transitions, masks, transform, colour',
    'Clip effects, stackable looks, transition into the clip, shape mask, composite transform and keyframes, colour grade (presets or every primary / lift-gamma-gain control), and frame design. Applies to one clip or all.',
    {clipId:clipTarget, effect:z.enum(['', ...ids(clipEffects)]).optional(), effectText:z.string().max(140).optional(), effectBackground:z.string().optional(),effectStart:seconds.optional(),effectDuration:seconds.optional(),effectWord:z.string().max(64).optional(),
      looks:z.array(z.object({id:oneOf(clipLooks), amount:z.number().min(0).max(1).optional(), color:color.optional(), color2:color.optional()})).optional().describe('Replaces the clip\'s stackable looks; [] removes them.'),
      stackLook:z.object({id:oneOf(clipLooks),enabled:z.boolean().optional(),amount:z.number().min(0).max(1).optional(),color:color.optional(),color2:color.optional()}).optional().describe('Toggle or update one look without replacing the rest.'),
      lutId:z.string().optional().describe('Existing local LUT ID; empty removes LUT.'),lutName:z.string().optional(),
      transition:transitionInput.optional(), mask:maskInput.optional(), transform:transformInput.optional(),
      transformKeyframe:transformInput.extend({time:seconds, ease:z.enum(easingNames).optional()}).optional(), clearTransformKeyframes:z.boolean().optional(),
      gradePreset:z.enum(Object.keys(gradePresets)).optional(), grade:gradeInput.optional(), resetGrade:z.boolean().optional(),
      frameStyle:z.enum(['', ...ids(frameLooks)]).optional(), frameBackground:z.string().optional()},
    (project, args) => editClipLook(project, args)],
  ['edit_person_tracking', 'Person, background and head tracking',
    'Layers / person panel: isolate the person, background replacement (blur, grey, studio, black, cream, colour or an image asset), circle or text behind the person, silhouette, matte transition, head tracking (lock video, follow subtitles, or both), lock zoom, subtitle position and animation, halo settings.',
    {clipId:clipTarget, isolatePerson:z.boolean().optional(), circleBehindPerson:z.boolean().optional(), textBehindPerson:z.boolean().optional(),
      background:z.string().optional().describe('original, blur, grey, studio, black, cream, color, or an image asset id.'), backgroundColor:color.optional(), backgroundBlur:z.number().min(.005).max(.08).optional(),
      silhouette:z.boolean().optional(), silhouetteColor:color.optional(), matteTransition:z.enum(['fade', 'cut']).optional(), matteTransitionLength:z.number().min(.08).max(1).optional(),
      headTracking:z.enum(['off', 'camera', 'captions', 'both']).optional(), lockZoom:z.number().min(1).max(2.5).optional(),
      headAnchor:z.object({x:z.number().min(0).max(1), y:z.number().min(0).max(1)}).optional(),
      subtitlePosition:z.enum(['below', 'above']).optional(), subtitleAnimation:oneOf(captionStyles).optional(),
      halo:z.object({scale:z.number().min(.65).max(1.3).optional(), opacity:z.number().min(.2).max(1).optional(), offset:z.number().min(-.35).max(.35).optional()}).optional()},
    (project, args) => editPerson(project, args)],
  ['edit_text_and_captions', 'Titles, motion text, frame cards and captions',
    'Titles panel: add_title, add_motion_text, add_frame_card, add_captions (timed cues with optional word timings), captions_from_text, import_srt, set_word_timing, update, remove, clear_captions, and set_subtitle_style (one style for every caption: a text preset, "classic", or individual style fields).',
    {action:z.enum(['add_title', 'add_motion_text', 'add_frame_card', 'add_captions', 'captions_from_text', 'import_srt', 'set_word_timing', 'update', 'remove', 'clear_captions', 'set_subtitle_style']),
      titleId:z.string().optional(), text:z.string().max(4000).optional(), start:seconds.optional(), length:z.number().min(.05).max(3600).optional(), color:color.optional(),
      motion:oneOf(motionStyles).optional(), frame:oneOf(frameLooks).optional(), frameTransition:oneOf(frameTransitions).optional(), captionStyle:z.enum(['', ...ids(captionStyles)]).optional(),
      captions:z.array(z.object({text:z.string(), start:seconds, length:z.number().min(.05), words:wordsInput.optional(), color:color.optional()})).max(2000).optional(),
      words:wordsInput.optional(), srt:z.string().max(1_000_000).optional(), wordsPerSecond:z.number().min(.5).max(6).optional(), wordsPerCaption:z.number().int().min(1).max(8).optional(),
      replaceExisting:z.boolean().optional(), preset:z.enum(['classic', ...ids(textPresets)]).optional(), style:textStyleInput.optional(), removeOwnStyle:z.boolean().optional()},
    (project, args) => editText(project, args)],
  ['edit_layers', 'Graphic layers',
    'Graphics panel: add a layer (text, shape, image, video picture-in-picture, tracking HUD, list, social card, outro, full-frame fx), add_quick_look (the editor\'s one-click looks), update any property (placement band, transform, mask, entry/exit animation, follow face, blend, type-specific fields), keyframe x/y/scale/rotation/opacity/blur, duplicate or remove.',
    {action:z.enum(['add', 'add_quick_look', 'update', 'keyframe', 'clear_keyframes', 'duplicate', 'remove']),
      layerId:z.string().optional(), type:oneOf(layerTypes).optional(), quickLook:z.enum(Object.keys(quickLooks)).optional(), textPreset:oneOf(textPresets).optional(),
      start:seconds.optional(), length:z.number().min(.05).max(3600).optional(), time:seconds.optional().describe('keyframe: seconds from the layer start.'), ease:z.enum(easingNames).optional(),
      props:anyObject.optional().describe(`Layer fields. Common: name, text, x, y (0–1), scale, rotation, opacity, blur, z (${ids(layerBands).join('/')}), attach (face/none), blend, enter/exit {preset, duration, ease} (enter: ${ids(enterPresets).join(', ')}; exit: ${ids(exitPresets).join(', ')}), mask {shape,w,h,x,y}. text: style {…}. shape: shape (${ids(shapeKinds).join(', ')}), w, h, fill, stroke, strokeWidth, points, radius. image/video: asset, frame (${ids(deviceFrames).join(', ')}), w, h, radius, shadow, border, borderColor, greyscale, offset, loop. hud: style (${ids(hudStyles).join(', ')}), color, size, readout, label. list: items (| separated), step, columns, color, highlightColor, font, size. card: displayName, handle, comment, avatar, accent. outro: handle, cta, logo, dim, colors. fx: fx (${ids(fxKinds).join(', ')}), amount, color.`)},
    (project, args) => editLayers(project, args)],
  ['edit_audio', 'Sound effects, mix and beat sync',
    'Audio panel: add_sfx, update_sound (gain, pan, fades, ducking under speech, mute), remove_sound, clip_audio (volume, pan, mute for clips), set_master loudness, outro_sting, silence_settings, beat sync (set_onsets, snap_to_onsets, sfx_on_onsets, flash_on_onsets, clear_onsets) and picture sync: sync_sounds moves every sound so it is HEARD on the frame of the caption, title, effect or cut it belongs to; sfx_on_captions puts a tap on every caption as it lands. add_sfx start is when the sound is heard (its attack, or a whoosh\'s peak); pass anchorId (a caption, title, layer or clip id) to tie it to that item.',
    {action:z.enum(['add_sfx', 'update_sound', 'remove_sound', 'clip_audio', 'set_master', 'outro_sting', 'set_onsets', 'snap_to_onsets', 'sfx_on_onsets', 'flash_on_onsets', 'clear_onsets', 'silence_settings','cut_silences', 'sync_sounds', 'sfx_on_captions']),
      soundId:z.string().optional(), anchorId:z.string().optional(), word:z.number().int().min(0).optional(), clipId:clipTarget, sound:oneOf(soundStyles).optional(), start:seconds.optional(), length:z.number().min(.05).optional(),
      gain:z.number().min(0).max(1).optional(), volume:z.number().min(0).max(2).optional(), pan:z.number().min(-1).max(1).optional(), fadeIn:z.number().min(0).max(5).optional(), fadeOut:z.number().min(0).max(5).optional(),
      duck:z.boolean().optional(), duckLevel:z.number().min(0).max(1).optional(), muted:z.boolean().optional(), master:z.enum(['natural', 'punchy', 'hot', 'off']).optional(),
      onsets:z.array(seconds).max(5000).optional(), tempo:z.number().optional(), window:z.number().min(.02).max(1).optional(),
      silences:z.array(z.object({assetId:z.string(),start:seconds,end:seconds})).max(5000).optional(),
      threshold:z.number().min(-60).max(-20).optional(), minSilence:z.number().min(.2).max(2).optional(), padding:z.number().min(0).max(.3).optional()},
    (project, args) => editAudio(project, args)],
  ['apply_project_style', 'One-click styles: auto edit, templates, brand, layout',
    'Automatic edit looks, one-click style templates, brand kit (handle, name, accent, font, logo), frame layout (before/after, split, phone, card stack), the interview motion pack, and laying a written script out as motion beats.',
    {action:z.enum(['auto_edit', 'template', 'brand', 'layout', 'interview_motion', 'reel_from_script']),
      look:oneOf(editLooks).optional(), tracking:z.boolean().optional(), sounds:z.boolean().optional(), variation:z.boolean().optional(),
      templateId:z.enum(builtInTemplates.map(item => item.id)).optional(),
      brand:z.object({handle:z.string().optional(), displayName:z.string().optional(), primary:color.optional(), accent:color.optional(), font:z.string().optional(), logo:z.string().optional()}).optional(),
      layout:z.object({type:oneOf(layoutKinds), rawLabel:z.string().optional(), editLabel:z.string().optional(), title:z.string().optional(), subtitle:z.string().optional(), ctaSmall:z.string().optional(), cta:z.string().optional(), watermark:z.string().optional(),
        background:color.optional(), background2:color.optional(), textColor:color.optional(), editTabColor:color.optional(), rawTabColor:color.optional(), tilt:z.number().min(-30).max(30).optional()}).optional(),
      referenceCopy:z.boolean().optional(), script:z.string().max(4000).optional(), platform:z.enum(['reels', 'shorts', 'tiktok', 'youtube', 'square']).optional(), wordsPerSecond:z.number().min(1).max(4).optional()},
    (project, args) => applyStyle(project, args)],
  ['edit_project_settings', 'Project settings and export settings',
    'Project name, aspect ratio, platform safe zones (and keeping captions out of them), transcription model, and Deliver export settings (container, resolution, frame rate, bitrate, audio).',
    {name:z.string().max(80).optional(), ratio:z.enum(['9:16', '16:9', '1:1']).optional(), safeZone:oneOf(safeZoneOptions).optional(), safeAvoid:z.boolean().optional(),
      whisperModel:z.string().max(40).optional(),
      deliver:z.object({format:z.enum(['mp4', 'webm']).optional(), resolution:z.enum(['timeline', '720', '1080', '2160']).optional(), fps:z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(50), z.literal(60)]).optional(),
        bitrate:z.union([z.literal(3000000), z.literal(6000000), z.literal(12000000), z.literal(24000000), z.literal(50000000)]).optional(), audio:z.boolean().optional(),saveMode:z.enum(['auto','download']).optional()}).optional()},
    (project, args) => editSettings(project, args)],
];

const slug = value => String(value).toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
const actionFamilies={edit_timeline:'timeline',edit_text_and_captions:'text',edit_layers:'layer',edit_audio:'audio',apply_project_style:'style'};
const aliases=[];
function alias(name,title,base,fixed,fields){
 const original=tools.find(item=>item[0]===base), shape=Object.fromEntries(Object.entries(original[3]).filter(([key])=>!Object.hasOwn(fixed,key)&&(!fields||fields.includes(key))));
 aliases.push([name,title,title+'. '+original[2],shape,(project,args)=>original[4](project,{...args,...fixed})]);
}
for(const [base,prefix] of Object.entries(actionFamilies)){
 const original=tools.find(item=>item[0]===base);
 for(const action of original[3].action.options)alias(prefix+'_'+action,action.replaceAll('_',' '),base,{action});
}
for(const item of clipEffects)alias('effect_'+slug(item.id),item.name+' effect','edit_clip_look',{effect:item.id},['clipId','effectText','effectBackground','effectStart','effectDuration','effectWord']);
for(const [id] of filmGrades)alias('grade_'+slug(id),id+' grade','edit_clip_look',{gradePreset:id},['clipId']);
for(const [id,label] of clipLooks){
 aliases.push(['look_'+slug(id),label+' look','Enable, update or disable the '+label+' stackable look.',{clipId:clipTarget,enabled:z.boolean().default(true),amount:z.number().min(0).max(1).optional(),color:color.optional(),color2:color.optional()},(project,args)=>{const {clipId,enabled,amount,color,color2}=args;return editClipLook(project,{clipId,stackLook:{id,enabled,amount,color,color2}})}]);
}
for(const [id,label] of soundStyles)alias('sfx_'+slug(id),label+' sound cue','edit_audio',{action:'add_sfx',sound:id},['start','gain']);
for(const [id,label] of motionStyles)alias('motion_'+slug(id),label+' motion graphic','edit_text_and_captions',{action:'add_motion_text',motion:id},['text','start','length','color']);
for(const item of textPresets)alias('caption_'+slug(item.id),item.name+' subtitle style','edit_text_and_captions',{action:'set_subtitle_style',preset:item.id},['style']);
for(const item of builtInTemplates)alias('template_'+slug(item.id),item.name+' template','apply_project_style',{action:'template',templateId:item.id},[]);
for(const [id,label] of transitionKinds)aliases.push(['transition_'+slug(id),label+' transition','Apply this transition into a clip.',{clipId:clipTarget,duration:z.number().min(.04).max(3).optional()},(project,args)=>editClipLook(project,{clipId:args.clipId,transition:{type:id,duration:args.duration}})]);
for(const id of Object.keys(quickLooks))alias('graphic_'+slug(id),id.replaceAll('-',' ')+' graphic','edit_layers',{action:'add_quick_look',quickLook:id},['start','length','props']);
for(const [id,label] of layerTypes)alias('add_'+slug(id)+'_layer',label+' layer','edit_layers',{action:'add',type:id},['start','length','textPreset','props']);
for(const [key,label] of [['isolatePerson','Isolate person'],['background','Replace background'],['headTracking','Head tracking'],['lockZoom','Head lock zoom'],['subtitleAnimation','Subtitle animation'],['textBehindPerson','Text behind person'],['circleBehindPerson','Circle behind person'],['silhouette','Subject silhouette']]){
 const base=tools.find(item=>item[0]==='edit_person_tracking');aliases.push(['person_'+slug(key.replace(/([a-z])([A-Z])/g,'$1_$2')),label,label+' on selected clips.',Object.fromEntries(Object.entries(base[3]).filter(([key2])=>key2==='clipId'||key2===key||(['backgroundColor','backgroundBlur'].includes(key2)&&key==='background'))),(project,args)=>editPerson(project,args)]);
}
// One tool per engine skill (skill_glass_graph ...): adds it to the project at a time, with its sounds.
const skillShape = {at:seconds.optional().describe('When it starts, in seconds. Defaults to 0.'), duration:z.number().min(.2).max(30).optional(),
  params:anyObject.optional()};
for (const item of engineEffects.filter(effect => effect.group !== 'grade')) {
  aliases.push(['skill_' + slug(item.id), `${item.label} (/${item.id})`, `${item.desc}. Rendered by the motion engine${item.needsSubject ? ' (uses the cut-out speaker)' : ''}; ${item.hits.length ? `sounds: ${item.hits.map(hit => `${hit.role} at ${hit.at}s`).join(', ')}, each on its own frame` : 'silent'}.${item.params ? ` params: ${item.params}.` : ''}`,
    skillShape, (project, args) => addEngineSkill(project, item, args)]);
}
export const granularProjectToolNames=aliases.map(item=>item[0]);
/** The slash-skill catalog: every engine skill and every editor effect, graphic, style, look, transition and sound. */
export const skillCatalog = buildSkillCatalog(aliases);

// list_skills and apply_skill: any skill by its "/name", from the studio's "/" menu or from Claude.
tools.push(['apply_skill', 'Apply a skill by its /name',
  'Applies any skill by name: "/glass-graph", "/tier-list", "/effect-orbit", "/motion-slam", "/caption-neon", "/transition-whip-left", "/sfx-pop" (list_skills lists them). Engine skills are added at `at` for `duration` with their own sound hits and render in the motion engine; editor skills run their editor tool with the other arguments (clipId, text, start, length ...). remove takes the effect skill id from the summary.',
  {skill:z.string().min(1).max(80).describe('The skill: "/glass-graph", "glass graph", "skill_glass_graph" or "effect_orbit".'), at:seconds.optional(), duration:z.number().min(.2).max(30).optional(),
    params:anyObject.optional().describe('Engine skill params (see list_skills), or the editor tool\'s own arguments.'), clipId:clipTarget, text:z.string().max(200).optional(),
    start:seconds.optional(), length:z.number().min(.05).max(3600).optional(), remove:z.string().optional().describe('Remove this effect skill (id or effect name) instead.')},
  (project, args) => {
    if (args.remove) return removeEngineSkill(project, args.remove);
    const skill = findSkill(skillCatalog, args.skill);
    if (!skill) throw new Error(`No skill "${args.skill}". list_skills shows them all.`);
    if (skill.runs === 'engine') return addEngineSkill(project, skill, {at:args.at ?? args.start ?? 0, duration:args.duration ?? args.length, params:{...(args.text ? {text:args.text} : {}), ...(args.params || {})}});
    const tool = aliases.find(item => item[0] === skill.tool);
    const {skill:_, remove:__, at, duration, params, ...rest} = args;
    return tool[4](project, {...(params || {}), ...rest, ...(at !== undefined && rest.start === undefined ? {start:at} : {}), ...(duration !== undefined && rest.length === undefined ? {length:duration} : {}),
      ...(args.text && skill.tool.startsWith('effect_') ? {effectText:args.text} : {})});
  }]);

const mediaInput = z.array(z.object({assetId:z.string().describe('Media id in the editor, or a new id you will import under assetName.'), assetName:z.string().optional(), path:z.string().optional().describe('File path for the motion engine job.'),
  kind:z.enum(['video', 'image', 'audio']).default('video'), duration:z.number().min(.1).max(3600).optional(), speaker:z.string().optional()})).default([]);
const captionsInput = z.array(z.object({text:z.string(), start:seconds, length:z.number().min(.02).max(60), words:z.array(z.object({text:z.string(), start:z.number()})).optional()}));

// One prompt in, a built and checked edit out; and the QA loop on its own.
function registerPromptTools(server) {
  const meta = {ui:{resourceUri:projectUri, visibility:['model', 'app']}, 'openai/outputTemplate':projectUri, 'openai/widgetAccessible':true};
  const respond = (tool, message, project, extra) => {
    const file = projectFile(project), result = {format:'style-my-video-tool-result', tool, message, summary:summarize(project), project:file, ...extra};
    return {content:[{type:'text', text:`${message}\n\n${JSON.stringify({...extra, summary:result.summary})}\n\nProject file (pass as "project" to the next call; the user opens it in the editor):\n${JSON.stringify(file)}`}], structuredContent:result};
  };
  registerAppTool(server, 'make_video_from_prompt', {
    title:'Make a video from one prompt',
    description:'Plans and builds a whole edit from one sentence, then checks every frame and re-edits until clean. Reads style, platform, beat sync, head tracking, text behind the head, floating text, captions, grade, flashes and outro from the prompt. With beat times (onsets, from Detect audio onsets or the motion engine) every cut, text pop, flash and hit sound lands exactly on a beat frame. Returns the project, a step log, a QA report and a motion-engine job (manifest) for the 3D, collage and tracked-text presets. Pass media, script or captions (word timings) when you have them; pass project to restyle an existing edit.',
    inputSchema:z.object({prompt:z.string().min(3).max(2000), project:projectInput.optional(), name:z.string().max(80).optional(), media:mediaInput, script:z.string().max(20000).optional(),
      captions:captionsInput.optional(), onsets:z.array(z.number().min(0)).optional().describe('Beat times in seconds.'), tempo:z.number().min(30).max(300).optional(),
      ratio:z.enum(['9:16', '1:1', '16:9', '4:5']).optional(), platform:z.enum(['reels', 'shorts', 'tiktok', 'youtube']).optional(),
      brand:z.object({name:z.string().optional(), primary:color.optional(), accent:color.optional(), font:z.string().optional()}).optional(), maxPasses:z.number().int().min(1).max(10).default(5)}),
    annotations:{readOnlyHint:true, destructiveHint:false, idempotentHint:false, openWorldHint:false}, _meta:meta,
  }, async args => {
    try {
      const built = buildFromPrompt(args);
      return respond('make_video_from_prompt', `${built.steps.filter(step => !step.skipped).length} edit steps done. ${reportText(built.report)}`, built.project,
        {plan:built.plan, steps:built.steps, qa:built.report, engineJob:built.engine, engineRun:built.engineRun, editorOnly:built.editorOnly});
    } catch (error) { return {isError:true, content:[{type:'text', text:error.message || String(error)}]}; }
  });
  registerAppTool(server, 'get_motion_template', {
    title:'Get a motion template with its skill and instructions',
    description:`Returns a motion-engine template (${motionTemplates.map(item => item.name).join(', ')}): its themes, params, the skill (how to use it), the style sheet, the shot-by-shot breakdown of each reference video and its asset library (fonts, palettes, music, sound effects, images with licences). Render it with render_with_motion_engine using template and theme.`,
    inputSchema:z.object({template:z.enum(motionTemplates.map(item => item.id)).default(motionTemplates[0].id), theme:z.string().max(40).optional().describe('Only this theme\'s reference breakdown.')}),
    annotations:{readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false}, _meta:meta,
  }, async args => {
    try {
      const docs = motionTemplateDocs(args.template, args.theme);
      const t = docs.template;
      const text = `${t.name}: ${t.summary}\nThemes: ${t.themes.map(item => `${item.id} (${item.description})`).join('; ')}\nNeeds: ${t.needs}\n\n${docs.skill || `Skill: ${t.skill} (in the repository)`}`;
      return {content:[{type:'text', text}], structuredContent:{format:'style-my-video-motion-template', ...docs}};
    } catch (error) { return {isError:true, content:[{type:'text', text:error.message || String(error)}]}; }
  });
  registerAppTool(server, 'list_skills', {
    title:'List skills (/commands)',
    description:`Every skill by its /name: ${engineEffects.filter(item => item.group !== 'grade').length} motion-engine skills (glass widgets and graphs, toggles, tier list, split headline, LED words, match cut, 3D carousel, proof cards, over-the-shoulder zoom, episode timeline, neon word, slash-command typing, end grid, dot and scan reveals, orbit, clone, shatter, comment bubbles, checklist ...) and every editor clip effect, motion graphic, subtitle style, template, transition, look, graphic, person effect and sound. Each has what it does, where it runs (editor or engine), its tool, params and sound hits. Apply one with apply_skill or its own tool.`,
    inputSchema:z.object({query:z.string().max(80).optional().describe('Words to match, e.g. "glass" or "tier".'), group:z.string().max(40).optional(), runs:z.enum(['editor', 'engine']).optional()}),
    annotations:{readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false}, _meta:meta,
  }, async args => {
    const list = searchSkills(skillCatalog, args);
    const text = list.map(item => `${item.slash}  ${item.label} [${item.runs}${item.group ? ', ' + item.group : ''}]${item.desc ? ': ' + item.desc : ''}${item.sounds?.length ? ` · ${item.sounds.length} sound${item.sounds.length === 1 ? '' : 's'}` : ''}`).join('\n');
    return {content:[{type:'text', text:`${list.length} skills\n${text}`}], structuredContent:{format:'style-my-video-skills', count:list.length, skills:list}};
  });
  registerAppTool(server, 'qa_project', {
    title:'Check every frame and fix',
    description:`Walks every frame of the edit at 30 fps and checks: ${qaChecks.map(check => check.label.toLowerCase()).join('; ')}. With fix on, it re-edits what it can (closes black gaps, snaps cuts and hits onto the exact beat frame, separates captions, lengthens unreadable captions, keeps text in safe zones and graphics on screen, thins stacked SFX and flashes, sets loudness) and checks again until clean. Returns a QA report with timecodes.`,
    inputSchema:z.object({project:projectInput, fix:z.boolean().default(true), maxPasses:z.number().int().min(1).max(10).default(5), beatWindow:z.number().min(.02).max(1).default(.25).describe('How far (seconds) from a beat a cut or hit may be and still be pulled onto it.'),
      onsets:z.array(z.number().min(0)).optional().describe('Beat times in seconds; replaces the stored ones.')}),
    annotations:{readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false}, _meta:meta,
  }, async args => {
    try {
      const project = loadProject(args.project);
      if (args.onsets) project.onsets = [...args.onsets].sort((a, b) => a - b);
      const report = qaLoop(project, {fix:args.fix, maxPasses:args.maxPasses, beatWindow:args.beatWindow});
      return respond('qa_project', reportText(report), project, {qa:report});
    } catch (error) { return {isError:true, content:[{type:'text', text:error.message || String(error)}]}; }
  });
  // Only where the engine is installed (a local MCP): it renders and writes files, and the hosted MCP stays read-only.
  if (findEngine()) registerAppTool(server, 'render_with_motion_engine', {
    title:'Render with the motion engine and check the video',
    description:'Checks and fixes the edit (qa_project), turns it into a motion-engine job (style, every placed effect at its clip time and the film grade, in the engine ids), then on a machine with the engine installed runs it: transcribe, beats, head tracking and person matte, render, and measures the rendered MP4 (each cut within one frame of its beat, each sound cue within 25 ms, -14 LUFS, true peak). Those measurements join the QA report. Where the engine is not installed (the hosted MCP) it returns the job and the command to run it locally. Media need absolute file paths on that machine. Use previewFrames for a quick render of part of the video.',
    inputSchema:z.object({project:projectInput, media:mediaInput, preset:z.enum(['auto', ...enginePresets.map(item => item.id)]).default('auto').describe('Motion-engine style; auto picks from the inputs.'),
      script:z.string().max(20000).optional(), title:z.string().max(120).optional(), cta:z.string().max(120).optional(), ratio:z.enum(['9:16', '1:1', '16:9', '4:5']).optional(),
      previewFrames:z.tuple([z.number().int().min(0), z.number().int().min(1)]).optional().describe('Render only these frames, e.g. [0, 119].'), fix:z.boolean().default(true),
      template:z.enum(motionTemplates.map(item => item.id)).optional().describe('Motion template (list_style_catalog → motionTemplates); sets the preset and its look. Wins over preset.'),
      theme:z.string().max(40).optional().describe('Template theme, e.g. neon-blue, studio-red or burgundy for studio-kinetic.')}),
    annotations:{readOnlyHint:false, destructiveHint:false, idempotentHint:false, openWorldHint:false}, _meta:meta,
  }, async args => {
    try {
      const project = loadProject(args.project);
      const report = qaLoop(project, {fix:args.fix});
      const chosen = args.template ? templateJob(args.template, args.theme) : null;
      const manifest = manifestFromProject(project, {preset:chosen?.preset || args.preset, media:args.media, script:args.script, title:args.title, cta:args.cta, ratio:args.ratio, ...(chosen ? {params:chosen.params} : {})});
      const run = await renderWithEngine(manifest, {frames:args.previewFrames});
      if (!run.ran) return respond('render_with_motion_engine', `${reportText(report)}\n\n${run.reason}\n${run.command}`, project, {qa:report, engineJob:manifest, engineRun:run.command, rendered:false});
      const qa = mergeEngineCheck(report, run.check, {output:run.outputs[0]});
      const rows = qa.rendered.rows.map(row => `${row.passed ? '✓' : '✕'} ${row.label} (${row.detail})`).join('\n');
      return respond('render_with_motion_engine', `Rendered ${run.outputs.join(', ')}\n${reportText(qa).split('\n')[0]}\n${rows}`, project,
        {qa, engineJob:manifest, rendered:true, outputs:run.outputs, check:run.check, timeline:run.timeline});
    } catch (error) { return {isError:true, content:[{type:'text', text:error.message || String(error)}]}; }
  });
}
export const promptToolNames = ['make_video_from_prompt', 'get_motion_template', 'qa_project', 'list_skills', ...(findEngine() ? ['render_with_motion_engine'] : [])];
export const motionEnginePresets = enginePresets.map(({id, needs}) => ({id, needs}));

export function registerProjectTools(server) {
  registerPromptTools(server);
  for (const [name, title, description, shape, run, creates] of [...tools,...aliases]) {
    registerAppTool(server, name, {
      title, description:description + ' Returns the updated project: pass it as "project" to the next Style My Video tool, and have the user open it in the editor (Graphics → Open project file).',
      inputSchema:z.object(creates ? shape : {project:projectInput, ...shape}),
      annotations:{readOnlyHint:true, destructiveHint:false, idempotentHint:name === 'inspect_project', openWorldHint:false},
      _meta:{ui:{resourceUri:projectUri, visibility:['model', 'app']},'openai/outputTemplate':projectUri,'openai/widgetAccessible':true},
    }, async args => {
      try {
        const project = creates ? newProject(args) : loadProject(args.project);
        const message = run(project, args);
        const file = projectFile(project);
        const result = {format:'style-my-video-tool-result', tool:name, message, summary:summarize(project), project:file};
        return {content:[{type:'text', text:`${message}\n\nSummary:\n${JSON.stringify(result.summary)}\n\nProject file (pass as "project" to the next call; the user opens it in the editor):\n${JSON.stringify(file)}`}], structuredContent:result};
      } catch (error) {
        return {isError:true, content:[{type:'text', text:error.message || String(error)}]};
      }
    });
  }
}
