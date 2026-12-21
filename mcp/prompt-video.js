// One prompt to a finished, checked edit. Reads what the user asked for (style, platform,
// beat sync, head tracking, floating or behind-the-head text, captions, grade, sound), plans the
// edit, builds it with the same operations the editor panels use, runs the frame-by-frame QA loop
// until it is clean, and returns the project, a step log, the QA report and a ready-to-render
// motion-engine job for the effects the browser editor does not draw itself.
import {manifestFromProject, engineCommand} from './motion-engine.js';
import {newProject, loadProject, editTimeline, editText, editPerson, editAudio, applyStyle, editSettings, editLayers, editClipLook, summarize} from './project-ops.js';
import {qaLoop, snapCuts, reportText, FPS} from './qa.js';
import {stylesFromPrompt, textEffects} from './creator-styles.js';
import {effects as clipEffects} from '../public/effects.js';
import {gradePresets} from './project-ops.js';
import {motionTemplates, templateFromPrompt} from './motion-templates.js';
import {engineEffects, addEngineSkill} from './skills.js';

// Motion-engine presets (motion-engine/src/presets) and when to pick each one.
export const enginePresets = [
  ...motionTemplates.map(template => ({id:template.preset, needs:'video', words:template.promptWords})),
  {id:'word-behind-head', needs:'video', words:['behind the head', 'behind my head', 'behind head', 'behind me', 'text behind', 'word behind']},
  {id:'3d-text-around-speaker', needs:'video', words:['3d text', 'orbit', 'around me', 'around the speaker', 'ring of text']},
  {id:'real-estate-tracked-3d-text', needs:'video', words:['tracked text', 'text on the wall', 'pinned text', 'stuck to', 'floating text', 'float']},
  {id:'ribbon-talking-head', needs:'video', words:['ribbon', 'lower third', 'talking head', 'name tag']},
  {id:'podcast-editorial-16x9', needs:'speakers', words:['podcast', 'two speakers', 'interview', 'conversation']},
  {id:'beat-cut-vlog-lyrics', needs:'clips + music', words:['beat', 'music', 'lyrics', 'vlog', 'montage', 'edit to the song', 'on beat', 'sync']},
  {id:'ai-ad-reels-pro', needs:'photos or video', words:['ad', 'advert', 'product', 'promo', 'sale', 'offer', 'launch']},
  {id:'elegant-flow', needs:'video', words:['elegant', 'calm', 'minimal', 'luxury', 'soft']},
  {id:'vox-style-collage', needs:'photos + voice-over', words:['collage', 'explainer', 'newspaper', 'vox', 'documentary']},
  {id:'christmas-paper-collage', needs:'photos + music', words:['christmas', 'holiday', 'xmas', 'festive']},
  {id:'real-estate-bounce', needs:'photos + voice-over', words:['real estate', 'property', 'listing', 'house tour', 'home tour']},
  {id:'3d-real-estate-flythrough', needs:'photos', words:['flythrough', 'fly through', '3d property']},
  {id:'real-estate-glow-caption', needs:'photos + voice-over', words:['glow caption', 'glowing']},
  {id:'real-estate-dynamic-caption', needs:'photos + voice-over', words:['dynamic caption']},
];

