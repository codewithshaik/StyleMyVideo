// Home page: 3D dot background, prompt bar, style cards, timeline demo and waitlist.
// Every call to action leads into the editor at /studio.html.
import {logoMark} from './icons.js';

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

// Style recipes shown on the floating cards and in the styles grid. "look" is the built-in template the editor opens with.
export const effects = [
  {id:'type-wall', num:'01', name:'Type Wall', category:'typography', catLabel:'3D & Kinetic Type', look:'red-studio', desc:'Big perspective type placed behind the speaker, who is cut out from the background.', prompt:'Put big bold type behind me, with me cut out in front of it, on a dark studio background.'},
  {id:'the-stack', num:'02', name:'The Stack', category:'ui', catLabel:'UI & Callouts', look:'explainer', desc:'Floating cards that stack up as you explain each step.', prompt:'Explainer with a numbered list that stacks a card on screen for each point I make.'},
  {id:'depth-scatter', num:'03', name:'Depth Scatter', category:'spatial', catLabel:'Spatial & Depth', look:'red-studio', desc:'Subject and background split into layers that drift at different depths.', prompt:'Cut me out from the background and add slow parallax push-ins between the layers.'},
  {id:'rack-focus', num:'04', name:'Rack Focus', category:'spatial', catLabel:'Spatial & Depth', look:'raw-vs-edit', desc:'Cinematic blur shift from a headline onto the speaker.', prompt:'Cinematic look with a focus pull from the headline onto my face and a warm film grade.'},
  {id:'spatial-glass', num:'05', name:'Spatial Glass', category:'ui', catLabel:'UI & Callouts', look:'explainer', desc:'Frosted glass panels that hold stats and labels next to you.', prompt:'Frosted glass stat card next to me that pops in when I mention the number.'},
  {id:'scene-text', num:'06', name:'Scene Text', category:'typography', catLabel:'3D & Kinetic Type', look:'red-studio', desc:'Words that sit in the room with you, behind you and in front of the wall.', prompt:'Place my keyword behind me on the wall with me cut out in front.'},
  {id:'freeze-sticker', num:'07', name:'Freeze Sticker', category:'ui', catLabel:'UI & Callouts', look:'pop-poster', desc:'Freezes a frame, turns you into a sticker with a white outline and pops a label.', prompt:'Freeze on the punchline, cut me out as a white-bordered sticker and pop a yellow tag.'},
  {id:'sticky-text', num:'08', name:'Sticky Text', category:'typography', catLabel:'3D & Kinetic Type', look:'kinetic-poster', desc:'Captions that follow your head as you move.', prompt:'Captions that follow my head as I move, bold yellow keywords on every hit.'},
  {id:'clone', num:'09', name:'Clone', category:'spatial', catLabel:'Spatial & Depth', look:'kinetic-poster', desc:'Echoes of the speaker that land on the beat.', prompt:'Echo copies of me behind me on the bass hit, with fast kinetic captions.'},
  {id:'blackout', num:'10', name:'Blackout', category:'typography', catLabel:'3D & Kinetic Type', look:'red-studio', desc:'Drops to black while bold white words stay lit.', prompt:'Dramatic dark contrast cut with stark white kinetic words for the big line.'},
  {id:'freeze-label', num:'11', name:'Freeze & Label', category:'ui', catLabel:'UI & Callouts', look:'pop-poster', desc:'Pauses the action and draws hand-drawn arrows with labels.', prompt:'Freeze frame with doodle arrows and labels pointing at what I am showing.'},
  {id:'shatter-3d', num:'12', name:'Shatter 3D', category:'spatial', catLabel:'Spatial & Depth', look:'kinetic-poster', desc:'Fast, punchy transitions that whip into the next clip.', prompt:'Fast whip transitions between clips on the beat, glitchy and energetic.'},
  {id:'chip-row', num:'13', name:'Chip Row', category:'ui', catLabel:'UI & Callouts', look:'explainer', desc:'Pill badges that pop in along the bottom for quick lists.', prompt:'List the three tools as pills that pop in along the bottom third.'},
  {id:'serif-flow', num:'14', name:'Serif Flow', category:'typography', catLabel:'3D & Kinetic Type', look:'raw-vs-edit', desc:'Editorial serif phrases that glide over a dark vignette.', prompt:'Curved italic serif captions over a warm, grainy film look.'},
  {id:'spotlight', num:'15', name:'Spotlight', category:'spatial', catLabel:'Spatial & Depth', look:'red-studio', desc:'A warm beam isolates the speaker above bold italic type.', prompt:'Warm spotlight vignette around me with bold italic captions.'},
  {id:'prompt-box', num:'16', name:'Prompt Box', category:'ui', catLabel:'UI & Callouts', look:'clean-podcast', desc:'Clean, minimal captions that read like a chat bubble.', prompt:'Clean minimal karaoke captions in a pill that follows the speaker.'},
];

