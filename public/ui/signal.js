// Signal shell: workspaces, page bar, resizable panels and the ⌘K command bar.
// It only arranges the existing editor; every tool still runs through the editor's own buttons.
import {installScopes} from './scopes.js';
import {workspaces, defaults} from './workspaces.js';

const storeKey = 'smv-signal-layout';
const $ = id => document.getElementById(id);

function ready() {
  return new Promise(resolve => {
    const check = () => document.querySelector('.inspector [data-tab="deliver"]') && document.querySelector('.library [data-tab="media"]') ? resolve() : setTimeout(check, 40);
    check();
  });
}

await ready();
document.body.classList.add('signal');
const layouts = (() => { try { return JSON.parse(localStorage.getItem(storeKey)) || {}; } catch { return {}; } })();
let current;

// ---------- Page bar ----------
const pagebar = document.createElement('nav');
pagebar.className = 'sig-pagebar';
pagebar.setAttribute('aria-label', 'Workspaces');
const pages = document.createElement('div');
pages.className = 'sig-pages';
workspaces.forEach((ws, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.ws = ws.id;
  button.title = `${ws.label} · ${ws.hint} (Alt+${index + 1})`;
  button.dataset.icon = ws.icon;
  button.setAttribute('aria-label', `${ws.label} workspace`);
  button.innerHTML = `<span>${ws.label}</span><kbd>${index + 1}</kbd>`;
  button.onclick = () => setWorkspace(ws.id);
  pages.append(button);
});
const meta = document.createElement('span');
meta.className = 'sig-meta';
const shortcuts = document.createElement('span');
shortcuts.className = 'sig-meta';
shortcuts.innerHTML = '<kbd class="sig-kbd">⌘K</kbd> commands';
pagebar.append(shortcuts, pages, meta);
document.querySelector('footer').before(pagebar);
const updateMeta = () => { meta.textContent = `${$('ratio')?.value || '16:9'} · 30 fps · ${$('duration')?.textContent || ''}`; };
updateMeta();
new MutationObserver(updateMeta).observe($('duration'), {childList:true, characterData:true, subtree:true});
$('ratio')?.addEventListener('change', updateMeta);

// ---------- Workspaces ----------
function setWorkspace(id, {save = true} = {}) {
  const ws = workspaces.find(item => item.id === id) || workspaces[1];
  current = ws;
  document.body.dataset.ws = ws.id;
  for (const button of pages.children) button.setAttribute('aria-current', button.dataset.ws === ws.id ? 'page' : 'false');
  for (const [side, allowed] of [['.library', ws.library], ['.inspector', ws.inspector]]) {
    const buttons = [...document.querySelectorAll(`${side} nav [data-tab]`)];
    for (const button of buttons) { button.classList.toggle('sig-off', !allowed.includes(button.dataset.tab)); button.classList.remove('sig-visit'); }
    const open = buttons.find(button => button.classList.contains('current') && allowed.includes(button.dataset.tab));
    if (!open) buttons.find(button => button.dataset.tab === allowed[0])?.click();
  }
  applyLayout();
  if (save) localStorage.setItem('smv-signal-ws', ws.id);
  window.dispatchEvent(new CustomEvent('signal:workspace', {detail:ws.id}));
}
// The editor sometimes opens a panel itself (a clip click opens Clip settings). If that panel is not
// part of this workspace, show its tab as a visiting tab instead of leaving a panel with no tab.
const homeOf = tab => workspaces.find(ws => ws.library.includes(tab) || ws.inspector.includes(tab));
new MutationObserver(() => {
  for (const button of document.querySelectorAll('.library nav [data-tab], .inspector nav [data-tab]')) {
    const allowed = current && (current.library.includes(button.dataset.tab) || current.inspector.includes(button.dataset.tab));
    if (allowed) continue;
    const isCurrent = button.classList.contains('current');
    button.classList.toggle('sig-off', !isCurrent);
    button.classList.toggle('sig-visit', isCurrent);
  }
}).observe(document.querySelector('.workspace'), {subtree:true, attributes:true, attributeFilter:['class']});
function openTab(button) {
  const home = homeOf(button.dataset.tab);
  if (button.classList.contains('sig-off') && home) setWorkspace(home.id);
  button.click();
}