// Editor looks (public/autocut.js editLooks) and the words that ask for them.
const lookWords = [
  ['halo', ['halo', 'head halo']], ['neon', ['neon', 'glow']], ['paper', ['paper', 'ivory', 'card']], ['walk', ['floating', 'float', 'street', 'walking']],
  ['cinema', ['cinematic', 'cinema', 'film', 'movie']], ['zine', ['zine', 'collage', 'scrapbook']], ['documentary', ['documentary', 'editorial', 'news']],
  ['product', ['product', 'split screen', 'split-screen']], ['kinetic', ['kinetic', 'energetic', 'hype', 'viral', 'fast']],
];
const captionWords = [
  ['one-word', ['one word', 'single word', 'giant word']], ['karaoke-pill', ['karaoke', 'highlight word', 'pill']], ['typewriter', ['typewriter', 'typing']],
  ['neon', ['neon']], ['condensed-red', ['bold red', 'red caps', 'mrbeast', 'condensed']], ['lower-third', ['lower third', 'minimal caption', 'subtle']],
  ['marker', ['marker', 'highlighter']], ['glitch', ['glitch']], ['blur-serif', ['blur', 'serif', 'aesthetic']], ['bold-pop', ['bold', 'pop', 'yellow']],
];
const gradeWords = [['warm', ['warm', 'golden', 'sunset']], ['teal', ['teal', 'orange and teal', 'blockbuster']], ['night', ['night', 'dark', 'moody']], ['mono', ['black and white', 'b&w', 'mono', 'monochrome']]];
const platformWords = [['tiktok', ['tiktok', 'tik tok']], ['shorts', ['shorts', 'youtube short']], ['reels', ['reels', 'reel', 'instagram']], ['youtube', ['youtube video', 'landscape', '16:9', 'widescreen']]];

const has = (text, words) => words.some(word => text.includes(word));
const pick = (text, table, fallback) => (table.find(([, words]) => has(text, words)) || [fallback])[0];