const looks = ['auto', ...Object.keys(names)];

function savePending(prompt, template) {
  try { localStorage.setItem('smv-pending-prompt', JSON.stringify({prompt, template, at: Date.now()})); } catch {}
}
const editorUrl = template => `/studio.html?template=${encodeURIComponent(template)}`;

function init() {
  const $ = id => document.getElementById(id);
  $('logo').innerHTML = logoMark(30);

  const promptInput = $('promptInput');
  const activePromptText = $('activePromptText');
  const previewTitle = $('previewTitle');
  const mcpLog = $('mcpLog');
  let lookIndex = 0;
  let demoLook = 'kinetic-poster';

  // Look picker: Auto matches the prompt; otherwise the chosen look is used.
  $('modeBtn').addEventListener('click', () => {
    lookIndex = (lookIndex + 1) % looks.length;
    $('selectedMode').textContent = looks[lookIndex] === 'auto' ? 'Auto look' : names[looks[lookIndex]];
  });

  const file = $('promptFile');
  file.addEventListener('change', () => { $('attachName').textContent = file.files?.[0]?.name.slice(0, 26) || ''; });

  function updateStudio(label, text, look = matchTemplate(text).id) {
    demoLook = look;
    previewTitle.textContent = `${label} · 9:16 Reel`;
    activePromptText.textContent = text;
    $('openDemoInEditor').href = editorUrl(look);
    mcpLog.textContent = `✓ Matched the look: ${names[look]}\n✓ Speaker cut out and captions timed word by word\n✓ Cuts and sound effects snapped to the beat\n✓ Ready to export 1080×1920`;
  }
  $('openDemoInEditor').addEventListener('click', () => savePending(activePromptText.textContent, demoLook));

  document.querySelectorAll('.pill').forEach(pill => pill.addEventListener('click', () => {
    document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    promptInput.value = pill.dataset.prompt || '';
    updateStudio(pill.textContent.trim(), promptInput.value);
    promptInput.focus();
  }));

  $('enhanceBtn').addEventListener('click', () => {
    const base = promptInput.value.trim() || 'Turn my raw talking-head clip into a short';
    if (!/beat/i.test(base)) promptInput.value = `${base.replace(/[.\s]+$/, '')}, with bold kinetic captions, cuts on the beat, a warm grade and music ducked under my voice.`;
    promptInput.focus();
  });

  promptInput.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('heroPromptForm').requestSubmit(); }
  });

  // Prompt bar: match a look, then offer to open the editor with it.
  const sheet = $('sheet');
  const closeSheet = () => { sheet.hidden = true; promptInput.focus(); };
  $('sheetClose').addEventListener('click', closeSheet);
  $('sheetBack').addEventListener('click', closeSheet);
  sheet.addEventListener('click', event => { if (event.target === sheet) closeSheet(); });

  $('heroPromptForm').addEventListener('submit', event => {
    event.preventDefault();
    const prompt = promptInput.value.trim();
    if (!prompt) { promptInput.focus(); promptInput.placeholder = 'Describe the style first, for example "bold captions, beat cuts, warm grade"'; return; }
    const chosen = looks[lookIndex];
    const match = chosen === 'auto' ? matchTemplate(prompt) : {id: chosen, name: names[chosen], confident: true};
    savePending(prompt, match.id);
    updateStudio('Your style', prompt, match.id);
    $('sheetText').textContent = match.confident
      ? `"${match.name}" is the closest look to what you described. The editor opens with it ready, then you add your clips.`
      : `We'll start you on "${match.name}". Add your clips in the editor, then switch looks from the Graphics tab.`;
    $('sheetOpen').href = editorUrl(match.id);
    sheet.hidden = false;
    $('sheetOpen').focus();
  });

  // Styles grid and modal
  const grid = $('effectsGrid');
  const modal = $('effectModal');
  let activeEffect = null;
  function openEffect(id) {
    const fx = effects.find(e => e.id === id);
    if (!fx) return;
    activeEffect = fx;
    $('modalId').textContent = `STYLE ${fx.num} · ${fx.catLabel.toUpperCase()}`;
    $('modalTitle').textContent = fx.name;
    $('modalDesc').textContent = fx.desc;
    $('modalPrompt').textContent = fx.prompt;
    $('useEffectPromptBtn').href = editorUrl(fx.look);
    modal.hidden = false;
    $('useEffectPromptBtn').focus();
  }
  const closeModal = () => { modal.hidden = true; };
  $('modalClose').addEventListener('click', closeModal);
  modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
  $('useEffectPromptBtn').addEventListener('click', () => { if (activeEffect) savePending(activeEffect.prompt, activeEffect.look); });
  $('useEffectInPrompt').addEventListener('click', () => {
    if (!activeEffect) return;
    promptInput.value = activeEffect.prompt;
    updateStudio(activeEffect.name, activeEffect.prompt, activeEffect.look);
    closeModal();
    promptInput.scrollIntoView({behavior: 'smooth', block: 'center'});
    promptInput.focus({preventScroll: true});
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (!modal.hidden) closeModal();
    if (!sheet.hidden) closeSheet();
  });

  function renderEffects(filter = 'all') {
    const list = filter === 'all' ? effects : effects.filter(fx => fx.category === filter);
    grid.innerHTML = list.map(fx => `<article class="effect-card" data-effect="${fx.id}" tabindex="0" role="button">
        <div class="effect-top"><span class="effect-num">${fx.num}</span><span class="effect-cat">${fx.catLabel}</span></div>
        <h3>${fx.name}</h3><p>${fx.desc}</p></article>`).join('');
  }
  const activate = event => {
    const card = event.target.closest('[data-effect]');
    if (!card) return;
    if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    openEffect(card.dataset.effect);
  };
  for (const root of [grid, document.querySelector('.hero')]) { root.addEventListener('click', activate); root.addEventListener('keydown', activate); }
  document.querySelectorAll('.filter-tab').forEach(tab => tab.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    renderEffects(tab.dataset.filter);
  }));
  renderEffects();

  $('randomizeEditBtn').addEventListener('click', () => {
    const fx = effects[Math.floor(Math.random() * effects.length)];
    updateStudio(fx.name, fx.prompt, fx.look);
  });

  // Waitlist (stored on this device until accounts exist)
  $('signupForm').addEventListener('submit', event => {
    event.preventDefault();
    const email = $('signupEmail');
    try { localStorage.setItem('smv-waitlist', email.value); } catch {}
    $('signupNote').textContent = 'Thanks! Accounts are not live yet. We saved your email on this device for now.';
    email.value = '';
  });

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  startStudioPreview($('studioCanvas'), $('playToggle'), $('timecode'), reduceMotion);
  startDotField($('nanoDotsBg'), reduceMotion);
}

