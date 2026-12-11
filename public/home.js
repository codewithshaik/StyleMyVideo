// Home page: prompt bar, live preview rails and feature sections.
import {icon, logoMark} from './icons.js';

// Replace src with real before/after edits (put files in /previews/, e.g. /previews/kinetic-captions.mp4).
export const previewVideos = [
  {title:'Kinetic captions', style:'kinetic-poster', hue:48, words:['EVERY','WORD','HITS'], src:''},
  {title:'Before / after', style:'showcase', hue:200, words:['RAW','→','EDITED'], src:''},
  {title:'Pop poster', style:'pop-poster', hue:330, words:['POP','OFF'], src:''},
  {title:'Studio interview', style:'red-studio', hue:2, words:['BIG','TYPE','BEHIND'], src:''},
  {title:'Warm film', style:'raw-vs-edit', hue:28, words:['how','i','edit'], src:''},
  {title:'Effect explainer', style:'explainer', hue:262, words:['10','EFFECTS'], src:''},
  {title:'Clean podcast', style:'clean-podcast', hue:160, words:['karaoke','pill'], src:''},
  {title:'Beat cuts', style:'kinetic-poster', hue:85, words:['ON','THE','BEAT'], src:''},
];

const keywords = {
  'showcase':['before','after','compare','transformation','showcase','card'],
  'raw-vs-edit':['raw','film','warm','grain','vintage','cinematic','side'],
  'explainer':['list','explain','tutorial','effects','phone','steps','how to'],
  'kinetic-poster':['kinetic','caption','bold','keyword','glitch','whip','beat','fast','hype','rgb','energetic','music'],
  'red-studio':['interview','red','studio','behind','dramatic','dark','contrast'],
  'pop-poster':['pop','poster','halftone','doodle','sticker','comic','fun','yellow','colorful','colourful'],
  'clean-podcast':['podcast','clean','minimal','simple','talking','karaoke','subtitle'],
};
const names = {'showcase':'Before / after showcase','raw-vs-edit':'Raw vs edited','explainer':'Effect list explainer','kinetic-poster':'Kinetic poster','red-studio':'Red studio interview','pop-poster':'Pop poster','clean-podcast':'Clean podcast'};

// Picks the closest built-in look for a free-text style prompt.
export function matchTemplate(prompt) {
  const text = String(prompt || '').toLowerCase();
  let best = 'kinetic-poster', score = 0;
  for (const [id, words] of Object.entries(keywords)) {
    const s = words.reduce((sum, word) => sum + (text.includes(word) ? 1 : 0), 0);
    if (s > score) { best = id; score = s; }
  }
  return {id: best, name: names[best], confident: score > 0};
}

const chips = [
  ['Kinetic captions', 'Bold kinetic captions with yellow keywords and pops on every word'],
  ['Before / after', 'Before and after cards with the raw clip tilted behind the edit'],
  ['Podcast clip', 'Clean podcast clip with karaoke subtitles that follow the speaker'],
  ['Pop poster', 'Pop poster look: me cut out on yellow with halftone dots and doodles'],
  ['Cinematic', 'Warm cinematic film grade with grain, curved italic captions and slow push-ins'],
];

const features = [
  ['captions', 'Kinetic captions', 'Word-by-word animation, keyword colours, 15 caption styles and your own fonts.'],
  ['layers', 'Background removal', 'Cut people out, put type behind them, blur or replace the background, make stickers.'],
  ['generate', 'Head tracking', 'Keep the face framed, attach graphics to it and follow it with subtitles.'],
  ['audio', 'Beat sync and sound', 'Find the hits, snap cuts and SFX to them, duck music under speech.'],
  ['split', 'Silence cuts', 'Remove dead air automatically. Captions and graphics move with the cut.'],
  ['graphics', 'One-click styles', 'Templates, transitions, masks, looks, doodles and a brand kit.'],
];