// ---------- Resizable panels ----------
function applyLayout() {
  const [lib, insp, tl] = layouts[current.id] || defaults[current.id];
  const style = document.body.style;
  style.setProperty('--lib-w', lib + 'px');
  style.setProperty('--insp-w', insp + 'px');
  style.setProperty('--tl-h', tl + 'px');
  style.setProperty('--track-h', Math.round(Math.max(26, Math.min(96, (tl - 46 - 25 - 2) / 5))) + 'px');
}
function gutter(parent, kind, side, onDrag) {
  const handle = document.createElement('div');
  handle.className = `sig-gutter ${kind} ${side}`;
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-orientation', kind === 'col' ? 'vertical' : 'horizontal');
  handle.title = 'Drag to resize · double-click to reset';
  handle.addEventListener('pointerdown', event => {
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    handle.classList.add('drag'); document.body.classList.add('sig-resizing');
    const start = {x:event.clientX, y:event.clientY, sizes:[...(layouts[current.id] || defaults[current.id])]};
    const move = moveEvent => {
      layouts[current.id] = onDrag(start, moveEvent.clientX - start.x, moveEvent.clientY - start.y);
      applyLayout();
    };
    const up = () => {
      handle.classList.remove('drag'); document.body.classList.remove('sig-resizing');
      handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up);
      localStorage.setItem(storeKey, JSON.stringify(layouts));
      window.dispatchEvent(new Event('resize'));
    };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up);
  });
  handle.addEventListener('dblclick', () => { delete layouts[current.id]; localStorage.setItem(storeKey, JSON.stringify(layouts)); applyLayout(); window.dispatchEvent(new Event('resize')); });
  parent.append(handle);
}
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
gutter(document.querySelector('.library'), 'col', 'right', ({sizes}, dx) => [clamp(sizes[0] + dx, 200, 460), sizes[1], sizes[2]]);
gutter(document.querySelector('.inspector'), 'col', 'left', ({sizes}, dx) => [sizes[0], clamp(sizes[1] - dx, 260, 620), sizes[2]]);
gutter(document.querySelector('.sequence'), 'row', 'top', ({sizes}, dx, dy) => [sizes[0], sizes[1], clamp(sizes[2] - dy, 150, Math.round(innerHeight * .6))]);

