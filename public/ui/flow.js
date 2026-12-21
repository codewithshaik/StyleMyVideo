// The seven-step studio: Hook, Trim, Storyboard, Design & Sound, Review, Prototype, Final.
// It draws its own interface in a shadow root and drives the same engine as the Pro editor.
import {studio} from '../studio.js';
import {el, wait, capture, newCaptures, settle, baseFrame, forgetBase, paintHook, gradeThumb, surface} from './flow-kit.js';
import {timelineView} from './flow-timeline.js';
import * as plan from '../storyboard.js';
import {analyseReference, frameStats, matchGrade} from '../reference.js';
import {musicBeds, renderBed, wavOf} from '../music-beds.js';
import {findSilences, cutSilences} from '../silence.js';
import {waveformPeaks, detectOnsets, estimateTempo, mixToMono, nearestOnset} from '../audio-analysis.js';
import {effects} from '../effects.js';
import {soundCue} from '../motion.js';
import {safeZoneOptions} from '../safezones.js';

const {steps, niches, levels, framings, cameraMoves, cardTypes, hookStyles, captionStyles, captionMotions, colourLooks, clock} = plan;
const host = el('div', {id:'flow'}), root = host.attachShadow({mode:'open'});
const style = el('link', {rel:'stylesheet', href:'/ui/flow.css'}), app = el('div.fl');
root.append(style, app); document.body.prepend(host);

const memoryKey = 'smv-studio-look';
const remembered = () => { try { return JSON.parse(localStorage.getItem(memoryKey)) || null; } catch { return null; } };
let job = null, on = false, view = 'start', config = {}, link = {on:false, claude:0, after:0, results:[], outbox:[], client:crypto.randomUUID()};
let intake = {video:null, reference:null, prompt:'', script:'', stage:'drop'}, prototype = null, final = null, hoverStop = null;
export const S = () => plan.studioOf(studio.project);
const started = () => Boolean(studio.project.studio?.started);
const stepIndex = id => steps.findIndex(step => step.id === id);

/** One undoable change, then redraw the screen. */
export function edit(fn, {quiet = false} = {}) { studio.change(() => fn(studio.project, S())); if (!quiet) render(); }
const toast = el('div.fl-toast', {role:'status', ariaLive:'polite'});
export const say = text => { const node = toast; { node.textContent = text; node.classList.add('show'); clearTimeout(say.timer); say.timer = setTimeout(() => node.classList.remove('show'), 4200); } };
const button = (label, onclick, kind = '', props = {}) => el('button' + (kind ? '.' + kind : ''), {onclick, ...props}, label);
const title = (n, before, accent, text, action) => el('header.fl-title', el('div', el('span.mono', n ? `STEP ${n} OF 7` : 'NEW VIDEO'), el('h1', before, ' ', el('em', accent)), el('p', text)), action || null);
const chips = (items, current, pick, extra = {}) => el('div.chips', extra, items.map(([id, name]) => el('button.chip', {ariaPressed:String(id === current), onclick:() => pick(id), data:{id}}, name)));
/** A slider that records one undo step per drag and redraws only the video while moving. */
export function slider(label, value, min, max, step, set, format = v => Math.round(v * 100) + '%') {
  let open = false; const out = el('output', format(value));
  const input = el('input', {type:'range', min, max, step, value, ariaLabel:label, oninput() { if (!open) { studio.recordEdit(); open = true; } set(Number(input.value)); out.textContent = format(Number(input.value)); studio.draw(); }, onchange() { open = false; void studio.save(); if (studio.playing) studio.syncSounds(); refreshBar(); }});
  return el('label.slider', el('span', label), input, out);
}
const toggle = (label, value, set) => el('label.toggle', el('input', {type:'checkbox', checked:value, onchange:event => set(event.target.checked)}), el('i'), label);

// ---------- Shell ----------
function goto(id) {
  if (studio.busy) return say('Wait for the render to finish, or cancel it.');
  if (id !== 'start') { const studioState = S(); if (stepIndex(id) > reached()) return say(`Finish “${steps[reached()].title}” first.`); studioState.step = id; }
  studio.stop(); view = id; render(); app.querySelector('.fl-body')?.scrollTo?.(0, 0); scrollTo(0, 0); void studio.save();
}
const reached = () => { const done = S().done; let i = 0; while (i < steps.length - 1 && done.includes(steps[i].id)) i++; return i; };
function finish(id) { const s = S(); if (!s.done.includes(id)) s.done.push(id); goto(steps[stepIndex(id) + 1].id); }
export function render() {
  if (!on || job) return; hoverStop?.(); hoverStop = null; newCaptures(); studio.onDraw = null;
  const scroll = scrollY, focus = root.activeElement?.dataset?.keep, focusAt = root.activeElement?.selectionStart;
  if (view !== 'start' && !started()) view = 'start';
  const body = el('main.fl-body', {data:{step:view}}); app.replaceChildren(topBar(), ...(view === 'start' ? [] : [stepBar()]), body, toast);
  ({start:startView, hook:hookView, trim:trimView, storyboard:storyView, design:designView, review:reviewView, prototype:prototypeView, final:finalView})[view](body);
  scrollTo(0, scroll);
  if (focus) { const node = root.querySelector(`[data-keep="${focus}"]`); node?.focus(); try { node?.setSelectionRange(focusAt, focusAt); } catch {} }
}
function meta() { const p = studio.project, src = S().source; return `${p.ratio} · ${clock(studio.total)}${src ? ` · ${src.width}×${src.height}` : ''}`; }
function linkPill() {
  const live = link.on && Date.now() - link.claude < 30 * 60e3;
  return el('button.pill', {data:{state:live ? 'live' : link.on ? 'ready' : 'off'}, title:live ? 'Claude can see this studio and change it from the chat.' : 'Copy the plan and your notes to paste to Claude.', onclick:() => live ? say('Linked. Ask Claude for a change in the chat, or type it in any “Anything to change” box.') : copy(forClaude(), 'Copied for Claude. Paste it in your chat.')}, el('i'), live ? 'Linked to Claude' : link.on ? 'Ready for Claude' : 'Copy for Claude');
}
function topBar() {
  return el('header.fl-top',
    el('a.fl-brand', {href:'/', title:'Style My Video home'}, el('span.logo', '◈'), el('span', 'Style ', el('b', 'my'), ' Video')),
    view === 'start' ? el('span.fl-name') : el('div.fl-name', el('input', {value:studio.project.name, ariaLabel:'Project name', data:{keep:'name'}, onchange:event => edit(p => { p.name = event.target.value.trim() || 'My video'; })}), el('span.mono', {id:'meta'}, meta())),
    el('div.fl-actions', linkPill(), view !== 'start' ? button('New video', () => { view = 'start'; intake = {video:null, reference:null, prompt:'', script:'', stage:'drop'}; render(); }, 'ghost') : started() ? button('Back to my edit', () => goto(S().step), 'ghost') : null,
      button('How it works', help, 'ghost'), button('Pro editor', () => leave(), 'ghost', {title:'All tools: 38 effects, 20 film grades, layers, masks, keyframes, templates'})));
}
function stepBar() {
  const s = S(), far = reached();
  return el('nav.fl-steps', {ariaLabel:'Steps'}, steps.map((step, i) => el('button.step', {ariaCurrent:step.id === view ? 'step' : 'false', disabled:i > far, data:{state:step.id === view ? 'now' : s.done.includes(step.id) ? 'done' : 'next'}, onclick:() => goto(step.id)}, el('b', String(i + 1)), el('span', step.title, el('small', step.id === 'final' ? `${s.source ? Math.min(s.source.width, s.source.height) >= 2160 ? '4K' : Math.min(s.source.width, s.source.height) + 'p' : 'Full quality'} + post kit` : step.sub)))));
}
const refreshBar = () => { const node = root.getElementById('meta'); if (node) node.textContent = meta(); };
function help() {
  const rows = [['Hook', 'Pick the first three seconds. It sets the look of the whole video.'], ['Trim', 'Cut silences and tighten the start.'], ['Storyboard', 'Each line gets a framing, A to F. The yellow dot is the recommendation. Dashed letters also work well.'], ['Design & Sound', 'Hook text, captions, zooms, colour, sound effects and music. The preview changes as you click.'], ['Review', 'Watch it all and leave notes at a moment.'], ['Prototype', 'A real render, checked frame by frame, plus a full timeline.'], ['Final', 'Rendered at the quality of your footage, with title, caption, hashtags and covers.']];
  const close = () => box.remove(), box = el('div.modal', {onclick:event => event.target === box && close()}, el('div.card', {role:'dialog', ariaLabel:'How it works'}, el('h2', 'How it ', el('em', 'works')), el('ol', rows.map(([a, b]) => el('li', el('b', a), ' ', b))), el('p.soft', 'Keys: Space play, S split, Delete remove, N note, Ctrl or ⌘ Z undo. Your video stays on this computer.'), button('Got it', close, 'primary')));
  app.append(box); box.querySelector('button').focus();
}
export function copy(text, done = 'Copied') { return navigator.clipboard.writeText(text).then(() => say(done), () => { const box = el('textarea', {value:text}); app.append(box); box.select(); document.execCommand('copy'); box.remove(); say(done); }); }
function forClaude() { return 'My Style My Video studio. Change it with the studio tools, or tell me what to click.\n\n' + JSON.stringify(plan.studioSummary(studio.project), null, 1); }