function tile(item, index) {
  const el = document.createElement('figure');
  el.className = 'tile';
  el.style.setProperty('--h', item.hue);
  el.style.setProperty('--d', `${(index % 4) * -1.3}s`);
  if (item.src) {
    el.innerHTML = `<video src="${item.src}" muted loop playsinline autoplay preload="metadata"></video>`;
  } else {
    el.innerHTML = `<div class="tile-art"><span class="tile-raw"></span><span class="tile-edit"></span><span class="tile-person"></span>
      <span class="tile-words">${item.words.map((w, i) => `<i style="--i:${i}">${w}</i>`).join(' ')}</span></div>`;
  }
  el.insertAdjacentHTML('beforeend', `<figcaption><span class="play">${icon('play', {size: 12})}</span>${item.title}</figcaption>`);
  el.addEventListener('click', () => { location.href = `/studio.html?template=${item.style}`; });
  return el;
}

function fillRail(id, items) {
  const track = document.getElementById(id);
  if (!track) return;
  for (const [i, item] of [...items, ...items].entries()) track.append(tile(item, i));
}

function init() {
  document.getElementById('logo').innerHTML = logoMark(32);
  document.getElementById('attach-icon').innerHTML = icon('import');
  document.querySelector('#prompt-go').insertAdjacentHTML('beforeend', icon('arrow'));
  document.getElementById('sheet-close').innerHTML = icon('close');
  fillRail('rail-left', previewVideos.slice(0, 4).concat(previewVideos.slice(6)));
  fillRail('rail-right', previewVideos.slice(4).concat(previewVideos.slice(1, 3)));
  const strip = document.getElementById('strip');
  for (const item of [...previewVideos, ...previewVideos]) { const s = document.createElement('span'); s.textContent = item.title; strip.append(s); }

  const grid = document.getElementById('features-grid');
  for (const [ic, title, text] of features) grid.insertAdjacentHTML('beforeend', `<article><span class="f-icon">${icon(ic, {size: 20})}</span><h3>${title}</h3><p>${text}</p></article>`);

  const input = document.getElementById('prompt-input');
  const chipBox = document.getElementById('chips');
  for (const [label, text] of chips) {
    const b = document.createElement('button');b.type = 'button';b.className = 'chip';b.textContent = label;b.setAttribute('role', 'listitem');
    b.onclick = () => { input.value = text; input.focus(); };
    chipBox.append(b);
  }
  input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); document.getElementById('prompt-form').requestSubmit(); } });
  const file = document.getElementById('prompt-file');
  file.onchange = () => { document.getElementById('attach-label').textContent = file.files?.[0] ? file.files[0].name.slice(0, 22) : 'Add video'; };

  const sheet = document.getElementById('sheet');
  const close = () => { sheet.hidden = true; input.focus(); };
  document.getElementById('sheet-close').onclick = close;
  document.getElementById('sheet-back').onclick = close;
  sheet.addEventListener('click', event => { if (event.target === sheet) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !sheet.hidden) close(); });

  document.getElementById('prompt-form').onsubmit = event => {
    event.preventDefault();
    const prompt = input.value.trim();
    if (!prompt) { input.focus(); input.placeholder = 'Describe the style first, for example "bold captions, beat cuts, warm grade"'; return; }
    const match = matchTemplate(prompt);
    try { localStorage.setItem('smv-pending-prompt', JSON.stringify({prompt, template:match.id, at:Date.now()})); } catch {}
    document.getElementById('sheet-text').textContent = match.confident
      ? `"${match.name}" is the closest look to what you described. The editor opens with it ready, then you add your clips.`
      : `We'll start you on "${match.name}". Add your clips in the editor, then switch looks from the Graphics tab.`;
    document.getElementById('sheet-open').href = `/studio.html?template=${match.id}`;
    sheet.hidden = false;
    document.getElementById('sheet-open').focus();
  };

  document.getElementById('signup-form').onsubmit = event => {
    event.preventDefault();
    const email = document.getElementById('signup-email');
    try { localStorage.setItem('smv-waitlist', email.value); } catch {}
    document.getElementById('signup-note').textContent = 'Thanks! Accounts are not live yet. We saved your email on this device for now.';
    email.value = '';
  };
}

if (typeof document !== 'undefined') init();