// Animated 9:16 preview in the timeline demo.
function startStudioPreview(canvas, playToggle, timecodeEl, reduceMotion) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  let playing = !reduceMotion, frame = 0;
  playToggle.textContent = playing ? 'Pause' : 'Play';
  playToggle.addEventListener('click', () => { playing = !playing; playToggle.textContent = playing ? 'Pause' : 'Play'; if (playing) requestAnimationFrame(draw); });

  function draw() {
    if (playing) frame += 1;
    const w = canvas.width, h = canvas.height, t = frame * 0.03;
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.38, 20, w * 0.5, h * 0.5, h * 0.75);
    grad.addColorStop(0, '#23272f'); grad.addColorStop(0.55, '#0d0f13'); grad.addColorStop(1, '#050507');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
    for (let i = -5; i <= 5; i++) { ctx.beginPath(); ctx.moveTo(w / 2 + i * 24, h * 0.62); ctx.lineTo(w / 2 + i * 95, h); ctx.stroke(); }

    ctx.save();
    ctx.translate(w / 2, h * 0.34);
    const scale = 1 + Math.sin(t) * 0.035;
    ctx.scale(scale, scale);
    ctx.font = '800 44px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillText('STYLE', 0, -44);
    ctx.fillStyle = '#d9ff5c'; ctx.fillText('MY VIDEO', 0, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillText('IN SECONDS', 0, 52);
    ctx.restore();

    const bob = Math.sin(t * 1.4) * 3;
    ctx.fillStyle = '#08090d';
    ctx.beginPath(); ctx.arc(w / 2, h * 0.56 + bob, 36, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.roundRect(w / 2 - 74, h * 0.63 + bob, 148, 210, [60, 60, 0, 0]); ctx.fill();

    const cardY = h * 0.22 + Math.cos(t * 1.2) * 5;
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.roundRect(22, cardY, 134, 44, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '500 11px "JetBrains Mono", monospace'; ctx.textAlign = 'left';
    ctx.fillText('CUT-OUT: ON', 34, cardY + 26);

    const secs = Math.floor(frame / 60) % 60;
    timecodeEl.textContent = `00:${String(secs).padStart(2, '0')}:${String(frame % 60).padStart(2, '0')}`;
    if (playing) requestAnimationFrame(draw);
  }
  draw();
}

// Subtle 3D dot lattice with a soft, faded white studio light that follows the pointer.
function startDotField(bgCanvas, reduceMotion) {
  const bgCtx = bgCanvas?.getContext('2d');
  if (!bgCtx) return;
  let width = 0, height = 0, dpr = 1, pointerX = 0, pointerY = 0, targetX = 0, targetY = 0, tick = 0;
  const COLS = 52, ROWS = 32, LAYERS = 4, dots = [];
  for (let l = 0; l < LAYERS; l++) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++)
    dots.push({nx: (c / (COLS - 1)) * 2 - 1, ny: (r / (ROWS - 1)) * 2 - 1, z: 0.22 + l * 0.34 + ((c + r) % 3) * 0.04});

  function resize() {
    width = innerWidth; height = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    bgCanvas.width = Math.floor(width * dpr); bgCanvas.height = Math.floor(height * dpr);
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduceMotion) render();
  }
  addEventListener('resize', resize);
  addEventListener('mousemove', e => { targetX = (e.clientX / Math.max(width, 1) - 0.5) * 2; targetY = (e.clientY / Math.max(height, 1) - 0.5) * 2; }, {passive: true});

  function render() {
    if (!reduceMotion) tick += 0.005;
    pointerX += (targetX - pointerX) * 0.05; pointerY += (targetY - pointerY) * 0.05;
    bgCtx.clearRect(0, 0, width, height);
    const cx = width * 0.5, cy = height * 0.5, focal = Math.min(width, height) * 0.9;

    const light = bgCtx.createRadialGradient(cx + pointerX * 36, height * 0.32 + pointerY * 24, 20, cx, height * 0.42, Math.max(width, height) * 0.62);
    light.addColorStop(0, 'rgba(255, 255, 255, 0.065)');
    light.addColorStop(0.45, 'rgba(240, 244, 255, 0.025)');
    light.addColorStop(1, 'rgba(6, 6, 8, 0)');
    bgCtx.fillStyle = light; bgCtx.fillRect(0, 0, width, height);

    for (const d of dots) {
      const depth = ((d.z + tick * 0.14) % 1.4) + 0.22;
      const scale = focal / (depth * focal);
      const sx = cx + (d.nx * width * 0.56 - pointerX * 34 * (1 / depth)) * scale;
      const sy = cy + (d.ny * height * 0.56 - pointerY * 26 * (1 / depth)) * scale;
      if (sx < -4 || sx > width + 4 || sy < -4 || sy > height + 4) continue;
      const distNorm = Math.hypot(sx - cx, sy - cy) / Math.hypot(cx, cy);
      const proximity = Math.max(0, 1 - depth / 1.62);
      const alpha = Math.min(0.28, 0.045 + proximity * 0.21 * (0.65 + distNorm * 0.35));
      const radius = Math.max(0.65, 1.45 * (1 - depth / 1.95));
      bgCtx.fillStyle = `rgba(244, 246, 252, ${alpha.toFixed(3)})`;
      bgCtx.beginPath(); bgCtx.arc(sx, sy, radius, 0, Math.PI * 2); bgCtx.fill();
    }
    if (!reduceMotion) requestAnimationFrame(render);
  }
  resize();
  if (!reduceMotion) render();
}

if (typeof document !== 'undefined') init();
