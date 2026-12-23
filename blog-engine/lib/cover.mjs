// Animated SVG cover art for each article: brand colours, the title, and a motion motif that
// shows what the article is about. The resting frame is a complete picture, so a PNG made from
// it (for social previews) looks right even though the SVG moves in the browser.
import { escapeHtml } from './markdown.mjs';

const W = 1200;
const H = 630;

function wrap(text, maxChars, maxLines) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars && line) { lines.push(line); line = word; }
    else line = (line + ' ' + word).trim();
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s+\S*$/, '') + '…';
    return kept;
  }
  return lines;
}

function hash(text) {
  let h = 2166136261;
  for (const char of String(text)) { h ^= char.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const MOTIFS = {
  clips: (t) => `
  <g transform="translate(800 95)">
    <rect class="m-frame m-a" x="0" y="40" width="150" height="270" rx="18" fill="${t.surface2}" stroke="${t.accent}" stroke-width="3"/>
    <rect class="m-frame m-b" x="120" y="0" width="170" height="300" rx="20" fill="${t.surface}" stroke="${t.accent2}" stroke-width="3"/>
    <rect class="m-frame m-c" x="250" y="60" width="130" height="235" rx="16" fill="${t.surface2}" stroke="${t.accent}" stroke-width="3" opacity="0.9"/>
    <rect x="140" y="230" width="130" height="16" rx="8" fill="${t.accent}" class="m-pulse"/>
    <rect x="160" y="254" width="90" height="12" rx="6" fill="${t.text}" opacity="0.8"/>
    <polygon points="190,120 190,170 232,145" fill="${t.text}" class="m-pulse"/>
    <g transform="translate(-30 360)">
      <rect width="440" height="48" rx="12" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="14" y="12" width="70" height="24" rx="6" fill="${t.accent}"/><rect x="92" y="12" width="120" height="24" rx="6" fill="${t.accent2}" opacity="0.8"/>
      <rect x="220" y="12" width="56" height="24" rx="6" fill="${t.accent}" opacity="0.6"/><rect x="284" y="12" width="140" height="24" rx="6" fill="${t.accent2}" opacity="0.5"/>
      <rect class="m-playhead" x="150" y="4" width="3" height="40" fill="${t.text}"/>
    </g>
  </g>`,
  captions: (t) => `
  <g transform="translate(790 120)">
    <rect x="40" y="0" width="300" height="390" rx="28" fill="${t.surface}" stroke="${t.border}" stroke-width="2"/>
    <circle cx="190" cy="140" r="62" fill="${t.surface2}"/><rect x="128" y="200" width="124" height="120" rx="60" fill="${t.surface2}"/>
    <g class="m-word m-w1"><rect x="60" y="250" width="120" height="50" rx="10" fill="${t.accent}"/><text x="120" y="284" text-anchor="middle" font-size="26" font-weight="800" fill="${t.accentInk}">STOP</text></g>
    <g class="m-word m-w2"><rect x="186" y="250" width="134" height="50" rx="10" fill="${t.text}"/><text x="253" y="284" text-anchor="middle" font-size="26" font-weight="800" fill="${t.bg}">SCROLLING</text></g>
    <g class="m-word m-w3"><rect x="110" y="310" width="160" height="44" rx="10" fill="${t.accent2}"/><text x="190" y="341" text-anchor="middle" font-size="24" font-weight="800" fill="${t.bg}">WATCH THIS</text></g>
  </g>`,
  waveform: (t) => {
    const bars = Array.from({ length: 22 }, (_, i) => {
      const h = 40 + ((i * 37) % 150);
      return `<rect class="m-bar" style="animation-delay:${(i % 7) * 0.12}s" x="${i * 18}" y="${100 - h / 2}" width="10" height="${h}" rx="5" fill="${i % 3 ? t.accent : t.accent2}"/>`;
    }).join('');
    return `<g transform="translate(790 160)"><rect x="-20" y="-40" width="440" height="280" rx="24" fill="${t.surface}" stroke="${t.border}"/>${bars}
      <g transform="translate(40 190)"><rect width="100" height="30" rx="15" fill="${t.accent}" class="m-pulse"/><text x="50" y="21" text-anchor="middle" font-size="15" font-weight="700" fill="${t.accentInk}">CLIP 01</text></g>
      <g transform="translate(160 190)"><rect width="100" height="30" rx="15" fill="${t.surface2}" stroke="${t.accent2}"/><text x="50" y="21" text-anchor="middle" font-size="15" font-weight="700" fill="${t.text}">CLIP 02</text></g></g>`;
  },
  timeline: (t) => {
    const track = (y, color, blocks) => blocks.map(([x, w]) => `<rect x="${x}" y="${y}" width="${w}" height="34" rx="8" fill="${color}"/>`).join('');
    return `<g transform="translate(770 150)"><rect x="-20" y="-50" width="460" height="320" rx="24" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="0" y="-30" width="420" height="90" rx="12" fill="${t.surface2}"/><polygon points="196,0 196,32 222,16" fill="${t.text}" class="m-pulse"/>
      ${track(80, t.accent, [[0, 120], [128, 90], [226, 150]])}${track(124, t.accent2, [[30, 160], [200, 110]])}${track(168, t.muted, [[0, 70], [80, 60], [150, 200]])}
      <rect class="m-playhead" x="140" y="70" width="3" height="146" fill="${t.text}"/></g>`;
  },
  compare: (t) => `
  <g transform="translate(780 120)">
    <rect x="0" y="0" width="400" height="390" rx="24" fill="${t.surface2}"/>
    <g class="m-wipe"><rect x="0" y="0" width="200" height="390" rx="24" fill="${t.surface}"/><text x="100" y="40" text-anchor="middle" font-size="18" font-weight="700" fill="${t.muted}">MANUAL</text></g>
    <text x="300" y="40" text-anchor="middle" font-size="18" font-weight="700" fill="${t.accent2}">AI-ASSISTED</text>
    <rect x="230" y="70" width="140" height="250" rx="16" fill="${t.bg}" stroke="${t.accent}" stroke-width="3"/>
    <rect x="245" y="270" width="110" height="22" rx="6" fill="${t.accent}"/>
    <rect x="30" y="70" width="140" height="250" rx="16" fill="${t.bg}" stroke="${t.border}" stroke-width="3"/>
    <rect class="m-divider" x="199" y="0" width="3" height="390" fill="${t.text}"/>
  </g>`,
  cinema: (t) => `
  <g transform="translate(760 120)">
    <rect x="0" y="0" width="420" height="390" rx="24" fill="${t.surface}"/>
    <rect x="0" y="0" width="420" height="60" rx="24" fill="#000"/><rect x="0" y="330" width="420" height="60" rx="24" fill="#000"/>
    <circle cx="210" cy="190" r="70" fill="${t.surface2}"/><rect x="140" y="250" width="140" height="80" rx="40" fill="${t.surface2}"/>
    <circle class="m-flare" cx="330" cy="110" r="38" fill="${t.accent2}" opacity="0.35"/>
    <circle class="m-flare" cx="330" cy="110" r="12" fill="${t.text}" opacity="0.8"/>
    <rect x="30" y="80" width="80" height="22" rx="6" fill="${t.accent}"/><text x="70" y="96" text-anchor="middle" font-size="13" font-weight="700" fill="${t.accentInk}">2.39 : 1</text>
  </g>`,
  brand: (t) => `
  <g transform="translate(800 110)">
    <g opacity="0.35" stroke="${t.border}">${Array.from({ length: 9 }, (_, i) => `<line x1="${i * 45}" y1="0" x2="${i * 45}" y2="400"/><line x1="0" y1="${i * 50}" x2="360" y2="${i * 50}"/>`).join('')}</g>
    <rect class="m-frame m-a" x="40" y="60" width="160" height="160" fill="${t.accent}"/>
    <circle class="m-frame m-b" cx="250" cy="250" r="90" fill="none" stroke="${t.text}" stroke-width="10"/>
    <rect class="m-frame m-c" x="150" y="300" width="200" height="40" fill="${t.accent2}"/>
  </g>`,
};

export function coverSvg(post, config) {
  const t = config.theme;
  const motif = MOTIFS[post.data.coverMotif] ? post.data.coverMotif : 'clips';
  const seed = hash(post.slug);
  const lines = wrap(post.data.coverTitle || post.title, 22, 4);
  const size = lines.length > 3 ? 50 : 58;
  const titleY = 300 - ((lines.length - 1) * size * 1.1) / 2;
  const title = lines.map((line, index) => `<tspan x="80" y="${titleY + index * size * 1.12}">${escapeHtml(line)}</tspan>`).join('');
  const fontDisplay = escapeHtml(t.fontDisplay.replace(/"/g, "'"));
  const blobX = 300 + (seed % 400);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeHtml(post.data.coverAlt || post.title)}">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bg}"/><stop offset="1" stop-color="${t.surface}"/></linearGradient>
  <radialGradient id="glowA" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${t.accent}" stop-opacity="0.55"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowB" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${t.accent2}" stop-opacity="0.45"/><stop offset="1" stop-color="${t.accent2}" stop-opacity="0"/></radialGradient>
  <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill="${t.text}" opacity="0.08"/></pattern>
</defs>
<style>
  text { font-family: ${fontDisplay}; }
  .m-blob { animation: drift 14s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: center; }
  .m-blob2 { animation: drift 18s ease-in-out infinite alternate-reverse; transform-box: fill-box; transform-origin: center; }
  .m-frame { animation: float 6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
  .m-b { animation-delay: -2s; } .m-c { animation-delay: -4s; }
  .m-pulse { animation: pulse 2.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
  .m-playhead { animation: scan 5s linear infinite; }
  .m-bar { animation: eq 1.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
  .m-word { animation: pop 4.5s ease-out infinite; transform-box: fill-box; transform-origin: center; }
  .m-w2 { animation-delay: .5s; } .m-w3 { animation-delay: 1s; }
  .m-divider, .m-wipe { animation: wipe 6s ease-in-out infinite alternate; }
  .m-flare { animation: pulse 3s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
  .m-sweep { animation: sweep 7s ease-in-out infinite; }
  @keyframes drift { from { transform: translate(0,0) scale(1); } to { transform: translate(60px,-40px) scale(1.15); } }
  @keyframes float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-14px); } }
  @keyframes pulse { 0%,100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.06); opacity: .85; } }
  @keyframes scan { from { transform: translateX(-140px); } to { transform: translateX(270px); } }
  @keyframes eq { 0%,100% { transform: scaleY(1); } 50% { transform: scaleY(.45); } }
  @keyframes pop { 0%,8% { transform: scale(.6); opacity: 0; } 14%,85% { transform: scale(1); opacity: 1; } 100% { transform: scale(1); opacity: 0; } }
  @keyframes wipe { from { transform: translateX(0); } to { transform: translateX(-60px); } }
  @keyframes sweep { 0% { transform: translateX(-400px); } 60%,100% { transform: translateX(1400px); } }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
</style>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#dots)"/>
<circle class="m-blob" cx="${blobX}" cy="120" r="320" fill="url(#glowA)"/>
<circle class="m-blob2" cx="${W - 200}" cy="${H - 60}" r="300" fill="url(#glowB)"/>
<rect class="m-sweep" x="0" y="0" width="120" height="${H}" fill="${t.text}" opacity="0.04" transform="skewX(-20)"/>
<g>
  <rect x="80" y="${titleY - size - 70}" rx="16" height="34" width="${Math.min(360, 26 + post.category.length * 11)}" fill="${t.accent}"/>
  <text x="96" y="${titleY - size - 47}" font-size="16" font-weight="700" letter-spacing="2" fill="${t.accentInk}">${escapeHtml(post.category.toUpperCase())}</text>
  <text font-size="${size}" font-weight="800" fill="${t.text}" letter-spacing="-1">${title}</text>
  <text x="80" y="${H - 56}" font-size="20" font-weight="700" fill="${t.muted}" letter-spacing="1">${escapeHtml(config.site.name)}</text>
  <rect x="80" y="${H - 44}" width="64" height="4" rx="2" fill="${t.accent2}"/>
</g>
${MOTIFS[motif](t)}
</svg>
`;
}
