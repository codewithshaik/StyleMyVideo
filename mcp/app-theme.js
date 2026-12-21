// One look for every Style My Video screen inside Claude: colours, type and controls.
// Blue marks only two things: where you are, and the main action. The person's own footage carries the rest.
import {fontCatalog, nearestFace} from '../public/fonts.js';
const face = (site, family, file, weight, style = 'normal') => `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};font-display:swap;src:url(${site}/fonts/${file}.woff2) format("woff2")}`;
export const appFonts = site => [['Bricolage Grotesque', 'bricolage-grotesque-600-normal', 600], ['Bricolage Grotesque', 'bricolage-grotesque-800-normal', 800], ['Plus Jakarta Sans', 'plus-jakarta-sans-500-normal', 500], ['Plus Jakarta Sans', 'plus-jakarta-sans-700-normal', 700], ['Instrument Serif', 'instrument-serif-400-italic', 400, 'italic']].map(item => face(site, ...item)).join('');
/** One face of every caption font, so the font buttons show the real letters. */
export const captionFonts = site => fontCatalog.map(font => { const [weight, style] = nearestFace(font, 700); return face(site, font.family, `${font.id}-${weight}-${style}`, weight, style); }).join('');
export const brandMark = '<span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"><path d="M12 3l9 9-9 9-9-9z"/><path d="M12 8.6l3.4 3.4-3.4 3.4L8.6 12z" fill="#fff" stroke="none"/></svg></span>';
export const appTheme = `
:root{color-scheme:dark;--bg:#07090d;--panel:#0f1218;--panel2:#161a22;--panel3:#1e232d;--line:#1f2530;--line2:#323a48;--text:#eef1f6;--dim:#a9b1c0;--faint:#7f8899;--accent:#2f7bff;--accent-text:#7db0ff;--accent-soft:#11264d;--ok:#43d69b;--warn:#ffc857;--bad:#ff7a85;
--caps:#dfe5ef;--media:#5b9bff;--gfx:#a48bff;--sfx:#ff9d5c;--color:#f07db4;--layer:#43d69b;--audio:#3cc5bd;--razor:#8fb6ff;
--display:"Bricolage Grotesque",system-ui,sans-serif;--ui:"Plus Jakarta Sans",system-ui,sans-serif;--serif:"Instrument Serif",Georgia,serif;--mono:ui-monospace,"SF Mono",Menlo,monospace;--font-ui:var(--ui)}
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--text);font:500 13px/1.5 var(--ui);-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
h1,h2,h3,p,dl,dd{margin:0}h1{font:800 clamp(24px,3.4vw,34px)/1.08 var(--display);letter-spacing:-.03em;text-wrap:balance}h1 em{font:italic 400 1.1em/1 var(--serif);color:var(--accent-text);letter-spacing:-.01em}h2{font:600 17px/1.25 var(--display);letter-spacing:-.01em}
p{color:var(--dim);max-width:68ch}small{color:var(--faint);font-size:12px}
button,a.button{font:700 13px/1.25 var(--ui);color:var(--text);background:var(--panel2);border:1px solid var(--line2);border-radius:8px;padding:8px 13px;min-height:36px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:7px;transition:background .14s,border-color .14s}
button:hover:not(:disabled),a.button:hover{background:var(--panel3);border-color:#475166}button:disabled{opacity:.42;cursor:not-allowed}button svg.icon{flex:none}button svg[data-action-icon=arrow],.rail svg{display:none!important}
button.primary,.btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}button.primary:hover:not(:disabled),.btn.primary:hover:not(:disabled){background:#4a8cff;border-color:#4a8cff}
button.quiet{background:transparent;border-color:transparent;color:var(--dim)}button.quiet:hover:not(:disabled){color:var(--text);background:var(--panel2)}
button[aria-pressed=true],.pill.on{background:var(--accent-soft);border-color:var(--accent);color:#fff}
:focus-visible{outline:2px solid var(--accent-text);outline-offset:2px}
input:not([type=range]):not([type=checkbox]):not([type=color]),textarea,select{width:100%;min-width:0;font:500 13px/1.45 var(--ui);color:var(--text);background:#0a0d12;border:1px solid var(--line2);border-radius:8px;padding:8px 11px;min-height:36px}textarea{resize:vertical}
input[type=color]{width:40px;min-height:36px;padding:3px;background:#0a0d12;border:1px solid var(--line2);border-radius:8px;cursor:pointer}input[type=range]{width:100%;min-width:60px;accent-color:var(--accent);cursor:pointer}::placeholder{color:var(--faint)}
.mark{display:grid;place-items:center;width:28px;height:28px;border-radius:7px;background:var(--accent);flex:none}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.between{justify-content:space-between}.grow{flex:1;min-width:140px}
.pill{border-radius:99px;min-height:32px;padding:6px 13px;color:var(--dim);font-weight:500}.pill.on{font-weight:700}
.head{display:flex;align-items:center;gap:12px;padding:0 20px;min-height:58px;border-bottom:1px solid var(--line)}.head>b{font:600 15px/1 var(--display);white-space:nowrap}
.rail{display:flex;padding:0 12px;border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:none}.rail::-webkit-scrollbar{display:none}
.rail button{flex:1 0 auto;background:none;border:0;border-radius:0;padding:14px 12px 13px;color:var(--faint);white-space:nowrap;border-bottom:2px solid transparent;margin-bottom:-1px}.rail button:hover:not(:disabled){background:none;color:var(--text)}.rail button.done{color:var(--dim)}.rail button.on,.rail button[aria-current=step]{color:var(--text);border-bottom-color:var(--accent)}.rail button:focus-visible{outline-offset:-4px}
.rail i{font-style:normal;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font:700 11px/1 var(--ui);background:var(--panel3);color:var(--dim)}.rail .done i{background:#123328;color:var(--ok)}.rail .on i,.rail [aria-current=step] i{background:var(--accent);color:#fff}
.preset-gallery-tools{display:flex;gap:8px;margin:10px 0;align-items:center}.preset-gallery-tools input{width:auto!important;flex:1}
.preset-preview-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(108px,1fr));gap:10px;max-height:430px;overflow:auto;padding:2px;overscroll-behavior:contain}
.preset-card{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:0;min-width:0;overflow:hidden;padding:0;border-color:var(--line);background:var(--panel2);text-align:left}.preset-card canvas{display:block;width:100%;height:auto;aspect-ratio:9/16;background:#0a0d12}
.preset-name{font:500 12px/1.3 var(--ui);padding:8px 9px;min-height:40px}.preset-name svg.icon{display:none}.preset-card[aria-pressed=true]{box-shadow:0 0 0 1px var(--accent)}.preset-empty{color:var(--dim)}
.preset-section{border:1px solid var(--line);border-radius:12px;background:var(--panel);padding:4px 16px}.preset-section[open]{padding-bottom:16px}.preset-section>summary{cursor:pointer;padding:12px 0;font:600 15px/1.3 var(--display)}.preset-section .field{margin-top:10px}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
`;