// ---------- Typed changes and notes for Claude ----------
export function send(text, where = view) {
  const clean = text.trim(); if (!clean) return null;
  let result; edit(p => { result = plan.quickChange(p, clean, {time:studio.position}); if (result.left.length) S().messages[where] = result.left.join('. '); }, {quiet:true});
  if (result.left.length) { link.outbox.push({step:where, text:result.left.join('. '), time:studio.position}); void sync(); }
  const left = result.left.length ? (link.on ? `Sent to Claude: “${result.left.join('. ')}”` : `Saved for Claude: “${result.left.join('. ')}”. Use “Copy for Claude”.`) : '';
  result.text = [result.done.length ? '✓ ' + result.done.join(' · ') + ' (Ctrl Z to undo)' : '', left].filter(Boolean).join('  '); return result;
}
function askBox(where, label = 'Anything to change here?') {
  const area = el('textarea', {rows:2, data:{keep:'ask-' + where}, placeholder:'Write it in your own words: “make the captions yellow”, “slower zooms”, “line 4 to split”…', ariaLabel:label, onkeydown:event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); go(); } }});
  const go = () => { const result = send(area.value, where); if (!result) return; render(); say(result.text); };
  return el('section.card.ask', el('h3', label), el('p.soft', 'Known changes happen at once. Anything else goes to Claude.'), area, el('div.row', button('Apply', go, 'primary'), S().messages[where] ? el('span.soft', 'For Claude: ', S().messages[where]) : null));
}

// ---------- Start: drop, ask two questions, build ----------
function startView(body) {
  if (intake.stage === 'build') return buildView(body);
  const drop = (key, big, small) => {
    const file = intake[key], input = el('input', {type:'file', accept:'video/*', hidden:true, onchange:() => take(input.files[0])});
    const take = f => { if (!f) return; if (!f.type.startsWith('video/') && !/\.(mov|mp4|m4v|webm|mkv)$/i.test(f.name)) return say('Choose a video file.'); intake[key] = f; if (key === 'video') intake.sample = false; render(); };
    const node = el('div.drop', {tabIndex:0, role:'button', ariaLabel:big, data:{ready:String(Boolean(file)), key}, onclick:() => input.click(), onkeydown:e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } }, ondragover:e => { e.preventDefault(); node.dataset.over = 'true'; }, ondragleave:() => { node.dataset.over = 'false'; }, ondrop:e => { e.preventDefault(); take(e.dataTransfer.files[0]); }}, input, el('b', file ? '✓ ' + file.name : big), el('span', file ? `${(file.size / 1e6).toFixed(0)} MB · click to change` : small));
    return node;
  };
  const ready = intake.video || intake.sample;
  if (intake.stage === 'ask') {
    const last = remembered(); intake.niche ??= last?.niche || 'business'; intake.level ??= last?.level || 'advanced';
    body.append(el('section.intake', el('span.mono', 'ALMOST THERE'), el('h1', 'Two quick questions ', el('em', 'before I build your studio')),
      el('div.card', el('h3', 'What is your niche?'), chips(niches, intake.niche, id => { intake.niche = id; render(); })),
      el('div.card', el('h3', 'How much editing?'), el('div.levels', levels.map(level => el('button.level', {ariaPressed:String(level.id === intake.level), onclick:() => { intake.level = level.id; render(); }}, el('b', level.name), el('small', level.short), el('span', level.text))))),
      el('div.row', button('Back', () => { intake.stage = 'drop'; render(); }, 'ghost'), button('Build my studio →', build, 'primary'))));
    return;
  }
  body.append(el('section.intake', el('span.mono', 'STUDIO'), el('h1', 'Drop a video. ', el('em', 'Get an edit.')), el('p', 'Your take, a video whose style you like, and one line. You choose every step after that.'),
    el('div.drops', drop('video', 'Your video', 'The raw take, up to 4K'), drop('reference', 'Reference video', 'Optional: a style to match')),
    el('textarea', {rows:2, value:intake.prompt, data:{keep:'prompt'}, ariaLabel:'What do you want', placeholder:'Edit my video in this style, with yellow captions and more sound effects', oninput:event => { intake.prompt = event.target.value; }}),
    config.static ? el('details.card', {open:true}, el('summary', 'Paste your script for captions'), el('p.soft', 'This web version cannot listen to speech. Paste what you say and the words are spread over the video. The local app times them exactly.'), el('textarea', {rows:3, value:intake.script, ariaLabel:'Script', oninput:event => { intake.script = event.target.value; }})) : null,
    el('div.row', button('Continue →', () => { intake.stage = 'ask'; render(); }, 'primary', {disabled:!ready}), button('Try it with the sample clip', () => { intake.sample = true; intake.video = null; intake.stage = 'ask'; render(); }, 'ghost'), button('Use what is on my timeline', () => { intake.sample = 'current'; intake.stage = 'ask'; render(); }, 'ghost', {hidden:!studio.project.clips.length || studio.project.name === 'Welcome to StyleMyVideo'})),
    el('p.soft', `${plan.hooks.length} hooks, ${effects.length} effects, ${studio.filmGrades.length} film grades and ${studio.soundStyles.length} sounds are built in. Files stay on this computer.`)));
}
const buildLog = [];
function buildView(body) {
  body.append(el('section.intake.building', el('span.logo.big', '◈'), el('h1', 'Building your ', el('em', 'studio')), el('ul.log', {id:'log'}, buildLog.map(line => el('li', {data:{state:line.state}}, line.text)))));
}
const log = (text, state = 'now') => { const last = buildLog.at(-1); if (last?.state === 'now') last.state = 'done'; buildLog.push({text, state}); render(); };
const relog = text => { buildLog.at(-1).text = text; const node = root.querySelector('#log li:last-child'); if (node) node.textContent = text; };
const sampleScript = 'Nobody tells you this secret. One raw video can become a finished reel in 5 minutes. Open the studio, pick a hook, choose the captions, and add the sound. Every line gets its own framing. Comment STUDIO and I will send you the link.';
async function build() {
  buildLog.length = 0; intake.stage = 'build'; const s0 = remembered();
  try {
    log('Opening your video…');
    const name = intake.sample === 'current' ? studio.project.name : intake.sample ? 'Sample edit' : intake.video.name.replace(/\.[^.]+$/, '').slice(0, 60);
    let clips;
    if (intake.sample === 'current') clips = structuredClone(studio.project.clips);
    else {
      let asset;
      if (intake.sample) { asset = studio.assets.get('smv-sample-a') || {id:'smv-sample-a', name:'Speaker · sample 01', url:'/media/demo/speaker-a.mp4', duration:8, kind:'video'}; }
      else { asset = await studio.importAsset(intake.video, intake.video.name, {place:false}); }
      const node = studio.sources.get(asset.id);
      clips = intake.sample ? ['smv-sample-a', 'smv-sample-b'].map((id, i) => ({id:crypto.randomUUID(), asset:id, assetName:studio.assets.get(id)?.name, start:i * 8, length:8, offset:0, muteSource:true})) : [{id:crypto.randomUUID(), asset:asset.id, assetName:asset.name, start:0, length:asset.duration, offset:0}];
      var shape = (node?.videoWidth || 9) / (node?.videoHeight || 16);
    }
    forgetBase(); prototype = final = null;
    studio.replaceProject({name, ratio:shape ? shape > 1.2 ? '16:9' : shape < .8 ? '9:16' : '1:1' : studio.project.ratio, clips, titles:intake.sample === 'current' ? studio.project.titles : [], layers:intake.sample === 'current' ? studio.project.layers || [] : [], sounds:intake.sample === 'current' ? studio.project.sounds || [] : [], whisperModel:'turbo', brand:studio.project.brand});
    const p = studio.project, s = S(); s.original = structuredClone(p.clips); s.originalLength = studio.total;
    try { const info = await studio.sourceInfo(); s.source = {width:info.width, height:info.height, fps:info.fps, bitrate:info.bitrate}; relog(`Your video: ${info.source.width}×${info.source.height}, ${info.fps} fps, ${clock(studio.total)}`); } catch { relog('Your video is open'); }
    if (intake.sample !== 'current' || !plan.captionCues(p).length) {
      if (intake.sample === true || intake.script.trim() || config.static) { p.titles = plan.captionsFromScript(intake.script.trim() || (intake.sample === true ? sampleScript : ''), studio.total); log('Placing your words…'); }
      else { log('Listening to every word on this computer…'); await studio.transcribe(); if (!plan.captionCues(p).length) buildLog.push({text:studio.status() + ' You can still edit, or import an SRT in the Pro editor.', state:'warn'}); }
    }
    const count = plan.wordsOf(p).length; s.originalTitles = structuredClone(p.titles);
    if (s0) { const {hook, ...rest} = s0; Object.assign(s, structuredClone(rest)); s.captions = {...plan.defaultStudio().captions, ...rest.captions}; }
    s.niche = intake.niche; s.level = intake.level; s.started = true; s.done = []; s.step = 'hook';
    if (intake.reference) {
      log('Studying the reference…');
      try { const found = await analyseReference(intake.reference, part => relog(`Studying the reference… ${Math.round(part * 100)}%`)); s.reference = found; relog(`Reference: ${found.pace} pace, ${found.cutsPerMinute} cuts a minute, closest look “${plan.looks[found.look].name}”`); }
      catch (error) { buildLog.push({text:error.message, state:'warn'}); }
    }
    log('Finding your face and trying the hooks on it…'); const frame = await baseFrame();
    if (s.reference && frame) { const c = surface(64, 64 * frame.h / frame.w), x = c.getContext('2d', {willReadFrequently:true}); x.drawImage(frame.plate, 0, 0, c.width, c.height); s.reference.grade = {...matchGrade(frameStats(x.getImageData(0, 0, c.width, c.height).data), s.reference.stats)}; }
    log('Planning every line…'); plan.planStoryboard(p, {level:s.level}); relog(`${count} words · ${s.lines.length} lines planned`);
    const first = plan.rankHooks(p, {niche:s.niche, reference:s.reference})[0]; plan.applyHook(p, first.id, {keepDesign:Boolean(s0)}); s.hookPicked = '';
    if (s.reference) matchReference(p, s);
    plan.rebuildSounds(p);
    if (intake.prompt.trim()) { const result = plan.quickChange(p, intake.prompt); if (result.left.length) { s.messages.start = result.left.join('. '); link.outbox.push({step:'start', text:intake.prompt.trim(), time:0}); } if (result.done.length) log(result.done.join(' · ')); }
    studio.refresh(); void studio.save(); buildLog.at(-1).state = 'done'; render(); await wait(500); intake.stage = 'drop'; view = 'hook'; render();
  } catch (error) { console.error(error); buildLog.push({text:error.message, state:'warn'}); render(); root.querySelector('.building')?.append(button('Try again', () => { intake.stage = 'drop'; render(); }, 'primary')); }
}
function matchReference(p, s) { plan.setColour(p, 'reference'); s.look = s.reference.look; if (!s.accentLocked) s.accent = plan.looks[s.look].accent; s.zoom = {fast:'strong', medium:'medium', calm:'subtle'}[s.reference.pace]; }