// ---------- Command bar (⌘K) ----------
const palette = document.createElement('div');
palette.className = 'sig-palette';
palette.hidden = true;
palette.innerHTML = '<div role="dialog" aria-label="Command bar"><input type="search" placeholder="Type a command: split, color, captions, export…" aria-label="Search commands" autocomplete="off"><ul role="listbox"></ul><footer><span><kbd class="sig-kbd">↑↓</kbd> move</span><span><kbd class="sig-kbd">↵</kbd> run</span><span><kbd class="sig-kbd">esc</kbd> close</span></footer></div>';
document.body.append(palette);
const search = palette.querySelector('input'), list = palette.querySelector('ul');
const press = id => () => $(id)?.click();
const tabLabel = button => button.getAttribute('aria-label') || button.textContent.trim();
function commands() {
  const items = workspaces.map((ws, index) => ({group:'Workspace', label:`${ws.label} workspace`, words:ws.hint, keys:`Alt ${index + 1}`, run:() => setWorkspace(ws.id)}));
  for (const button of document.querySelectorAll('.library nav [data-tab], .inspector nav [data-tab]')) {
    items.push({group:'Panel', label:`Open ${tabLabel(button)}`, words:button.dataset.tab, run:() => openTab(button)});
  }
  const actions = [
    ['Play or pause', 'play', 'Space', 'playback'], ['Jump to start', 'restart', '', 'home'], ['Split at playhead', 'cut', 'S', 'blade razor'],
    ['Duplicate selected clip', 'duplicate', '', 'copy'], ['Remove selected clip', 'delete', 'Delete', 'ripple'], ['Undo', 'undo', '⌘Z', ''],
    ['Export video', 'export', '', 'render deliver'], ['Start a blank cut', 'new-cut', '', 'new project'], ['Import media', 'import', '', 'upload files'],
    ['Add title at playhead', 'add-title', '', 'text'], ['Transcribe timeline', 'auto-captions', '', 'captions subtitles whisper speech'],
    ['Import SRT captions', 'captions', '', 'subtitles'], ['Build automatic edit', 'run-autocut', '', 'auto edit'], ['Add motion title', 'add-motion', '', 'kinetic text'],
    ['Add sound cue', 'add-sound', '', 'sfx'], ['Zoom timeline in', 'zoom-in', '', ''], ['Zoom timeline out', 'zoom-out', '', ''], ['Reset colour grade', 'reset-grade', '', 'color'],
  ];
  for (const [label, id, keys, words] of actions) if ($(id)) items.push({group:'Action', label, words, keys, run:press(id)});
  return items;
}
let shown = [], active = 0;
function score(item, query) {
  if (!query) return 1;
  const hay = `${item.label} ${item.words || ''} ${item.group}`.toLowerCase();
  if (hay.includes(query)) return 3 - hay.indexOf(query) / 100;
  let at = 0;
  for (const char of query) { at = hay.indexOf(char, at); if (at < 0) return 0; at++; }
  return .5;
}
function renderPalette() {
  const query = search.value.trim().toLowerCase();
  const words = query.split(/\s+/).filter(Boolean);
  shown = commands().map(item => ({item, s:words.length ? words.reduce((sum, word) => sum + (score(item, word) || -99), 0) : 1}))
    .filter(entry => entry.s > 0);
  // When some commands contain every typed word, hide the loose letter-by-letter matches.
  const strong = words.length * 2;
  if (shown.some(entry => entry.s >= strong)) shown = shown.filter(entry => entry.s >= strong);
  shown = shown.sort((a, b) => b.s - a.s).slice(0, 40).map(entry => entry.item);
  active = Math.min(active, Math.max(0, shown.length - 1));
  list.replaceChildren(...shown.map((item, index) => {
    const row = document.createElement('li');
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(index === active));
    row.innerHTML = `<span class="sig-group"></span><span></span>${item.keys ? '<small><kbd class="sig-kbd"></kbd></small>' : ''}`;
    row.children[0].textContent = item.group; row.children[1].textContent = item.label;
    if (item.keys) row.querySelector('kbd').textContent = item.keys;
    row.onmousemove = () => { if (active !== index) { active = index; renderPalette(); } };
    row.onclick = () => runCommand(item);
    return row;
  }));
  if (!shown.length) list.innerHTML = '<li class="sig-empty">No command matches. Try “split”, “color” or “captions”.</li>';
  list.children[active]?.scrollIntoView?.({block:'nearest'});
}
function openPalette() { palette.hidden = false; search.value = ''; active = 0; renderPalette(); search.focus(); }
function closePalette() { palette.hidden = true; }
function runCommand(item) { closePalette(); item.run(); }
search.addEventListener('input', () => { active = 0; renderPalette(); });
search.addEventListener('keydown', event => {
  if (event.key === 'ArrowDown') { event.preventDefault(); active = Math.min(shown.length - 1, active + 1); renderPalette(); }
  if (event.key === 'ArrowUp') { event.preventDefault(); active = Math.max(0, active - 1); renderPalette(); }
  if (event.key === 'Enter' && shown[active]) { event.preventDefault(); runCommand(shown[active]); }
  if (event.key === 'Escape') { event.preventDefault(); closePalette(); }
});
palette.addEventListener('mousedown', event => { if (event.target === palette) closePalette(); });

const intent = document.createElement('button');
intent.type = 'button';
intent.className = 'sig-intent';
intent.title = 'Command bar (⌘K)';
intent.dataset.icon = 'search';
intent.setAttribute('aria-label', 'Search commands');
intent.innerHTML = '<span>Search commands</span><kbd>⌘K</kbd>';
intent.onclick = openPalette;
document.querySelector('.actions').prepend(intent);

document.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); palette.hidden ? openPalette() : closePalette(); return; }
  if (event.altKey && !event.metaKey && !event.ctrlKey && /^Digit[1-6]$/.test(event.code)) { event.preventDefault(); setWorkspace(workspaces[Number(event.code.slice(5)) - 1].id); }
}, true);

installScopes();
import('./panels.js').catch(error => console.warn('Signal panels unavailable:', error));
setWorkspace(new URLSearchParams(location.search).get('ws') || localStorage.getItem('smv-signal-ws') || 'edit', {save:false});
