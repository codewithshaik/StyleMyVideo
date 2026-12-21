// The seven steps next to the chat. Every control calls the same tools Claude uses, so both stay in step.
import {App} from '@modelcontextprotocol/ext-apps';
const app = new App({name:'Style My Video seven-step studio', version:'2.0.0'}, {availableDisplayModes:['inline', 'fullscreen']});
const $ = id => document.getElementById(id), site = new URL(import.meta.url).origin;
let data = {}, catalog, step = 'hook', url = site + '/studio.html', shown = 12, busy = false, line = 0;
const pics = {now:'', lines:[], hooks:{}, order:[], colours:{}, key:{}};
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children.flat(3).filter(child => child !== null && child !== undefined && child !== false && child !== '')); return node; };
const clock = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`, sentence = text => text.charAt(0).toUpperCase() + text.slice(1);
const say = text => { $('status').textContent = text; clearTimeout(say.timer); say.timer = setTimeout(() => { $('status').textContent = ''; }, 4500); };
const read = result => { if (result.isError) throw new Error(result.content?.[0]?.text || 'The tool failed.'); return result.structuredContent; };
const call = async (name, args = {}) => read(await app.callServerTool({name, arguments:args}));
function apply(next) {
  if (next?.format !== 'style-my-video-studio') return;
  const moved = next.studio?.step !== data.studio?.step; data = next;
  if (next.catalog) catalog = next.catalog; if (next.url) url = next.url; if (moved && next.studio) { step = next.studio.step; line = 0; }
  draw(); void loadPictures();
}
// Quick clicks wait their turn, so none is lost.
let turn = Promise.resolve(), waiting = 0;
const change = args => { waiting++; return turn = turn.then(() => send(args)); };
async function send(args) {
  busy = true; $('main').setAttribute('aria-busy', 'true');
  try { apply(await call('change_studio', args)); if (args.action !== 'step') say(data.message); } catch (error) { say(error.message); if (data.studio) { step = data.studio.step; draw(); } }
  if (--waiting) return; busy = false; $('main').removeAttribute('aria-busy');
}

// Pictures come from the open studio, so they are the person's own frames.
let loading = false, again = false;
async function loadPictures() {
  if (!data.open || !data.studio || data.local === false) return; if (loading) { again = true; return; } loading = true;
  const s = data.studio, want = async (kind, key, args, keep) => { if (pics.key[kind] === key) return; const got = await call('studio_pictures', {kind, ...args}); pics.key[kind] = key; keep(got); draw(); };
  try {
    const look = JSON.stringify([s.hook, s.lines, s.captions, s.colour, s.zoom, s.duration]);
    await want('now', look, {}, got => { pics.now = got.now; });
    if (step === 'hook') {
      const video = s.name + s.niche; if (pics.video !== video) { pics.video = video; pics.hooks = {}; pics.order = []; pics.colours = {}; pics.key = {now:look}; }
      while (step === 'hook' && Object.keys(pics.hooks).length < Math.min(shown, catalog.hooks.length)) { const got = await call('studio_pictures', {kind:'hooks', from:Object.keys(pics.hooks).length, count:12}); if (!Object.keys(got.hooks).length) break; Object.assign(pics.hooks, got.hooks); pics.order = got.order; draw(); }
    }
    if (step === 'design') await want('colours', s.name, {}, got => { pics.colours = got.colours; });
    await want('lines', look, {}, got => { pics.lines = got.lines; if (got.lines.filter(Boolean).length < s.lines.length) { pics.key.lines = ''; setTimeout(loadPictures, 1500); } });
  } catch { /* The studio may be busy. The next update asks again. */ }
  loading = false; if (again) { again = false; void loadPictures(); }
}
const openStudio = () => app.openLink({url}).catch(() => window.open(url, '_blank', 'noopener,noreferrer'));
const button = (text, onclick, className = '', props = {}) => el('button', {type:'button', onclick, className, ...props}, text);
const title = (before, accent, text, ...rest) => [el('header', {className:'t'}, el('h1', {}, before + ' ', el('em', {}, accent)), el('p', {}, text)), ...rest];
const choices = (name, items, current, pick) => el('div', {className:'set'}, el('b', {}, name), el('div', {className:'row'}, items.map(item => button(item.name, () => pick(item.id), 'pill', {ariaPressed:String(item.id === current)}))));
const picture = src => el('div', {}, src ? el('img', {src, alt:''}) : null);
const facts = rows => el('dl', {}, rows.flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, String(b))]));
const design = change1 => change({action:'design', ...change1}), next = (id, text) => button(text, () => change({action:'step', step:id, confirm:true}), 'primary');
// Not a <form>: hosts sandbox this view without form submission.
const input = el('input', {placeholder:'Make the captions yellow', ariaLabel:'What should change?', onkeydown:event => { if (event.key === 'Enter') { event.preventDefault(); ask(); } }});
const ask = () => { const text = input.value.trim(); if (text) { input.value = ''; void change({action:'quick', text}); } };
const askBox = el('div', {className:'ask'}, el('b', {}, 'Change something in your own words'), el('div', {className:'row'}, input, button('Apply', ask)));

const views = {
  hook(s) {
    const order = pics.order.length ? pics.order : catalog.hooks.map(({id}) => ({id})), all = order.map(item => ({...catalog.hooks.find(hook => hook.id === item.id), reason:item.reason}));
    return title('Pick your', 'hook', 'The first three seconds, on your own face. The best fits come first.',
      el('div', {className:'hooks'}, all.slice(0, shown).map((hook, i) => el('button', {type:'button', className:'tile', title:hook.text, ariaPressed:String(hook.id === s.hook.id), onclick:() => change({action:'hook', hook:hook.id})}, picture(pics.hooks[hook.id]), el('div', {}, el('span', {}, hook.name), el('small', {className:i ? '' : 'best'}, hook.reason || hook.text))))),
      el('div', {className:'row'}, shown < all.length ? button(`Show all ${all.length} hooks`, () => { shown = 99; draw(); void loadPictures(); }) : null, next('trim', 'Continue to trim')));
  },
  trim:s => title('Trim the', 'dead air', 'Captions, sounds and the storyboard move with every cut.',
    facts([['Length now', `${s.duration.toFixed(1)} s`], ['Spoken lines', s.lines.length]]),
    el('div', {className:'row'}, [['silences', 'Cut silences'], ['tighter', 'Cut tighter'], ['first-word', 'Start on the first word']].map(([id, name]) => button(name, () => change({action:'trim', trim:id}))), button('Back to the original', () => change({action:'trim', trim:'original'}), 'quiet')), el('div', {}, next('storyboard', 'Continue to storyboard'))),
  storyboard:s => title('Your', 'storyboard', 'Each line has a framing. The yellow dot is the one we recommend.', el('div', {className:'lines'}, s.lines.map((item, i) => el('article', {className:'line', id:'line-' + i}, pics.lines[i] ? el('img', {className:'pic', src:pics.lines[i], alt:`Line ${i + 1}`}) : el('div', {className:'pic'}),
    el('div', {}, el('span', {}, el('time', {}, clock(item.start)), item.title), el('q', {}, item.says.trim()), el('p', {}, item.why), el('div', {className:'letters'}, catalog.framings.map(framing => { const node = button(framing.id, () => change({action:'line', line:item.line, framing:framing.id}), framing.id === item.recommended ? 'pick' : '', {title:framing.name + (framing.id === item.recommended ? ', recommended' : ''), ariaLabel:`${framing.name} for line ${i + 1}`, ariaPressed:String(framing.id === item.framing)}); node.dataset.f = framing.id; return node; })), el('small', {}, catalog.framings.find(framing => framing.id === item.framing)?.name))))), el('div', {}, next('design', 'Continue to design'))),
  design:s => title('Design and', 'sound', 'Every choice shows on your video straight away.',
    el('div', {className:'set wide'}, el('b', {}, 'Colour'), el('div', {className:'hooks'}, catalog.colours.map(item => el('button', {type:'button', className:'tile', ariaPressed:String(item.id === s.colour), onclick:() => design({colour:item.id})}, picture(pics.colours[item.id]), el('div', {}, item.name))))),
    choices('Caption style', [...catalog.captionStyles, {id:'', name:'No captions'}], s.captions.on ? s.captions.style : '', id => design(id ? {captionStyle:id, captionsOn:true} : {captionsOn:false})), choices('Caption motion', catalog.captionMotions, s.captions.motion, id => design({captionMotion:id})),
    choices('Zoom on key words', catalog.zooms.map(id => ({id, name:sentence(id)})), s.zoom, id => design({zoom:id})), choices('Sound effects', [{id:'fewer', name:'Key moments'}, {id:'more', name:'Full sound design'}, {id:'off', name:'Off'}], s.sounds.plan, id => design({sounds:id})),
    choices('Music', [{id:'none', name:'No music'}, ...catalog.music], s.sounds.music ? catalog.music.find(item => item.name === s.sounds.music)?.id : 'none', id => design({music:id})), el('div', {}, next('review', 'Review the edit'))),
  review:s => { const notes = [...s.notes.map(note => `${clock(note.at)}  ${note.text}`), ...(data.requests || []).filter(item => item.step !== 'review').map(item => item.text)]; return title('Review it', 'live', 'Play the edit in the studio and leave notes at any moment. They arrive here and in the chat.', el('div', {className:'set'}, el('b', {}, notes.length ? 'Your notes' : 'No notes yet'), notes.map(text => el('div', {className:'note'}, text))), el('div', {}, button('Play in the studio', openStudio, 'primary'))); },
  prototype:s => title('Prototype', 'fine-tune', 'A real render with every frame checked, then a full timeline.', facts(s.prototype ? [['Version', s.prototype.version], ['Frames checked', s.prototype.frames], ['Problems', s.prototype.problems || 'None']] : [['Status', 'Not rendered yet']]), el('div', {}, button(s.prototype ? 'Open the timeline' : 'Render it in the studio', openStudio, 'primary'))),
  final:s => title('Your', 'final', 'The same size, frame rate and quality as your footage.', facts(s.final ? [['Size', `${s.final.width}×${s.final.height}, ${s.final.fps} fps`], ['File', s.final.path || 'Download it in the studio'], ['Frames to look at', s.final.problems || 'None']] : [['Status', 'Not rendered yet']]), el('div', {}, button(s.final ? 'Get the post kit and covers' : 'Render it in the studio', openStudio, 'primary'))),
};
function draw() {
  const s = data.open ? data.studio : null; $('link').textContent = data.open ? 'Linked to your studio' : 'Studio not open'; $('link').classList.toggle('on', Boolean(data.open)); $('meta').textContent = s ? `${s.name}, ${s.duration.toFixed(1)} s` : '';
  if (!catalog) return; const at = catalog.steps.findIndex(item => item.id === step), open = s ? catalog.steps.findIndex(item => !s.done.includes(item.id)) : 0, focus = document.activeElement?.closest?.('[data-key]')?.dataset.key;
  $('steps').replaceChildren(...catalog.steps.map((item, i) => { const node = el('button', {type:'button', className:s && i < at ? 'done' : '', disabled:!s || open >= 0 && i > open, onclick:() => { step = item.id; draw(); void change({action:'step', step:item.id}); }}, el('i', {}, s && i < at ? '✓' : String(i + 1)), item.title); if (s && i === at) node.setAttribute('aria-current', 'step'); return node; }));
  document.documentElement.style.setProperty('--ratio', (s?.ratio || '9:16').replace(':', '/'));
  $('film').hidden = !s; $('now').hidden = !s; $('main').classList.toggle('alone', !s);
  if (!s) return $('view').replaceChildren(el('div', {className:'empty'}, title('Drop a video.', 'Get an edit.', data.local === false ? 'Open the studio in your browser. This hosted connection cannot see it, so use “Copy for Claude” there to share your plan.' : 'Open the studio in your browser and add your video. This panel then follows along.'), button('Open the studio', openStudio, 'primary')));
  $('film').replaceChildren(...s.lines.map((item, i) => { const node = el('button', {type:'button', title:`${clock(item.start)} ${item.title}`, ariaLabel:`Line ${i + 1}, ${item.title}`, ariaPressed:String(step === 'storyboard' && i === line), onclick:async () => { line = i; if (step !== 'storyboard') { step = 'storyboard'; await change({action:'step', step}); } draw(); $('line-' + i)?.scrollIntoView({behavior:'smooth', block:'start'}); }}, el('span', {}, item.framing)); node.dataset.f = item.framing; node.style.flexGrow = item.length; if (pics.lines[i]) node.style.backgroundImage = `url(${pics.lines[i]})`; return node; }));
  $('now').replaceChildren(pics.now ? el('img', {src:pics.now, alt:'Your edit right now'}) : el('div', {className:'wait'}), button('Open the studio', openStudio));
  const typing = document.activeElement === input, y = scrollY; $('view').replaceChildren(...views[step](s).filter(Boolean), askBox); if (typing) input.focus({preventScroll:true}); scrollTo(0, y);
  $('view').querySelectorAll('button').forEach((node, i) => { node.dataset.key = step + i; }); if (focus) $('view').querySelector(`[data-key="${focus}"]`)?.focus({preventScroll:true});
}
app.ontoolresult = result => { if (!result.isError) apply(result.structuredContent); };
await app.connect();
if (!catalog) setTimeout(async () => { if (!catalog) try { apply(await call('open_studio')); } catch (error) { say(error.message); } }, 1200);
setInterval(async () => { if (busy || document.hidden || data.local === false || !catalog) return; try { const next = await call('get_studio'); if (JSON.stringify([next.open, next.studio, next.requests]) !== JSON.stringify([data.open, data.studio, data.requests])) apply(next); } catch {} }, 4000);