// ---------- 1 Hook ----------
let hookLimit = 21;
function hookView(body) {
  const p = studio.project, s = S(), ranked = plan.rankHooks(p, {niche:s.niche, reference:s.reference}), chosen = s.hook.id && plan.hookById(s.hook.id), usingReference = s.hookPicked === 'reference';
  const confirm = () => { edit((project, state) => { if (!state.done.includes('hook')) { plan.planStoryboard(project, {level:state.level}); } plan.rebuildSounds(project); }, {quiet:true}); finish('hook'); };
  const pick = (item, asReference = false) => { edit((project, state) => { plan.applyHook(project, item.id); state.hookPicked = asReference ? 'reference' : item.id; if (asReference) matchReference(project, state); plan.rebuildSounds(project); }); say(`${asReference ? 'Your reference look' : item.name} is on.`); };
  const top = ranked[0], level = plan.levels.find(item => item.id === s.level);
  body.append(title(1, 'Pick your', 'hook', 'The first three seconds, shown on your own face. Best fits first.', el('label.field', 'Niche', el('select', {ariaLabel:'Niche', onchange:event => edit((_, state) => { state.niche = event.target.value; })}, niches.map(([id, name]) => el('option', {value:id, selected:id === s.niche}, name))))),
    el('section.card.levelbar', el('div', el('span.mono', 'EDITING LEVEL'), el('p', el('b', level.name), ' ', level.text)), chips(levels.map(item => [item.id, item.name]), s.level, id => edit((project, state) => { state.level = id; plan.planStoryboard(project, {level:id}); plan.rebuildSounds(project); }))),
    el('section.banner', el('div', el('span.mono', 'STEP 1'), el('b', 'Pick your hook first. It decides the look of your whole video.'), el('p', s.done.includes('hook') ? 'You can change it any time. Your storyboard stays.' : 'Only this step is open for now. The rest opens once you confirm.')), button(`Confirm ${usingReference ? 'your reference look' : chosen?.name || ''} → build my edit`, confirm, 'primary', {disabled:!chosen})));
  if (s.reference) {
    const near = ranked.find(item => item.look === s.reference.look) || top;
    body.append(el('section.card.reference', {data:{on:String(usingReference)}}, el('div.frames', s.reference.frames.map(src => el('img', {src, alt:'Frame from your reference'}))), el('div', el('span.mono.accent', 'RECOMMENDED · YOUR REFERENCE'), el('h2', 'Same as your ', el('em', 'reference')), el('p', `Matched from its colour, contrast and pace: ${s.reference.pace}, ${s.reference.cutsPerMinute} cuts a minute. Your footage is graded toward it.`), el('p.soft', `Look: ${plan.looks[s.reference.look].name} · Hook: ${near.name}`), button(usingReference ? '✓ Your hook' : 'Use my reference', () => pick(near, true), usingReference ? 'chosen' : 'primary'))));
  }
  const grid = el('div.hooks'); body.append(el('h2.sub', s.reference ? 'Or pick another hook ' : 'All hooks ', el('em', 'best fits first')), grid);
  const pictures = [];
  for (const item of ranked.slice(0, hookLimit)) {
    const mine = !usingReference && s.hook.id === item.id, thumb = surface(270, 270 * studio.canvas.height / studio.canvas.width); pictures.push([thumb, item]);
    const badge = item.rank === 1 ? 'BEST FIT' : item.rank < 4 ? `#${item.rank} FIT` : item.signature ? 'SIGNATURE' : '';
    grid.append(el('article.hook', {data:{on:String(mine), id:item.id}, onmouseenter:() => animate(thumb, item), onmouseleave:() => { hoverStop?.(); hoverStop = null; }}, el('div.shot', thumb, badge ? el('span.badge', {data:{first:String(item.rank === 1)}}, badge) : null), el('b', item.name), el('p.why', item.reason), el('p', item.text), el('dl', el('dt', 'LOOK'), el('dd', plan.looks[item.look].name), item.needs ? [el('dt', 'NEEDS'), el('dd', item.needs)] : null), button(mine ? '✓ Your hook' : 'Use this hook', () => pick(item), mine ? 'chosen' : '')));
  }
  if (ranked.length > hookLimit) body.append(el('div.row.center', button(`Show all ${ranked.length} hooks`, () => { hookLimit = 99; render(); })));
  body.append(askBox('hook'));
  const ready = baseFrame().then(async frame => { if (!frame) return null; for (const [canvas, item] of pictures) { if (!canvas.isConnected) return null; paintHook(canvas, frame, item); await wait(0); } return frame; });
  function animate(canvas, item) { hoverStop?.(); let live = true; hoverStop = () => { live = false; void ready.then(frame => frame && paintHook(canvas, frame, item)); }; const from = performance.now(); void ready.then(frame => { const tick = now => { if (!live || !frame || !canvas.isConnected) return; paintHook(canvas, frame, item, (now - from) / 1000 % 2.8); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); }
}

// ---------- 2 Trim ----------
const peaksCache = new Map();
async function peaksFor(asset) { if (!peaksCache.has(asset.id)) peaksCache.set(asset.id, studio.decodeAudioAsset(asset).then(buffer => ({mono:mixToMono(buffer), rate:buffer.sampleRate})).catch(() => null)); return peaksCache.get(asset.id); }
/** Draw the voice of the current cut on a canvas. */
export async function drawWave(canvas, color = '#e5202f') {
  const ctx = canvas.getContext('2d'), total = Math.max(.1, studio.total), h = canvas.height;
  for (const clip of studio.project.clips) { const asset = studio.assets.get(clip.asset), sound = asset?.kind === 'video' && await peaksFor(asset); if (!sound) continue; const x = clip.start / total * canvas.width, w = clip.length / total * canvas.width, count = Math.max(1, Math.floor(w / 3)), values = waveformPeaks(sound.mono, sound.rate, count, clip.offset, clip.offset + clip.length * (clip.speed || 1)), top = Math.max(.05, ...values); ctx.fillStyle = color; for (let i = 0; i < count; i++) { const v = Math.max(1, values[i] / top * h * .86); ctx.fillRect(x + i * 3, (h - v) / 2, 2, v); } }
}
export function ripple(fn, done) { let changed = false; edit(p => { const before = structuredClone(p.clips), next = fn(p); if (!next || JSON.stringify(next) === JSON.stringify(before)) return; p.clips = next; plan.rippleProject(p, before); plan.rebuildSounds(p); changed = true; }); if (changed && done) say(done); return changed; }
async function cutQuiet(gap) {
  say('Listening for quiet parts…'); const map = new Map();
  for (const id of new Set(studio.project.clips.map(clip => clip.asset))) { const asset = studio.assets.get(id), sound = asset?.kind === 'video' && await peaksFor(asset); if (!sound) continue; const top = Math.max(...waveformPeaks(sound.mono, sound.rate, 400)), threshold = Math.max(-50, Math.min(-22, 20 * Math.log10(Math.max(.01, top)) - 30)); map.set(id, findSilences(sound.mono, sound.rate, {threshold, minSilence:gap, padding:.08})); }
  const before = studio.total; if (!ripple(p => cutSilences(p.clips, map, {makeId:() => crypto.randomUUID()}).clips)) return say('No quiet parts that long. Your cut is already tight.');
  say(`Cut ${(before - studio.total).toFixed(1)} s of silence. Captions and storyboard moved with it.`);
}
const firstWord = () => plan.wordsOf(studio.project)[0]?.start || 0;
const startOnFirstWord = () => ripple(q => plan.trimClip(q.clips, q.clips[0].id, 'left', Math.max(0, firstWord() - .06)), 'The video now starts on your first word.');
const backToOriginal = () => { edit((q, state) => { const before = q.clips; q.clips = structuredClone(state.original); plan.rippleProject(q, before); if (state.originalTitles) q.titles = structuredClone(state.originalTitles); plan.planStoryboard(q, {level:state.level}); plan.rebuildSounds(q); }); say('Your original take is back, with a fresh storyboard.'); };
function trimView(body) {
  const p = studio.project, s = S(), total = studio.total, first = plan.wordsOf(p)[0]?.start || 0, wave = surface(1400, 130), strip = el('div.strip');
  void drawWave(wave);
  for (const line of s.lines) strip.append(el('button', {style:{flex:String(line.length)}, data:{framing:line.framing}, title:`${line.title} · ${clock(line.start)}`, onclick:() => jump(line.start)}, line.framing));
  const head = el('i.head'); studio.onDraw = time => { head.style.left = time / Math.max(.1, studio.total) * 100 + '%'; };
  const jump = time => studio.seek(time);
  body.append(title(2, 'Trim the', 'dead air', 'Cut the quiet parts and start on the first word. Captions and storyboard follow.', button('Next: storyboard →', () => finish('trim'), 'primary')),
    el('div.stats', [['ORIGINAL', (s.originalLength || total).toFixed(1) + ' s'], ['AFTER TRIMS', total.toFixed(1) + ' s'], ['STORYBOARD', s.lines.length + ' lines']].map(([a, b]) => el('div.card', el('span.mono', a), el('b', b)))),
    el('div.trim', el('section.card', el('div.row.between', el('span.mono', `TRIM · YOUR CUT · ${p.clips.length} ${p.clips.length === 1 ? 'PIECE' : 'PIECES'}${first < .15 ? ' · TIGHT HOOK' : ''}`), player()),
      el('div.wave', {onclick:event => { const box = event.currentTarget.getBoundingClientRect(); jump((event.clientX - box.left) / box.width * studio.total); }}, wave, p.clips.slice(1).map(clip => el('i.cut', {style:{left:clip.start / total * 100 + '%'}})), head),
      el('span.mono', `${s.lines.length} LINES · YOUR FRAMINGS`), strip, el('div.legend', framings.map(item => el('span', el('b', {data:{framing:item.id}}, item.id), item.name))),
      el('div.row', button('Cut silences', () => cutQuiet(.45), 'primary'), button('Cut tighter', () => cutQuiet(.28)), button('Start on the first word', startOnFirstWord, '', {disabled:first < .15}), button('Split at playhead', () => ripple(q => plan.splitClip(q.clips, studio.position), 'Split.')), button('Back to the original', backToOriginal, 'ghost', {disabled:!s.original}))),
      stage('small')),
    el('section.card', el('h3', 'Pieces'), el('div.pieces', p.clips.map((clip, i) => { const room = studio.assets.get(clip.asset)?.duration || Infinity; return el('div.piece', el('b', String(i + 1)), el('span', `${clock(clip.start)} · ${clip.length.toFixed(1)} s`), el('span.nudge', 'Start', button('−', () => ripple(q => plan.trimClip(q.clips, clip.id, 'left', -.1, room)), '', {title:'Start 0.1 s earlier'}), button('+', () => ripple(q => plan.trimClip(q.clips, clip.id, 'left', .1, room)), '', {title:'Start 0.1 s later'})), el('span.nudge', 'End', button('−', () => ripple(q => plan.trimClip(q.clips, clip.id, 'right', -.1, room)), '', {title:'End 0.1 s earlier'}), button('+', () => ripple(q => plan.trimClip(q.clips, clip.id, 'right', .1, room)), '', {title:'End 0.1 s later'})), button('Play', async () => { studio.stop(); studio.seek(clip.start); await studio.play(); }), button('Remove', () => ripple(q => plan.removeClip(q.clips, clip.id), 'Piece removed.'), 'ghost', {disabled:p.clips.length < 2})); }))), askBox('trim'));
}

// ---------- Preview stage ----------
/** The one live canvas, moved into the current screen. */
export function stage(size = '', extra) {
  const guides = document.getElementById('guides') || stage.guides; stage.guides = guides;
  const box = el('div.stage' + (size ? '.' + size : ''), {data:{ratio:studio.project.ratio}, ondblclick:() => studio.play()}, studio.canvas, guides, extra); box.style.setProperty('--ratio', studio.canvas.width / studio.canvas.height); return box;
}
function player(full = false) {
  const time = el('span.mono.time'), play = button('▶ Play', () => studio.play(), 'play', {ariaLabel:'Play or pause'}), bar = full ? el('input.scrub', {type:'range', min:0, max:1000, step:1, ariaLabel:'Position', oninput:() => studio.seek(bar.value / 1000 * studio.total)}) : null;
  const before = studio.onDraw, show = at => { time.textContent = `${clock(at)} / ${clock(studio.total)}`; play.textContent = studio.playing ? '❚❚ Pause' : '▶ Play'; if (bar) bar.value = at / Math.max(.1, studio.total) * 1000; };
  queueMicrotask(() => { const old = studio.onDraw; studio.onDraw = at => { old?.(at); show(at); }; studio.onDraw(studio.position); }); void before;
  return el('div.player', full ? button('−3', () => studio.seek(studio.position - 3), 'ghost', {ariaLabel:'Back 3 seconds'}) : null, play, full ? button('+3', () => studio.seek(studio.position + 3), 'ghost', {ariaLabel:'Forward 3 seconds'}) : null, bar, time);
}
async function playRange(from, to) { studio.stop(); studio.seek(from); await studio.play(); const watch = () => { if (!studio.playing) return; if (studio.position >= to) { studio.stop(); studio.seek(from); return render(); } requestAnimationFrame(watch); }; watch(); }

// ---------- 3 Storyboard ----------
let openLine = null;
export function lineEditor(line, index, {compact = false} = {}) {
  const change = (fn, sounds = true) => edit((p, s) => { const mine = s.lines.find(item => item.id === line.id); fn(mine, p, s); if (sounds) plan.rebuildSounds(p); });
  const needsCard = ['B', 'C', 'D', 'E', 'F'].includes(line.framing), screens = [...studio.assets.values()].filter(asset => asset.kind !== 'audio' && !['cliffs', 'island', 'ocean'].includes(asset.id));
  const card = line.card || {type:'none', items:[]};
  return [el('div.framings', framings.map(item => el('button.letter', {ariaPressed:String(line.framing === item.id), title:`${item.id} · ${item.name}: ${item.text}`, data:{pick:String(line.pick === item.id), alt:String(line.alts.includes(item.id))}, onclick:() => change((mine, p) => plan.setFraming(p, mine.id, item.id))}, item.id, line.pick === item.id ? el('i') : null))),
    el('div.row', el('label.field', 'Camera', el('select', {onchange:event => change(mine => { mine.camera = event.target.value; })}, cameraMoves.map(([id, name]) => el('option', {value:id, selected:id === line.camera}, name)))),
      needsCard ? el('label.field', 'Card', el('select', {onchange:event => change(mine => { mine.card = {...plan.makeCard(plan.lineWords(studio.project, mine), 'F'), ...mine.card, type:event.target.value}; if (event.target.value === 'checklist' && !mine.card.items?.length) mine.card.items = plan.keywords(plan.lineWords(studio.project, mine), 4).map(key => key.text); })}, cardTypes.map(([id, name]) => el('option', {value:id, selected:id === card.type}, name)))) : null,
      ['B', 'C', 'D'].includes(line.framing) ? el('label.field', 'Screen', el('select', {onchange:async event => { if (event.target.value === 'add') { const asset = await pickFile('video/*,image/*'); if (asset) change(mine => { mine.screen = asset.id; }); else render(); } else change(mine => { mine.screen = event.target.value; }); }}, el('option', {value:''}, 'Card instead'), screens.map(asset => el('option', {value:asset.id, selected:asset.id === line.screen}, asset.name.slice(0, 28))), el('option', {value:'add'}, '+ Add a recording or image…'))) : null,
      line.framing === 'D' ? toggle('Cut me out', line.cutout, value => change(mine => { mine.cutout = value; }, false)) : null),
    needsCard && card.type !== 'none' ? el('div.row.cardtext', el('input', {value:card.text, ariaLabel:'Card text', placeholder:'Card text', onchange:event => change(mine => { mine.card.text = event.target.value; }, false)}), card.type === 'checklist' ? el('input', {value:(card.items || []).join(', '), ariaLabel:'List items', placeholder:'Items, separated by commas', onchange:event => change(mine => { mine.card.items = event.target.value.split(',').map(item => item.trim()).filter(Boolean).slice(0, 5); })}) : card.type !== 'comment' ? el('input', {value:card.sub || '', ariaLabel:'Small text', placeholder:'Small text', onchange:event => change(mine => { mine.card.sub = event.target.value; }, false)}) : null) : null,
    compact ? null : el('div.zooms', el('span.mono', 'ZOOM ON'), plan.lineWords(studio.project, line).filter((word, i, all) => plan.keywords(all, 7).some(key => key.start === word.start)).map(word => el('button.word', {ariaPressed:String(S().zooms.some(zoom => Math.abs(zoom.time - word.start) < .06)), onclick:() => change((_, p) => plan.toggleZoom(p, word))}, word.text.replace(/[.,!?;:]+$/, '')))),
    compact ? null : el('div.row.between', el('input.note', {value:line.note, placeholder:'Note for Claude about this line (optional)', ariaLabel:`Note for line ${index + 1}`, onchange:event => { change(mine => { mine.note = event.target.value; }, false); if (event.target.value.trim()) { link.outbox.push({step:'storyboard', line:index + 1, text:event.target.value.trim(), time:line.start}); void sync(); } }}), button('▶ Review this line', () => { openLine = line.id; render(); void playRange(line.start, line.start + line.length); }, 'ghost'))];
}
async function pickFile(accept, place = false) { return new Promise(resolve => { const input = el('input', {type:'file', accept, onchange:async () => { try { resolve(await studio.importAsset(input.files[0], input.files[0].name, {place})); } catch (error) { say(error.message); resolve(null); } }, oncancel:() => resolve(null)}); input.click(); }); }
function storyView(body) {
  const p = studio.project, s = S(), pictures = [];
  body.append(title(3, 'Your', 'storyboard', 'Every line has a framing. The yellow dot is the recommendation, dashed letters are good alternatives. One tap changes it.', button('See it live in Review →', () => { finish('storyboard'); }, 'primary')),
    el('div.legendcards', framings.map(item => el('div.card', el('b', {data:{framing:item.id}}, item.id), el('span', el('strong', item.name), item.text)))));
  if (!plan.captionCues(p).length) body.append(el('section.banner', el('div', el('b', 'No words yet'), el('p', 'The storyboard is planned from what you say. Listen again, or paste your script.')), button('Listen again', async () => { say('Listening…'); await studio.transcribe(); edit(q => { plan.planStoryboard(q); plan.rebuildSounds(q); }); say(studio.status()); }, 'primary', {disabled:config.static}), button('Paste my script', () => { const text = prompt('Paste what you say in the video'); if (text) edit(q => { q.titles = q.titles.filter(cue => !cue.automatic).concat(plan.captionsFromScript(text, studio.total)); plan.planStoryboard(q); plan.rebuildSounds(q); }); })));
  if (s.messages.start || s.messages.storyboard) body.append(el('section.banner.idea', el('div', el('span.mono', 'YOUR IDEA'), el('p', s.messages.start || s.messages.storyboard))));
  const live = el('div.livebox', stage('small'), player(), el('div.jump', el('span.mono', 'LINE BY LINE · TAP TO JUMP'), s.lines.map((line, i) => el('button', {onclick:() => { studio.seek(line.start + Math.min(.6, line.length / 2)); root.getElementById('line-' + line.id)?.scrollIntoView({block:'center', behavior:'smooth'}); }}, el('b', {data:{framing:line.framing}}, line.framing), `${i + 1} ${line.title}`))));
  const list = el('div.lines'); let section = '';
  s.lines.forEach((line, i) => {
    if (line.section !== section) { section = line.section; const group = s.lines.filter((item, n) => n >= i && item.section === section), last = group.at(-1); list.append(el('h2.sub', i ? '' : 'Hook ', el('em', i ? section : 'the hook'), el('span.mono', `${clock(line.start)} – ${clock(last.start + last.length)}`))); }
    const words = plan.lineWords(p, line), keys = plan.keywords(words, 3).map(key => key.start), shot = el('div.shot', el('span.letter-tag', {data:{framing:line.framing}}, line.framing)); pictures.push([line, shot]);
    list.append(el('article.line', {id:'line-' + line.id, data:{on:String(openLine === line.id)}}, shot, el('div', el('div.row.between', el('span.mono', `${clock(line.start)} – ${clock(line.start + line.length)}`), el('span.tag', {data:{framing:line.framing}}, framings.find(item => item.id === line.framing).tag)), el('h3', line.title), el('p.quote', '“', words.map(word => [keys.includes(word.start) ? el('mark', word.text) : word.text, ' ']), '”'), el('p.soft', el('b', 'Why: '), plan.whyOf(line)), lineEditor(line, i))));
  });
  body.append(el('div.board', list, live), askBox('storyboard'), el('div.sticky', button('Review this storyboard live →', () => finish('storyboard'), 'primary')));
  const at = studio.position;
  void capture(pictures.map(([line]) => Math.min(line.start + Math.max(.9, line.length * .6), line.start + line.length - .05)), 200, (canvas, i) => { pictures[i][1].querySelector('canvas')?.remove(); pictures[i][1].prepend(canvas); }).then(() => { if (view === 'storyboard' && !studio.playing) studio.seek(at); });
}

// ---------- 4 Design & Sound ----------
export async function setMusic(kind, value) {
  if (kind === 'none') return edit(p => { p.sounds = (p.sounds || []).filter(cue => !cue.music); });
  say('Preparing the music…'); let asset;
  try {
    if (kind === 'bed') { const bed = musicBeds.find(item => item.id === value), file = new File([wavOf(await renderBed(value, studio.total + .5))], bed.name + '.wav', {type:'audio/wav'}); asset = await studio.importAsset(file, bed.name, {place:false}); }
    if (kind === 'library') { const blob = await fetch(`/api/asset-library/${value.id}`).then(response => { if (!response.ok) throw new Error('This track cannot be opened.'); return response.blob(); }); asset = await studio.importAsset(new File([blob], value.title, {type:'audio/mpeg'}), value.title, {place:false}); }
    if (kind === 'file') asset = await pickFile('audio/*');
  } catch (error) { return say(error.message); }
  if (!asset) return; await studio.decodeAudioAsset(asset).catch(() => {});
  if (studio.busy) return say('A render is running. Pick the music again when it is done.');
  const bpm = kind === 'bed' ? musicBeds.find(item => item.id === value)?.bpm : undefined;
  edit(p => { const gain = plan.musicCue(p)?.gain ?? .18; p.sounds = (p.sounds || []).filter(cue => !cue.music); p.sounds.push({id:crypto.randomUUID(), sound:'file', music:true, ...(bpm ? {bpm} : {}), asset:asset.id, assetName:asset.name, start:0, length:Math.min(asset.duration, studio.total), fullLength:asset.duration, gain, duck:true, duckLevel:.6, fadeIn:.2, fadeOut:Math.min(1.2, studio.total / 4)}); });
  say(`${asset.name} is on, quieter while you talk.`);
}
async function beatSync() {
  const cue = plan.musicCue(studio.project); if (!cue) return say('Add music first.'); const buffer = await studio.decodeAudioAsset(studio.assets.get(cue.asset)).catch(() => null); if (!buffer) return say('This track cannot be read.');
  const found = detectOnsets(mixToMono(buffer), buffer.sampleRate).filter(time => time < studio.total), guess = cue.bpm || estimateTempo(found), bpm = Math.round(guess?.bpm || guess || 0);
  // Our own tracks have a known tempo, so their beat grid is exact. Other tracks use the hits heard in them.
  const onsets = cue.bpm ? Array.from({length:Math.floor((studio.total - cue.start) * cue.bpm / 60)}, (_, i) => cue.start + i * 60 / cue.bpm) : found, reach = bpm ? Math.min(.35, 31 / bpm) : .2; let moved = 0;
  if (!onsets.length) return say('No clear beat in this track.');
  edit((p, s) => { p.onsets = onsets; p.tempo = bpm || undefined; for (const zoom of s.zooms) { const time = nearestOnset(zoom.time, onsets, reach); if (time !== null) { zoom.time = time; moved++; } } plan.rebuildSounds(p); });
  say(`${bpm ? bpm + ' BPM. ' : ''}${moved} of ${studio.project.studio.zooms.length} zooms and their sounds now land on the beat.`);
}
let library = null;
function designView(body) {
  const p = studio.project, s = S(), c = s.captions, hookStyle = hookStyles.find(item => item.id === s.hook.style) || hookStyles.at(-1), music = plan.musicCue(p), captionsOnly = fn => edit((_, state) => { fn(state.captions, state); });
  const counts = {fewer:plan.planSounds(p, 'fewer').length, more:plan.planSounds(p, 'more').length}, clip = p.clips.find(item => studio.position >= item.start && studio.position < item.start + item.length) || p.clips[0];
  const text = (i, label) => el('label.field.grow', label, el('input', {value:s.hook.text[i] || '', data:{keep:'hook' + i}, oninput:event => { if (!event.target.recorded) { studio.recordEdit(); event.target.recorded = true; } s.hook.text[i] = event.target.value; studio.draw(); }, onchange:() => void studio.save()}));
  const colours = el('div.colours'), addColour = (id, name) => { const slot = el('button.colour', {ariaPressed:String(s.colour === id), onclick:() => edit(q => plan.setColour(q, id)), data:{id}}, el('span.shot'), name); colours.append(slot); return [slot.firstChild, id]; };
  const pictures = [...(s.reference?.grade ? [['reference', 'Your reference']] : []), ...colourLooks.map(item => [item.id, item.name])].map(([id, name]) => addColour(id, name)), films = el('div.colours'), filmPictures = studio.filmGrades.map(([name]) => { const slot = el('button.colour', {ariaPressed:String(s.colour === name), onclick:() => edit(q => plan.setColour(q, name))}, el('span.shot'), name); films.append(slot); return [slot.firstChild, name]; });
  const paint = list => baseFrame().then(async frame => { if (frame) for (const [slot, id] of list) { if (!slot.isConnected) return; if (!slot.firstChild) slot.append(gradeThumb(frame, id, s.reference?.grade)); await wait(0); } });
  const section = (name, accent, ...rest) => el('section.card', el('h2', name, ' ', el('em', accent)), ...rest);
  const label = name => el('span.mono', name), more = (name, ...rest) => el('details.card', {open:openMore.has(name), ontoggle:event => { event.target.open ? openMore.add(name) : openMore.delete(name); if (event.target.open && name.startsWith('20')) void paint(filmPictures); }}, el('summary', name), ...rest);
  body.append(title(4, 'Design &', 'sound', 'Change anything. The preview is the real video, so what you see is what you get.', el('div.row', button('♪ Jump to sound', () => root.getElementById('sound').scrollIntoView({behavior:'smooth'}), 'ghost'), button('Review it all →', () => finish('design'), 'primary'))),
    el('div.design', el('aside.livebox', el('span.live', 'LIVE PREVIEW'), stage(), player(true), el('p.soft', {role:'status'}, 'Live preview updated')), el('div.stack',
      section('Hook text', 'first 3 seconds', el('p.tip', el('b', 'TIP'), ' Three words or fewer read fastest. The big word sits behind your head.'), label('STYLE'), chips(hookStyles.map(item => [item.id, item.name]), s.hook.style, id => edit((q, state) => { state.hook.style = id; state.hook.extra = id === 'none' ? state.hook.extra : ''; state.hook.effect = ''; const fresh = plan.hookText(q, id); state.hook.text = fresh.map((value, i) => state.hook.text[i] || value); })),
        hookStyle.fields.length ? el('div.row', hookStyle.fields.map((name, i) => text(i, name))) : null, slider('Size', s.hook.size, .5, 1.6, .05, v => { s.hook.size = v; }), slider('Length', s.hook.length, 1, 5, .1, v => { s.hook.length = v; }, v => v.toFixed(1) + ' s'), button('▶ Play the hook', () => playRange(0, s.hook.length + .2))),
      section('Captions', 'every word', toggle('Show captions', c.on, value => captionsOnly(q => { q.on = value; })), label('STYLE'), chips([...captionStyles.map(item => [item.id, item.name]), ...(p.captionKit ? [['template', 'From template']] : [])], c.style, id => captionsOnly(q => { q.style = id; })), label('MOTION'), chips(captionMotions, c.motion, id => captionsOnly(q => { q.motion = id; })), slider('Size', c.size, .5, 2, .05, v => { c.size = v; }), slider('Height', c.y, .1, .9, .01, v => { c.y = v; }),
        el('div.row', el('label.field', 'Text colour', el('input', {type:'color', value:c.color, onchange:event => captionsOnly(q => { q.color = event.target.value; })})), el('label.field', 'Accent colour', el('input', {type:'color', value:c.accent || s.accent, onchange:event => captionsOnly((q, state) => { q.accent = state.accent = event.target.value; state.accentLocked = true; })})))),
      section('Camera &', 'face', label('ZOOM MOMENTS'), chips([['off', 'Off'], ['subtle', 'Subtle'], ['medium', 'Medium'], ['strong', 'Strong']], s.zoom, id => edit((q, state) => { state.zoom = id; plan.rebuildSounds(q); })), el('p.soft', `${s.zoom === 'off' ? 0 : s.zooms.length} zooms on key words. Pick the words in the storyboard.`)),
      section('Colour', 'your own frame', colours),
      el('section.card', {id:'sound'}, el('h2', 'Sound ', el('em', 'and music')), label('HOW MANY SOUND EFFECTS?'), el('div.levels', [['fewer', 'Fewer', 'Key moments', true], ['more', 'More', 'Full sound design'], ['off', 'Off', 'Voice and music only']].map(([id, name, note, best]) => el('button.level', {ariaPressed:String(s.sfx.amount === id), onclick:() => edit((q, state) => { state.sfx.amount = id; plan.rebuildSounds(q); })}, el('b', name, id === 'off' ? '' : ' · ' + counts[id]), best ? el('small', 'RECOMMENDED') : null, el('span', note)))),
        slider('Effects volume', s.sfx.volume, 0, 1, .05, v => { const k = v / Math.max(.01, s.sfx.volume); s.sfx.volume = v; for (const cue of p.sounds) if (cue.flow) cue.gain = Math.min(1, cue.gain * k); }), label('MUSIC'), chips([['none', 'No music'], ...musicBeds.map(bed => [bed.id, `${bed.name} · ${bed.mood}`]), ['file', '+ My own track']], music ? musicBeds.find(bed => bed.name === music.assetName)?.id || 'file' : 'none', id => setMusic(id === 'none' ? 'none' : id === 'file' ? 'file' : 'bed', id)),
        music ? [el('p.soft', '♪ ', music.assetName), slider('Music volume', music.gain, 0, 1, .01, v => { music.gain = v; }), el('div.row', button('Sync zooms to the beat', beatSync), button('♪ Hear it', () => studio.play(), 'ghost'))] : null,
        config.assetLibraryReady ? button(library ? 'Refresh my music library' : 'Browse my music library', async () => { library = await fetch('/api/asset-library?kind=music&pageSize=24').then(response => response.json()).then(data => data.items); render(); }, 'ghost') : null, library ? el('div.chips', library.map(item => el('button.chip', {onclick:() => setMusic('library', item)}, item.title))) : null),
      more(`${effects.length} video effects`, el('p.soft', 'Adds the effect for 2 seconds at the playhead. Tap it again to remove it.'), chips(effects.map(item => [item.id, item.name]), clip?.effect, id => edit(q => { const mine = q.clips.find(item => item.id === clip.id); if (mine.effect === id) { delete mine.effect; delete mine.effectStart; delete mine.effectDuration; } else Object.assign(mine, {effect:id, effectStart:Math.max(0, studio.position - mine.start), effectDuration:2}); }))),
      more('20 film grades', films),
      more(`${studio.soundStyles.length} single sounds`, el('p.soft', 'Adds the sound at the playhead.'), chips(studio.soundStyles.map(item => Array.isArray(item) ? item : [item.id, item.name]), '', id => { edit(q => { q.sounds = [...(q.sounds || []), {...soundCue(id, studio.position), gain:.4}]; }); say('Sound added.'); })),
      more('Templates', el('p.soft', 'A full look from our library: captions, layers and layout.'), chips(studio.templates.map(item => [item.id, item.name]), '', id => { studio.applyTemplate(id); edit((q, state) => { if (q.captionKit) state.captions.style = 'template'; }); say('Template applied.'); }), el('p.soft', 'Studio Kinetic and Effect Reel need the motion engine. Ask Claude: “make this a Studio Kinetic reel”.')),
      askBox('design'))));
  void paint(pictures); if (openMore.has('20 film grades')) void paint(filmPictures);
}
const openMore = new Set();

// ---------- 5 Review ----------
let original = false;
function reviewView(body) {
  const p = studio.project, s = S(), total = Math.max(.1, studio.total), music = plan.musicCue(p), sfx = (p.sounds || []).filter(cue => !cue.music), pct = time => time / total * 100 + '%';
  const lane = (name, items, kind) => el('div.lane', el('span', name), el('div', items.map(([start, length, text]) => el('i', {data:{kind}, style:{left:pct(start), width:length ? pct(length) : '3px'}, title:text}, length > total * .06 ? text : ''))));
  const head = el('i.head'); studio.onDraw = time => { head.style.left = pct(time); const now = root.getElementById('noteat'); if (now) now.textContent = clock(time); };
  const raw = el('video.raw', {src:studio.assets.get(p.clips[0]?.asset)?.url || '', controls:true, playsInline:true}), area = el('textarea', {rows:2, placeholder:'Write it in your own words. It goes to Claude with your next send.', ariaLabel:'Note at this moment'});
  const zones = safeZoneOptions.map(([id, name]) => el('option', {value:id, selected:id === (p.safeZone || 'none')}, name));
  body.append(title(5, 'Review it', 'live', 'Play it through. Leave a note at any moment.'),
    el('div.design', el('aside.livebox', chips([['edit', 'Edit'], ['original', 'Original']], original ? 'original' : 'edit', id => { original = id === 'original'; studio.stop(); render(); }), original ? el('div.stage', {data:{ratio:p.ratio}, style:{'--ratio':String(studio.canvas.width / studio.canvas.height)}}, raw) : stage(), original ? null : player(true), el('p.soft', `Your voice ${p.clips.some(clip => !clip.muteSource) ? '✓' : 'is off'} · ${sfx.length} sound effects · music: ${music?.assetName || 'none'}`), el('label.field', 'Safe zones', el('select', {onchange:event => edit(q => { q.safeZone = event.target.value; })}, zones))),
      el('div.stack', el('section.card.overview', {onclick:event => { const box = event.currentTarget.querySelector('.lane div').getBoundingClientRect(); if (event.clientX > box.left) studio.seek((event.clientX - box.left) / box.width * total); }}, lane('Hook', s.hook.id ? [[0, s.hook.length, plan.hookById(s.hook.id)?.name]] : [], 'hook'), lane('Framing', s.lines.map(line => [line.start, line.length, line.framing]), 'framing'), lane('Captions', s.captions.on ? plan.captionCues(p).map(cue => [cue.start, cue.length, cue.text]) : [], 'caption'), lane('Zooms', s.zoom === 'off' ? [] : s.zooms.map(zoom => [zoom.time, zoom.length, zoom.word]), 'zoom'), lane('Effects', sfx.map(cue => [cue.hitAt ?? cue.start, 0, cue.sound]), 'sfx'), lane('Music', music ? [[music.start, Math.min(music.length, total), '♪ ' + music.assetName]] : [], 'music'), el('div.over', head)),
        el('section.card', el('h3', '✎ Add a note at this moment ', el('span.mono', {id:'noteat'}, clock(studio.position))), area, el('div.row', button('Save note', () => { if (addNote(area.value)) render(); }, 'primary'), el('span.soft', `${s.notes.length} ${s.notes.length === 1 ? 'note' : 'notes'}`)), el('ul.notes', s.notes.map(note => el('li', button(clock(note.time), () => studio.seek(note.time), 'mono'), el('span', note.text), button('Remove', () => edit((_, state) => { state.notes = state.notes.filter(item => item.id !== note.id); }), 'ghost'))))),
        askBox('review'), el('section.banner', el('div', el('b', 'Happy with it?'), el('p', 'Next I render a real prototype and check every frame before you see it.')), button('Approve → make my prototype', () => { S().done.includes('review') || S().done.push('review'); S().step = view = 'prototype'; render(); void makePrototype(); }, 'primary')))));
}
export function addNote(text, time = studio.position) { const clean = text.trim(); if (!clean) return false; edit((_, s) => { s.notes.push({id:crypto.randomUUID(), time, text:clean}); s.notes.sort((a, b) => a.time - b.time); }, {quiet:true}); link.outbox.push({step:view, time, text:clean}); void sync(); say(link.on ? 'Note saved and sent to Claude.' : 'Note saved.'); return true; }

// ---------- Renders ----------
function progressView(kind) {
  const label = el('b', 'Preparing…'), bar = el('i'), detail = el('p.soft'), sheet = el('div.sheet', Array.from({length:16}, () => el('div.tile')));
  job = {kind, update({phase, done, total, thumbs = []}) { const part = total ? done / total : 0; label.textContent = `${phase} ${Math.floor(part * 100)}%`; bar.style.width = part * 100 + '%'; detail.textContent = total > 1 ? `${done} of ${total} frames painted and checked` : ''; thumbs.forEach((thumb, i) => { const tile = sheet.children[i]; if (tile && !tile.firstChild) tile.append(el('img', {src:thumb.url, alt:`Frame at ${clock(thumb.time)}`}), el('span', {data:{ok:String(thumb.ok)}}, thumb.ok ? '✓' : '!')); }); }};
  return el('section.card.rendering', el('span.mono', kind === 'final' ? `${S().source?.width || ''}×${S().source?.height || ''} · ${S().source?.fps || 30} FPS · FULL QUALITY` : 'PROTOTYPE · RENDERED 1080P'), el('h2', label), el('div.bar', bar), detail, sheet, button('Cancel', () => studio.cancelRender(), 'ghost'));
}
const cleanUrl = item => { if (item?.url) URL.revokeObjectURL(item.url); };
async function makePrototype() {
  const canvas = studio.canvas, portrait = canvas.height >= canvas.width, scale = 1080 / (portrait ? canvas.width : canvas.height); render(); const box = root.querySelector('.fl-body'); box.replaceChildren(title(6, 'Making your', 'prototype', 'A real render. Every frame is checked before you see it.'), progressView('prototype')); scrollTo(0, 0);
  try { const result = await studio.renderVideo({width:Math.round(canvas.width * scale), height:Math.round(canvas.height * scale), fps:30, bitrate:9e6, onProgress:value => job?.update(value)}); cleanUrl(prototype); const s = S(); s.prototype = {version:(s.prototype?.version || 0) + 1, frames:result.frames, problems:result.problems.length}; prototype = {...result, url:URL.createObjectURL(result.blob), stamp:JSON.stringify([studio.project.clips, studio.project.titles, studio.project.sounds, {...s, step:0, done:0, prototype:0, messages:0}])}; void studio.save(); await wait(900); }
  catch (error) { say(error.name === 'AbortError' ? 'Render cancelled.' : error.message); }
  job = null; if (view === 'prototype') { render(); scrollTo(0, 0); }
}

// ---------- 6 Prototype ----------
let rendered = false;
function prototypeView(body) {
  if (studio.busy) return; const s = S();
  body.append(title(6, 'Prototype', 'fine-tune', 'Click anything on the timeline to change it. Drag to move, pull the edges to trim.', button('Approve → render my final', () => { S().done.includes('prototype') || S().done.push('prototype'); S().step = view = 'final'; render(); void makeFinal(); }, 'primary')));
  if (prototype) body.append(el('section.card.checked', el('div', el('span.mono', `PROTOTYPE V${s.prototype.version} · RENDERED 1080P`), el('b', prototype.problems.length ? `${prototype.problems.length} of ${prototype.checked} frames need a look` : `All ${prototype.checked} frames checked ✓`), prototype.problems.length ? el('p', prototype.problems.slice(0, 4).map(item => `${item.kind} at ${clock(item.time)}`).join(' · ')) : null), el('div.sheet.small', prototype.thumbs.map(thumb => el('button.tile', {onclick:() => studio.seek(thumb.time), title:clock(thumb.time)}, el('img', {src:thumb.url, alt:`Frame at ${clock(thumb.time)}`}), el('span', {data:{ok:String(thumb.ok)}}, thumb.ok ? '✓' : '!')))), button('Render it again', makePrototype)));
  else body.append(el('section.banner', el('div', el('b', 'No render in this session yet'), el('p', 'The timeline below is live. Render to check every frame.')), button('Render the prototype', makePrototype)));
  const show = rendered && prototype, preview = show ? el('div.stage', {data:{ratio:studio.project.ratio}, style:{'--ratio':String(prototype.width / prototype.height)}}, el('video.raw', {src:prototype.url, controls:true, playsInline:true})) : stage();
  const {inspector, timeline} = timelineView({edit, ripple, say, slider, lineEditor, addNote, setMusic, render, play:() => studio.play(), send, drawWave, el});
  body.append(el('div.proto', el('aside.livebox', chips([['live', 'Live preview'], ['rendered', prototype ? `Rendered v${s.prototype.version}` : 'Rendered']], show ? 'rendered' : 'live', id => { if (id === 'rendered' && !prototype) return say('Render the prototype first.'); studio.stop(); rendered = id === 'rendered'; render(); }), preview, show ? null : player(true)), el('div.stack', inspector, quickBox(), askBox('prototype'))), timeline);
}
function quickBox() { const input = el('input', {placeholder:'make the captions yellow', ariaLabel:'Quick change', data:{keep:'quick'}, onkeydown:event => { if (event.key === 'Enter') { event.preventDefault(); go(); } }}); const go = () => { const result = send(input.value); if (!result) return; render(); say(result.text); }; return el('section.card', el('h3', 'Quick change ', el('em', 'plain words')), el('div.row', el('div.grow', input), button('Apply', go, 'primary'))); }

// ---------- 7 Final ----------
async function makeFinal() {
  const box = root.querySelector('.fl-body');
  try {
    const info = await studio.sourceInfo(); S().source = {width:info.width, height:info.height, fps:info.fps, bitrate:info.bitrate}; box.replaceChildren(title(7, 'Rendering your', 'final', 'Same size, frame rate and quality as your footage. Keep this tab open.'), progressView('final')); scrollTo(0, 0);
    const result = await studio.renderVideo({width:info.width, height:info.height, fps:info.fps, bitrate:info.bitrate, onProgress:value => job?.update(value)}); cleanUrl(final); final = {...result, source:info, url:URL.createObjectURL(result.blob), covers:[], path:''};
    if (config.studioLink) { job?.update({phase:'Saving', done:1, total:1}); final.path = await saveFile(result.blob, studio.project.name).catch(error => { say(error.message); return ''; }); }
    for (const time of plan.coverTimes(studio.project)) { await settle(time); const c = surface(studio.canvas.width * 1.5, studio.canvas.height * 1.5); c.getContext('2d').drawImage(studio.canvas, 0, 0, c.width, c.height); final.covers.push({time, url:c.toDataURL('image/jpeg', .92)}); }
    const s = S(); if (!s.done.includes('final')) s.done.push('final'); if (s.remember) localStorage.setItem(memoryKey, JSON.stringify(plan.rememberLook(s))); void studio.save(); void sync();
  } catch (error) { say(error.name === 'AbortError' ? 'Render cancelled.' : error.message); }
  job = null; if (view === 'final') { render(); scrollTo(0, 0); }
}
async function saveFile(blob, name, type = 'mp4') { const response = await fetch(`/api/studio/save?type=${type}&name=${encodeURIComponent(name)}`, {method:'POST', headers:{'Content-Type':'application/octet-stream'}, body:blob}), data = await response.json(); if (!response.ok) throw new Error(data.error); return data.path; }
const download = (url, name) => { const link = el('a', {href:url, download:name}); link.click(); };
function finalView(body) {
  if (studio.busy) return; const s = S(), p = studio.project, kit = plan.postKit(p), file = (p.name.replace(/[^\p{L}\p{N}]+/gu, '-') || 'video');
  const kitRow = (key, name, rows) => { const area = el(rows > 1 ? 'textarea' : 'input', {value:kit[key], rows, ariaLabel:name, onchange:event => edit((_, state) => { state.postEdits = {...state.postEdits, [key]:event.target.value}; }, {quiet:true})}); return el('label.field.kit', el('span', name, button('Copy', () => copy(area.value, name + ' copied'), 'ghost')), area); };
  body.append(title(7, 'Your', 'final', 'Rendered at the quality of your footage, with everything you need to post.', button(final ? 'Render again' : 'Render my final', makeFinal, final ? '' : 'primary')));
  const brand = p.brand || {}, setBrand = fn => edit(q => { q.brand = {...q.brand}; fn(q.brand, S()); });
  const quality = final && [['Resolution', `${final.width}×${final.height}`, final.width * final.height >= Math.min(final.source.source.width * final.source.source.height, final.width * final.height)], ['Frame rate', `${final.fps} fps`, true], ['Bitrate', `${(final.bitrate / 1e6).toFixed(0)} Mbps (source ${(final.source.source.bitrate / 1e6).toFixed(final.source.source.bitrate < 1e7 ? 1 : 0)})`, final.bitrate >= final.source.source.bitrate * .9], ['Audio', final.audio ? 'AAC 192k' : 'No sound', true], ['Frames checked', `${final.checked}${final.problems.length ? ` · ${final.problems.length} to look at` : ' · all good'}`, !final.problems.length]];
  body.append(el('div.design', el('aside.livebox', final ? el('div.stage', {data:{ratio:p.ratio}, style:{'--ratio':String(final.width / final.height)}}, el('video.raw', {src:final.url, controls:true, playsInline:true})) : [stage(), player(true)]), el('div.stack',
    el('section.card', el('h2', 'Status ', el('em', final ? 'ready' : 'not rendered yet')), final ? [el('p.path', final.path || 'Ready to download'), el('div.row', final.path ? button('Copy path', () => copy(final.path, 'Path copied')) : null, button('Download', () => download(final.url, file + '.mp4'), final.path ? 'ghost' : 'primary'))] : el('p.soft', 'Approve the prototype, or render now.')),
    final ? el('section.card', el('h2', 'Quality ', el('em', 'final = source')), el('dl.quality', quality.map(([name, value, ok]) => [el('dt', name), el('dd', value, el('span', {data:{ok:String(ok)}}, ok ? ' ✓' : ' lower than source'))]))) : null,
    el('section.card', el('h2', 'Post kit ', el('em', 'ready to paste')), el('p.soft', 'Written only from the words in your video.'), kitRow('title', 'Title', 1), kitRow('caption', 'Caption', 4), kitRow('hashtags', 'Hashtags', 2)),
    final?.covers.length ? el('section.card', el('h2', 'Cover frames ', el('em', 'pick one')), el('div.covers', final.covers.map((cover, i) => el('figure', el('img', {src:cover.url, alt:`Cover ${i + 1}`}), i ? null : el('span.badge', 'BEST'), button('Save cover', () => download(cover.url, `${file}-cover-${i + 1}.jpg`)))))) : null,
    el('section.card', el('h2', 'Brand kit ', el('em', 'for next time')), el('div.row', el('label.field.grow', 'Handle', el('input', {value:brand.handle || '', placeholder:'@yourname', onchange:event => setBrand(q => { q.handle = event.target.value.trim(); })})), el('label.field', 'Accent', el('input', {type:'color', value:s.accent, onchange:event => setBrand((q, state) => { q.accent = state.accent = event.target.value; state.accentLocked = true; })}))), toggle('Remember my look and colours', s.remember, value => { edit((_, state) => { state.remember = value; }); value ? localStorage.setItem(memoryKey, JSON.stringify(plan.rememberLook(S()))) : localStorage.removeItem(memoryKey); say(value ? 'Your next video starts with this look.' : 'Look forgotten.'); })),
    askBox('final'))));
}

// ---------- Claude link ----------
const asPicture = canvas => canvas.toDataURL('image/webp', .72);
const shrink = (canvas, width) => { const small = surface(width, width * canvas.height / canvas.width); small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height); return small; };
let linePictures = {key:'', list:[]};
/** Small pictures of the open edit for the panel next to the chat. They never go to the model. */
async function pictures({kind, from = 0, count = 12}) {
  if (kind === 'now') return {now:asPicture(shrink(studio.canvas, 420))};
  if (kind === 'lines') {
    const s = S(), key = JSON.stringify([s.lines, s.hook, s.captions, s.colour, s.accent, studio.total]);
    if (linePictures.key !== key) { const list = []; await capture(s.lines.map(line => Math.min(line.start + Math.max(.9, line.length * .6), line.start + line.length - .05)), 220, (canvas, i) => { list[i] = asPicture(canvas); }); if (list.filter(Boolean).length === s.lines.length) linePictures = {key, list}; return {lines:list}; }
    return {lines:linePictures.list};
  }
  const frame = await baseFrame(), out = {}; if (!frame) return {[kind]:out};
  if (kind === 'hooks') for (const item of plan.rankHooks(studio.project, {niche:S().niche, reference:S().reference}).slice(from, from + count)) { const canvas = surface(200, 200 * studio.canvas.height / studio.canvas.width); paintHook(canvas, frame, item); out[item.id] = asPicture(canvas); await wait(0); }
  if (kind === 'colours') for (const {id} of colourLooks) { out[id] = asPicture(gradeThumb(frame, id)); await wait(0); }
  return {[kind]:out, ...(kind === 'hooks' ? {order:plan.rankHooks(studio.project, {niche:S().niche, reference:S().reference}).map(({id, reason}) => ({id, reason}))} : {})};
}
async function design(command) {
  if (command.music) { await setMusic(command.music === 'none' ? 'none' : 'bed', command.music); }
  edit((p, s) => {
    if (command.colour) plan.setColour(p, command.colour);
    if (command.captionStyle) s.captions.style = command.captionStyle; if (command.captionMotion) s.captions.motion = command.captionMotion; if (command.captionsOn !== undefined) s.captions.on = command.captionsOn;
    if (command.zoom) s.zoom = command.zoom; if (command.sounds) s.sfx.amount = command.sounds; plan.rebuildSounds(p);
  });
  return {ok:true, message:'Design changed.'};
}
async function trim(what) {
  const before = studio.total;
  if (what === 'silences' || what === 'tighter') await cutQuiet(what === 'tighter' ? .28 : .45); else if (what === 'first-word') startOnFirstWord(); else if (S().original) backToOriginal();
  const change = studio.total - before; return {ok:true, message:Math.abs(change) < .02 ? 'Nothing to trim there. The length is the same.' : `The video is now ${studio.total.toFixed(1)} s, ${Math.abs(change).toFixed(1)} s ${change < 0 ? 'shorter' : 'longer'}.`};
}
async function obey(command) {
  try {
    if (command.type === 'read') return {ok:true, message:'Read.'};
    if (!started()) throw new Error('No video is open in the studio yet. Ask the person to add one.');
    if (studio.busy) throw new Error('The studio is rendering. Try again when it is done.');
    if (command.type === 'pictures') return {ok:true, message:'', pictures:await pictures(command)};
    if (command.type === 'design') return await design(command);
    if (command.type === 'trim') return await trim(command.trim);
    if (command.type === 'quick') { const result = {}; edit(p => Object.assign(result, plan.quickChange(p, command.text, {time:command.time ?? studio.position}))); return {ok:result.done.length > 0, message:[...result.done, ...result.left.map(item => 'Not understood: ' + item)].join('; ')}; }
    if (command.type === 'hook') { edit((p, s) => { plan.applyHook(p, command.hook); s.hookPicked = command.hook; if (command.text) s.hook.text = command.text; plan.rebuildSounds(p); }); return {ok:true, message:'Hook changed.'}; }
    if (command.type === 'line') { edit((p, s) => { const line = s.lines[command.line - 1]; if (!line) throw new Error('There is no line ' + command.line + '.'); if (command.framing) plan.setFraming(p, line.id, command.framing); if (command.camera) line.camera = command.camera; if (command.card) line.card = {type:'title', text:'', sub:'', items:[], ...line.card, ...command.card}; if (command.why) { line.why = command.why; line.pick = line.framing; } if (command.title) line.title = command.title; plan.rebuildSounds(p); }); return {ok:true, message:`Line ${command.line} changed.`}; }
    if (command.type === 'post') { edit((_, s) => { s.postEdits = {...s.postEdits, ...Object.fromEntries(['title', 'caption', 'hashtags'].filter(key => command[key]).map(key => [key, command[key]]))}; }); return {ok:true, message:'Post kit updated.'}; }
    if (command.type === 'plan') { edit((p, s) => { if (command.niche) s.niche = command.niche; plan.planStoryboard(p, {level:command.level}); plan.rebuildSounds(p); }); return {ok:true, message:'Storyboard planned again.'}; }
    // "Continue" in the panel confirms the step the studio shows, up to Review. Renders are always approved in the studio.
    if (command.type === 'step' && command.confirm && stepIndex(command.step) === stepIndex(view) + 1 && stepIndex(command.step) <= stepIndex('review')) finish(view);
    if (command.type === 'step') { goto(command.step); return {ok:view === command.step, message:view === command.step ? 'Opened.' : 'That step is not open yet.'}; }
    if (command.type === 'done') { edit((_, s) => { s.messages = {}; s.notes = s.notes.filter(note => !command.notes); }); return {ok:true, message:'Requests cleared.'}; }
    throw new Error('Unknown command.');
  } catch (error) { return {ok:false, message:error.message}; }
}
let syncing = false;
async function sync() {
  if (!config.studioLink || syncing) return; syncing = true;
  const messages = link.outbox.splice(0), results = link.results.splice(0);
  try {
    const response = await fetch('/api/studio/sync', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({client:link.client, focused:document.hasFocus(), after:link.after, results, messages, summary:started() ? {...plan.studioSummary(studio.project), final:final ? {path:final.path, width:final.width, height:final.height, fps:final.fps, problems:final.problems.length} : null, prototype:S().prototype} : {empty:true}})});
    if (!response.ok) throw new Error(); const data = await response.json(), was = link.on && Date.now() - link.claude < 30 * 60e3; link.on = true; link.claude = data.claude;
    for (const command of data.commands) if (command.id > link.after) {
      link.after = command.id;
      // Pictures take a moment, so they never hold up a change that arrives after them.
      const answer = obey(command).then(result => link.results.push({id:command.id, ...result}));
      if (command.type === 'pictures') void answer.then(() => sync()); else await answer;
    }
    if ((Date.now() - link.claude < 30 * 60e3) !== was || !root.querySelector('.pill:not([data-state=off])')) root.querySelector('.pill')?.replaceWith(linkPill());
  } catch { link.on = false; link.outbox.unshift(...messages); link.results.unshift(...results); }
  syncing = false; if (link.results.length) void sync();
}

