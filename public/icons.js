// One consistent line-icon set for the whole app (24px grid, 1.75 stroke, currentColor).
const paths = {
  media: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9h18M7 5v4M12 5v4M17 5v4"/>',
  titles: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  motion: '<path d="M4 17c3-8 6-8 8 0s5 8 8 0"/><circle cx="4" cy="17" r="1.2"/><circle cx="20" cy="17" r="1.2"/>',
  autocut: '<path d="M4 20 15 9M14 4l1.2 2.8L18 8l-2.8 1.2L14 12l-1.2-2.8L10 8l2.8-1.2zM19 13l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/>',
  graphics: '<rect x="3.5" y="3.5" width="8" height="8" rx="1.5"/><circle cx="17" cy="7.5" r="4"/><path d="m7.5 13.5 4.5 7.5H3z"/><path d="M14 14h7v7h-7z"/>',
  generate: '<path d="M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9zM18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  edit: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  effects: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16zM12 8.5h4M12 12h5M12 15.5h4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  color: '<path d="M12 3.5c3.5 4 6 7.2 6 10.2A6 6 0 0 1 6 13.7c0-3 2.5-6.2 6-10.2z"/><path d="M9 14a3 3 0 0 0 3 3"/>',
  audio: '<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0"/>',
  fusion: '<path d="m12 3 4 4-4 4-4-4zM12 13l4 4-4 4-4-4z"/><path d="M3 12h4M17 12h4"/>',
  deliver: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  import: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  captions: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 10.5a2 2 0 1 0 0 3M16 10.5a2 2 0 1 0 0 3"/>',
  split: '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8 8.5 20 18M8 15.5 20 6"/>',
  duplicate: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  remove: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  pause: '<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor"/>',
  restart: '<path d="M6 5v14"/><path d="M18 5.5v13L9 12z" fill="currentColor"/>',
  keyframe: '<path d="m12 4 8 8-8 8-8-8z"/>',
  lut: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 4v16"/>',
  home: '<path d="m4 11 8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
};

export function icon(name, {size = 16, label = ''} = {}) {
  const body = paths[name];
  if (!body) return '';
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${body}</svg>`;
}
export const iconNames = Object.keys(paths);

// The Style My Video mark: a play frame with a brush stroke sweeping through it ("style" + "video").
export function logoMark(size = 32) {
  return `<svg class="logo-mark" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">
  <defs><linearGradient id="smv-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e4ff6b"/><stop offset="1" stop-color="#7cf7c6"/></linearGradient></defs>
  <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#smv-g)"/>
  <path d="M14 12.2c0-1.4 1.5-2.3 2.7-1.6l11 6.6c1.2.7 1.2 2.4 0 3.1l-11 6.6c-1.2.7-2.7-.2-2.7-1.6z" fill="#121410"/>
  <path d="M30.5 6.5l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" fill="#121410"/>
  <path d="M9 31.5c4.5-1.6 9-1.9 13.5-.9" fill="none" stroke="#121410" stroke-width="2.4" stroke-linecap="round"/>
</svg>`;
}

// Puts an icon in front of a button's label, dropping any old glyph prefix.
export function decorate(button, name) {
  if (!button || button.querySelector('svg.icon')) return;
  const text = button.textContent.replace(/^[^\p{L}\p{N}"'(]+/u, '').trim();
  const iconOnly = !text || button.dataset.iconOnly === 'true';
  button.innerHTML = icon(name) + (iconOnly ? '' : `<span>${text.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</span>`);
  button.classList.add('has-icon');
  if (iconOnly) button.classList.add('icon-only');
}

const tabIcons = {media:'media', titles:'titles', motion:'motion', autocut:'autocut', graphics:'graphics', generate:'generate', edit:'edit', effects:'effects', person:'layers', color:'color', audio:'audio', fusion:'fusion', deliver:'deliver'};
const idIcons = {'new-cut':'plus', undo:'undo', export:'deliver', import:'plus', upload:'import', 'add-title':'titles', 'auto-captions':'captions', captions:'import',
  restart:'restart', 'timeline-add':'plus', cut:'split', duplicate:'duplicate', delete:'remove', 'zoom-out':'minus', 'zoom-in':'plus', 'generate-submit':'generate', 'run-autocut':'autocut', 'add-motion':'motion', 'add-sound':'audio'};

export function applyIcons(root = document) {
  for (const button of root.querySelectorAll('[data-tab]')) if (tabIcons[button.dataset.tab]) decorate(button, tabIcons[button.dataset.tab]);
  for (const [id, name] of Object.entries(idIcons)) decorate(root.getElementById?.(id) ?? root.querySelector('#' + id), name);
  const spark = root.querySelector?.('#spark');
  if (spark && !spark.firstChild) spark.innerHTML = icon('generate', {size: 16});
  const brand = root.querySelector('.brand .logo');
  if (brand && !brand.querySelector('svg')) { brand.innerHTML = logoMark(32); brand.classList.add('has-mark'); }
}

export function setPlayIcon(button, playing) {
  button.innerHTML = icon(playing ? 'pause' : 'play', {size: 18});
  button.setAttribute('aria-label', playing ? 'Pause' : 'Play');
}