// Turn the prompt into a plan: every decision with the words that caused it.
export function planFromPrompt(prompt, {media = [], script = '', onsets = [], ratio, platform, existingClips = 0} = {}) {
  const text = ` ${String(prompt || '').toLowerCase()} `;
  const videos = media.filter(item => (item.kind || 'video') === 'video'), photos = media.filter(item => item.kind === 'image'), music = media.filter(item => item.kind === 'audio');
  const chosenPlatform = platform || pick(text, platformWords, 'reels');
  const plan = {
    prompt:String(prompt || ''), platform:chosenPlatform,
    ratio:ratio || (chosenPlatform === 'youtube' ? '16:9' : has(text, ['square', '1:1']) ? '1:1' : '9:16'),
    look:pick(text, lookWords, 'kinetic'),
    captionStyle:pick(text, captionWords, 'bold-pop'),
    grade:pick(text, gradeWords, null),
    beatSync:onsets.length > 0 || has(text, ['beat', 'sync', 'music', 'rhythm', 'on the drop', 'drop']),
    headTracking:has(text, ['head track', 'track my head', 'follow my face', 'face track', 'head lock', 'keep my face', 'tracking']) ? 'both' : null,
    textBehindPerson:has(text, ['behind the head', 'behind my head', 'behind head', 'behind me', 'text behind', 'word behind']),
    floatingText:has(text, ['floating text', 'float', 'floating']),
    isolatePerson:has(text, ['cut out', 'cutout', 'remove background', 'background removed', 'green screen', 'isolate']),
    captions:!has(text, ['no captions', 'no subtitles', 'without captions']),
    soundDesign:!has(text, ['no sound effects', 'no sfx', 'no sounds']),
    flashes:has(text, ['flash', 'hype', 'energetic', 'drop']),
    outro:has(text, ['outro', 'end card', 'subscribe', 'follow']),
    title:(String(prompt).match(/["“]([^"”]{2,60})["”]/) || [])[1] || null,
    media:{videos:videos.length + existingClips, photos:photos.length, music:music.length}, script:script || '',
    onsets:[...onsets].filter(Number.isFinite).sort((a, b) => a - b),
  };
  plan.creator = stylesFromPrompt(prompt);
  if (plan.creator.grades.length && !plan.grade) plan.grade = null;
  if (plan.textBehindPerson || plan.isolatePerson) plan.isolatePerson = true;
  if (plan.textBehindPerson && !plan.headTracking) plan.headTracking = 'captions';
  plan.enginePreset = chooseEnginePreset(text, plan);
  return plan;
}

export function chooseEnginePreset(text, plan) {
  const fits = preset => preset.needs === 'video' ? plan.media.videos > 0 : preset.needs === 'speakers' ? plan.media.videos > 1
    : preset.needs.includes('photos') && !preset.needs.includes('video') ? plan.media.photos > 0 || !plan.media.videos : true;
  const named = enginePresets.find(preset => has(text, preset.words) && fits(preset));
  if (named) return named.id;
  if (plan.beatSync && plan.media.music) return 'beat-cut-vlog-lyrics';
  if (plan.media.videos) return 'word-behind-head';
  return plan.media.photos ? 'vox-style-collage' : 'ai-ad-reels-pro';
}

// Make a motion-engine job (motion-engine/src/pipeline/build-scene-graph.ts Manifest) from the plan and the built
// project: the engine style, every placed effect at its clip time, and the film grade, in the engine's own ids.
export function engineManifest(plan, project, media = []) {
  const manifest = manifestFromProject(project, {preset:plan.enginePreset, media, script:plan.script || undefined, title:plan.title || undefined, ratio:plan.ratio});
  manifest.sfx = plan.soundDesign;
  manifest.params = {prompt:plan.prompt, subtitleStyle:plan.captionStyle, beatSync:plan.beatSync, headTracking:Boolean(plan.headTracking), floatingText:plan.floatingText};
  const template = templateFromPrompt(plan.prompt);
  if (template && motionTemplates.some(item => item.id === template.template && item.preset === plan.enginePreset)) manifest.params.theme = template.theme;
  return manifest;
}

// One-prompt engine skills a prompt names: by "/id" or by their label or id in words ("tier list", "glass graph").
const promptSkillPool = engineEffects.filter(item => item.group === 'skill' || item.group === 'transition');
export function promptSkills(prompt) {
  const text = ' ' + String(prompt || '').toLowerCase().replace(/[^a-z0-9/]+/g, ' ') + ' ';
  // "text behind" names the word-behind-head style, and labels and frames come with the reel: those need their /name or full label
  const byIdWords = item => !['text-behind', 'label-caption', 'card-frame'].includes(item.id) && text.includes(' ' + item.id.replace(/-/g, ' ') + ' ');
  return promptSkillPool.filter(item => text.includes(' /' + item.id + ' ') || text.includes(' /' + item.id.replace(/-/g, ' ') + ' ') || byIdWords(item) || text.includes(' ' + item.label.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '));
}

// Build the edit. Every step is logged with the editor panel it stands for.
export function buildFromPrompt(input) {
  const {prompt, media = [], script = '', onsets = [], tempo, captions, brand, maxPasses = 5} = input;
  const existing = input.project ? loadProject(input.project) : null;
  const plan = planFromPrompt(prompt, {media, script, onsets, ratio:input.ratio, platform:input.platform, existingClips:existing?.clips.length || 0});
  const project = existing || newProject({name:input.name || plan.title || 'Prompt video', ratio:plan.ratio});
  const steps = [];
  const run = (panel, op, args) => { try { steps.push({panel, action:args.action || Object.keys(args).join(', '), result:op(project, args)}); } catch (error) { steps.push({panel, action:args.action || '', skipped:error.message}); } };

  run('Project settings', editSettings, {ratio:plan.ratio, safeZone:plan.ratio === '9:16' ? (plan.platform === 'youtube' ? 'generic' : plan.platform) : undefined, safeAvoid:plan.ratio === '9:16' ? true : undefined});
  for (const item of media) {
    if (project.clips.some(clip => clip.asset === item.assetId) || project.sounds.some(cue => cue.asset === item.assetId)) continue;
    run('Media', editTimeline, {action:'add_media', assetId:item.assetId, assetName:item.assetName || item.path, kind:item.kind || 'video', duration:item.duration, at:item.kind === 'audio' ? 0 : undefined});
  }
  if (plan.onsets.length) run('Audio · beat sync', editAudio, {action:'set_onsets', onsets:plan.onsets, tempo});

  // Beat-exact cutting: with beats and more than one clip, every cut is moved onto its beat.
  if (plan.beatSync && plan.onsets.length && project.clips.length > 1) {
    const moved = snapCuts(project, .5);
    steps.push({panel:'Timeline · beat sync', action:'snap_cuts', result:`${moved} cut${moved === 1 ? '' : 's'} moved exactly onto the beat.`});
  }

  if (project.clips.length) run('Auto edit', applyStyle, {action:'auto_edit', look:plan.look, tracking:Boolean(plan.headTracking) || plan.look !== 'cinema', sounds:plan.soundDesign});
  else if (plan.script) run('Motion · script to beats', applyStyle, {action:'reel_from_script', script:plan.script, platform:plan.platform === 'youtube' ? 'youtube' : plan.platform, sounds:plan.soundDesign});

  if (plan.captions && plan.script && project.clips.length) {
    const end = Math.max(...project.clips.map(clip => clip.start + clip.length));
    run('Captions', editText, {action:'clear_captions'});
    run('Captions', editText, {action:'captions_from_text', text:plan.script, start:0, length:Math.min(end, plan.script.split(/\s+/).length / 2.6), wordsPerCaption:plan.captionStyle === 'one-word' ? 1 : 3});
  }
  if (plan.captions && Array.isArray(captions) && captions.length) run('Captions · word timing', editText, {action:'add_captions', captions, replaceExisting:true});
  if (plan.captions) run('Subtitle style', editText, {action:'set_subtitle_style', preset:plan.captionStyle});
  if (plan.title && project.clips.length) run('Titles', editText, {action:'add_title', text:plan.title, start:0, length:2});

  if (project.clips.length && (plan.headTracking || plan.isolatePerson || plan.textBehindPerson)) {
    run('Person & tracking', editPerson, {clipId:'all', ...(plan.isolatePerson ? {isolatePerson:true} : {}), ...(plan.textBehindPerson ? {textBehindPerson:true} : {}),
      ...(plan.headTracking ? {headTracking:plan.headTracking} : {}), ...(plan.floatingText ? {subtitleAnimation:'halo', subtitlePosition:'auto'} : {})});
  } else if (project.clips.length && plan.floatingText) {
    run('Person & tracking', editPerson, {clipId:'all', headTracking:'captions', subtitleAnimation:'halo'});
  }
  if (plan.grade && !plan.creator.grades.length && project.clips.length) run('Color', editClipLook, {clipId:'all', gradePreset:plan.grade});
  if (project.clips.length) applyCreatorStyles(project, plan, steps, run);
  if (brand) run('Brand kit', applyStyle, {action:'brand', brand});

  if (plan.onsets.length) {
    if (plan.soundDesign) run('Audio · beat sync', editAudio, {action:'snap_to_onsets', window:.25});
    if (plan.flashes) run('Audio · beat sync', editAudio, {action:'flash_on_onsets'});
  }
  if (plan.outro && project.clips.length) { run('Graphics', editLayers, {action:'add_quick_look', quickLook:'outro-card', start:Math.max(0, Math.max(...project.clips.map(clip => clip.start + clip.length)) - 2), length:2}); run('Audio', editAudio, {action:'outro_sting'}); }
  run('Audio · master', editAudio, {action:'set_master', master:plan.platform === 'youtube' ? 'natural' : 'punchy'});

  // Engine skills named in the prompt ("/glass-graph", "a tier list", "LED words"), spread through the video.
  const named = promptSkills(plan.prompt);
  if (named.length) {
    const end = Math.max(1, ...project.clips.map(clip => clip.start + clip.length)), slot = Math.max(1.2, (end - .6) / named.length);
    named.forEach((skill, index) => run(`Skills · /${skill.id}`, (p, args) => addEngineSkill(p, skill, args), {at:Math.round((.4 + index * slot) * 100) / 100, duration:Math.min(skill.duration, slot - .1)}));
  }
  if (project.sounds.length) run('Audio · sync', editAudio, {action:'sync_sounds'});

  const report = qaLoop(project, {maxPasses});
  steps.push({panel:'QA', action:'frame-by-frame check', result:reportText(report).split('\n')[0]});
  const engine = engineManifest(plan, project, media);
  const engineRun = engineCommand(engine);
  const editorOnly = [
    ...(project.clips.some(clip => clip.person) ? ['The person cut-out is computed from the footage when the project opens in the editor.'] : []),
    ...(project.clips.some(clip => clip.headMode && clip.headMode !== 'off') ? ['Head tracking finds the face in the footage in the editor, or in the motion engine (MediaPipe).'] : []),
    ...(plan.beatSync && !plan.onsets.length ? ['No beat times were passed: run Detect audio onsets in the editor (or the motion engine analysis), then call qa_project to snap every cut and hit onto the beat.'] : []),
    ...(plan.captions && !plan.script && !(captions || []).length ? ['No script or word timings: run Transcribe in the editor for word-exact captions.'] : []),
  ];
  return {plan, project, steps, report, engine, engineRun, editorOnly, summary:summarize(project)};
}

// Split clips (on a beat when there are beats) until every requested effect has its own shot.
function ensureShots(project, count, onsets, minLength = .9) {
  const beats = onsets.map(time => Math.round(time * FPS) / FPS);
  while (project.clips.length < count) {
    const clip = [...project.clips].sort((a, b) => b.length - a.length)[0];
    if (!clip || clip.length < minLength * 2) break;
    const middle = clip.start + clip.length / 2;
    const inside = beats.filter(beat => beat >= clip.start + minLength && beat <= clip.start + clip.length - minLength);
    const at = inside.length ? inside.reduce((best, beat) => Math.abs(beat - middle) < Math.abs(best - middle) ? beat : best) : Math.round(middle * FPS) / FPS;
    editTimeline(project, {action:'split', clipId:clip.id, at});
  }
  return project.clips.length;
}

function applyCreatorStyles(project, plan, steps, run) {
  const {effects, grades, transitions} = plan.creator;
  if (effects.length) {
    const shots = ensureShots(project, effects.length, plan.onsets, plan.creator.all ? .6 : .9);
    steps.push({panel:'Timeline', action:'split for effects', result:`${shots} shots for ${effects.length} effect${effects.length === 1 ? '' : 's'}.`});
    const clips = [...project.clips].sort((a, b) => a.start - b.start);
    const used = effects.slice(0, clips.length);
    used.forEach((item, index) => {
      const clip = clips[index], effect = clipEffects.find(entry => entry.id === item.id);
      const text = textEffects.has(item.id) ? (plan.title && ['sticky', 'scene', 'glass', 'cover', 'doodle', 'sticker', 'prompt'].includes(item.id) ? plan.title : effect?.defaultText) : undefined;
      run(`Effects · ${item.name}`, editClipLook, {clipId:clip.id, effect:item.id, ...(text ? {effectText:text} : {}), effectStart:0, effectDuration:Math.max(.45, Math.min(clip.length, 3.5))});
    });
    const skipped = effects.slice(clips.length);
    if (skipped.length) steps.push({panel:'Effects', action:'not placed', skipped:`Not enough footage for ${skipped.map(item => item.name).join(', ')}: add more media or make the video longer.`});
  }
  if (grades.length) {
    const clips = [...project.clips].sort((a, b) => a.start - b.start);
    clips.forEach((clip, index) => run(`Color · ${grades[index % grades.length].name}`, editClipLook, {clipId:clip.id, gradePreset:grades[index % grades.length].id}));
  }
  if (transitions.length) {
    const clips = [...project.clips].sort((a, b) => a.start - b.start).slice(1);
    clips.forEach((clip, index) => run(`Transition · ${transitions[index % transitions.length].id}`, editClipLook, {clipId:clip.id, transition:{type:transitions[index % transitions.length].id, duration:.3}}));
    if (plan.soundDesign) for (const clip of clips) run('Audio · transition whoosh', editAudio, {action:'add_sfx', sound:'whoosh', start:clip.start, gain:.35});
  }
}
export const creatorGradePresets = Object.keys(gradePresets);