// ---------- Open, leave, keys ----------
const home = {parent:studio.canvas.parentElement};
export function enter() { on = true; host.hidden = false; document.body.classList.add('flow-on'); studio.stop(); if (started()) view = steps.some(step => step.id === S().step) ? S().step : 'hook'; render(); }
export function leave() { if (studio.busy) return; studio.stop(); on = false; host.hidden = true; studio.onDraw = null; document.body.classList.remove('flow-on'); home.parent.append(studio.canvas, stage.guides || document.getElementById('guides')); studio.refresh(); dispatchEvent(new Event('resize')); }
export const keys = {split:null, remove:null, note:null};
addEventListener('keydown', event => {
  if (!on) return; const target = event.composedPath()[0], typing = target.closest?.('input:not([type=range]):not([type=checkbox]),textarea,select'), key = event.key.toLowerCase(), command = event.metaKey || event.ctrlKey;
  if (key === 'escape') root.querySelector('.modal')?.remove();
  if (command && key === 'z' && !typing || command && key === 'y' && !typing) { event.preventDefault(); if (!studio.busy) { key === 'y' || event.shiftKey ? studio.redo() : studio.undo(); render(); say(event.shiftKey || key === 'y' ? 'Redone' : 'Undone'); } }
  else if (!typing && !command && view !== 'start') {
    if (event.code === 'Space' && !target.closest?.('button,summary,[role=button]')) { event.preventDefault(); void studio.play(); }
    if (view === 'prototype') { if (key === 's') keys.split?.(); if (key === 'delete' || key === 'backspace') { event.preventDefault(); keys.remove?.(); } if (key === 'n') { event.preventDefault(); keys.note?.(); } }
  }
  // Keys typed inside the studio still reach its own fields; the listener on the host below keeps them from the Pro editor.
  if (!event.composedPath().includes(host)) event.stopImmediatePropagation();
}, true);
host.addEventListener('keydown', event => event.stopPropagation());
addEventListener('beforeunload', event => { if (studio.busy) event.preventDefault(); });
const back = el('button', {onclick:enter}, 'Guided studio'); back.className = 'primary'; document.querySelector('.actions')?.prepend(back);
await fetch('/api/config').then(response => response.json()).then(data => { config = data; }).catch(() => { config = {static:true}; });
const query = new URLSearchParams(location.search), direct = query.has('ws') || query.has('template') || query.get('view') === 'pro' || /^#./.test(location.hash) && !location.hash.startsWith('#studio');
if (query.get('niche')) intake.niche = niches.some(([id]) => id === query.get('niche')) ? query.get('niche') : undefined;
if (query.get('level')) intake.level = levels.some(level => level.id === query.get('level')) ? query.get('level') : undefined;
if (query.get('prompt')) intake.prompt = query.get('prompt').slice(0, 500);
if (direct) { host.hidden = true; } else enter();
void (async () => { for (;;) { await sync(); await wait(1200); } })();
window.styleMyVideoStudio = Object.freeze({send:text => { const result = send(text); render(); return result; }, goto, view:() => view, state:() => structuredClone(S()), summary:() => plan.studioSummary(studio.project), get prototype() { return prototype; }, get final() { return final; }});
