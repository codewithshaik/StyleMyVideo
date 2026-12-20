// HTML shell for the project studio MCP app: a pro editor layout (media pool, source,
// activity feed, program monitor, scopes, colour, captions, multi-track timeline).
// The script is bundled from mcp/project-widget.js.
export const projectWidgetHtml = siteUrl => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Style My Video · Studio</title><style>
:root{color-scheme:dark;--bg:#0a0a0c;--panel:#131317;--panel2:#17171c;--panel3:#1d1d24;--line:#26262c;--line2:#34343d;--text:#f2f2f4;--dim:#8a8a94;--faint:#5a5a64;--accent:#f0e04a;--ok:#5ce08a;
--caps:#f0e04a;--media:#4da3ff;--gfx:#a78bfa;--sfx:#ff9f43;--color:#ff6fb5;--layer:#5ce08a;--audio:#35d0c0;--razor:#c4b5fd;
--mono:"JetBrains Mono","SF Mono",ui-monospace,Menlo,monospace;font:12px/1.35 Inter,"SF Pro Display",system-ui,sans-serif;color:var(--text)}
*{box-sizing:border-box}body{margin:0;background:var(--bg)}button{font:inherit;color:inherit;cursor:pointer}
.app{display:grid;grid-template-rows:40px minmax(430px,auto) auto auto 22px;gap:6px;padding:6px;min-width:0}
.top{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:0 10px}
.brand{display:flex;align-items:center;gap:12px}.brand b{font-weight:900;letter-spacing:-.03em}.brand b i{color:var(--accent);font-style:normal}
.menu{display:flex;gap:2px}.menu button{background:none;border:0;color:var(--dim);padding:5px 7px;border-radius:6px;font-size:11px}.menu button:hover,.menu button.on{color:var(--text);background:var(--panel3)}
.title{text-align:center}.title b{display:block;font-size:12px}.title small{color:var(--dim);font-size:10px;font-family:var(--mono)}
.actions{display:flex;justify-content:flex-end;gap:6px;align-items:center}.live{display:flex;gap:6px;align-items:center;border:1px solid rgba(92,224,138,.55);background:rgba(92,224,138,.12);color:var(--ok);padding:3px 9px;border-radius:99px;font-size:11px;font-family:var(--mono)}
.live i{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 8px var(--ok)}
.btn{border:1px solid var(--line2);background:var(--panel3);padding:5px 10px;border-radius:7px;font-size:11px;font-weight:650}.btn.primary{background:var(--accent);color:#141408;border-color:var(--accent)}.btn:disabled{opacity:.45;cursor:default}
.main{display:grid;grid-template-columns:160fr 220fr 250fr 250fr 290fr;gap:6px;min-height:0}
.col{display:grid;gap:6px;min-height:0;align-content:stretch}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:8px;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:6px}
.ph{display:flex;justify-content:space-between;align-items:center;gap:6px}.ph b{font-size:10px;letter-spacing:.1em;text-transform:uppercase}.ph small{color:var(--dim);font-family:var(--mono);font-size:10px}
.pool{display:grid;grid-template-columns:repeat(2,1fr);gap:4px;overflow:auto}.thumb{aspect-ratio:16/10;border-radius:5px;background:linear-gradient(135deg,#2a3140,#151820);border:1px solid var(--line);padding:3px;display:flex;align-items:flex-end;font-size:9px;color:var(--dim);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;cursor:pointer}
.thumb.sel{border-color:var(--accent)}.thumb.audio{background:repeating-linear-gradient(90deg,#1a3530 0 2px,#21423c 2px 4px)}
.gfx{display:grid;grid-template-columns:1fr 1fr;gap:4px}.gfx button{background:var(--panel2);border:1px solid var(--line);border-radius:6px;padding:4px 5px;font-size:10px;text-align:left;display:flex;gap:5px;align-items:center;white-space:nowrap;overflow:hidden}.gfx button i{width:6px;height:6px;border-radius:50%;background:var(--gfx);flex:none}
.source{flex:none}.src-view{aspect-ratio:16/10;border-radius:6px;background:linear-gradient(135deg,#3a2a20,#141016);position:relative;display:grid;place-items:center;color:var(--dim);font-size:10px;text-align:center;padding:8px}
.src-view .bracket{position:absolute;inset:14% 30%;border:1.5px dashed var(--accent);border-radius:4px}.src-view .tag{position:absolute;top:8%;left:30%;background:var(--accent);color:#111;font:700 8px var(--mono);padding:1px 4px;border-radius:2px}
.src-actions{display:flex;flex-wrap:wrap;gap:4px}.src-actions .btn{padding:3px 7px;font-size:10px}
.feed{flex:1;overflow:auto;font:10.5px/1.6 var(--mono);color:var(--dim);display:flex;flex-direction:column;gap:1px;min-height:120px}.feed div{display:grid;grid-template-columns:34px auto 1fr;gap:6px;align-items:baseline}.feed div span:last-child{color:#cfcfd6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chip{font:700 9px var(--mono);color:#111;padding:0 4px;border-radius:3px;white-space:nowrap}
.program{align-items:center}.monitor{position:relative;height:100%;max-height:520px;aspect-ratio:9/16;border-radius:12px;overflow:hidden;background:radial-gradient(circle at 50% 35%,#d4782f,#5c2416 55%,#1a0d0a);border:1px solid var(--line2)}
.monitor.r169{aspect-ratio:16/9;height:auto;width:100%}.monitor.r11{aspect-ratio:1;height:auto;width:100%}
.monitor .person{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:56%;height:62%;background:radial-gradient(ellipse at 50% 18%,#e9b38b 0 16%,transparent 17%),radial-gradient(ellipse at 50% 85%,#f0ece6 0 48%,transparent 49%);opacity:.9}
.monitor .ttl{position:absolute;top:9%;left:50%;transform:translateX(-50%);background:rgba(20,10,5,.62);border:1px solid rgba(255,255,255,.35);border-radius:8px;padding:4px 10px;text-align:center;font-weight:800;font-size:13px;white-space:nowrap;max-width:90%;overflow:hidden;text-overflow:ellipsis}.monitor .ttl small{display:block;font:600 8px var(--mono);color:#ffd;letter-spacing:.12em}
.monitor .cap{position:absolute;left:6%;right:6%;top:72%;text-align:center;font-weight:900;font-size:18px;line-height:1.1;text-shadow:0 2px 8px #000;letter-spacing:-.01em}.monitor .cap em{font-style:normal;background:var(--ok);color:#081;padding:0 4px;border-radius:4px}
.monitor .layers{position:absolute;right:6%;top:42%;display:grid;gap:3px}.monitor .layers span{font:700 8px var(--mono);background:rgba(167,139,250,.85);color:#111;padding:1px 4px;border-radius:3px}
.monitor .hud{position:absolute;left:4%;right:4%;bottom:3%;background:rgba(0,0,0,.6);border-radius:99px;font:10px var(--mono);padding:3px 9px;display:flex;justify-content:space-between}
.monitor .safe{position:absolute;inset:12% 6% 20% 6%;border:1px dashed rgba(255,255,255,.22);border-radius:4px;pointer-events:none}
canvas{width:100%;display:block;border-radius:6px;background:#0d0d10}
.scopes{display:grid;grid-template-columns:1fr 70px;gap:6px;flex:1}.meters{display:flex;gap:6px;justify-content:center;align-items:flex-end;height:100%}.meter{display:grid;gap:3px;justify-items:center;font:8px var(--mono);color:var(--dim)}.meter .bar{width:12px;height:120px;border-radius:3px;background:#0d0d10;position:relative;overflow:hidden}.meter .bar i{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(0deg,var(--ok),var(--accent) 75%,#ff5a5a)}
.lufs{font:700 11px var(--mono);color:var(--ok)}
.wheels{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;font:9px var(--mono);color:var(--dim)}.wheel{aspect-ratio:1;border-radius:50%;background:conic-gradient(from 90deg,#ff4d4d,#ffd24d,#7dff4d,#4dffd2,#4d7dff,#d24dff,#ff4d4d);position:relative;cursor:crosshair;box-shadow:inset 0 0 0 999px rgba(0,0,0,.08)}
.wheel::after{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#ddd 0,rgba(255,255,255,0) 70%)}.wheel i{position:absolute;width:9px;height:9px;border-radius:50%;border:2px solid #111;background:#fff;transform:translate(-50%,-50%);z-index:1;left:50%;top:50%}
.sliders{display:grid;gap:3px}.slider{display:grid;grid-template-columns:60px 1fr 38px;gap:6px;align-items:center;font-size:10px;color:var(--dim)}.slider output{font:10px var(--mono);text-align:right;color:var(--text)}input[type=range]{width:100%;accent-color:var(--accent);height:14px}
select{width:100%;background:var(--panel2);border:1px solid var(--line2);color:var(--text);border-radius:6px;padding:4px 6px;font-size:11px}
.row{display:flex;gap:4px;flex-wrap:wrap;align-items:center}.pill{border:1px solid var(--line2);background:var(--panel2);border-radius:99px;padding:2px 8px;font-size:10px}.pill.on{background:rgba(92,224,138,.15);border-color:var(--ok);color:var(--ok)}
.fonts{max-height:92px;overflow:auto;border:1px solid var(--line2);border-radius:6px;background:var(--panel2)}.fonts button{display:block;width:100%;text-align:left;background:none;border:0;padding:3px 8px;font-size:12px}.fonts button.on{background:#2d2d38}
.swatches{display:flex;gap:5px}.swatches button{width:16px;height:16px;border-radius:50%;border:2px solid transparent}.swatches button.on{border-color:#fff}
.swarm{display:grid;grid-template-columns:repeat(2,1fr);gap:2px 10px;font:9px var(--mono);color:var(--dim)}.swarm div{display:grid;grid-template-columns:38px 1fr;gap:4px;align-items:center}.swarm i{height:3px;border-radius:2px}
.timeline{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:6px 8px;display:grid;gap:4px}
.transport{display:flex;align-items:center;gap:10px;font:11px var(--mono);color:var(--dim)}.transport .tc{color:var(--accent);font-size:15px;font-weight:700}.transport .spacer{flex:1}.transport .btn{font-family:var(--mono)}
.tracks{display:grid;grid-template-columns:70px 1fr;gap:3px 6px;position:relative}.tname{font:9px var(--mono);color:var(--dim);align-self:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lane{position:relative;height:20px;background:#0f0f13;border-radius:4px}.ruler{height:16px;background:none;cursor:pointer;font:8px var(--mono);color:var(--faint)}.ruler span{position:absolute;top:2px;border-left:1px solid var(--line2);padding-left:2px}
.item{position:absolute;top:2px;bottom:2px;border-radius:3px;font:600 9px/16px var(--mono);color:#111;padding:0 4px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;cursor:pointer;border:1px solid rgba(0,0,0,.35)}
.item.sel{outline:2px solid #fff;z-index:2}.i-caps{background:var(--caps)}.i-title{background:#e6d98a}.i-motion{background:#ffb27a}.i-frame{background:var(--razor)}.i-gfx{background:var(--gfx)}.i-clip{background:#e6a67f}.i-fx{background:repeating-linear-gradient(135deg,#ff9f43 0 6px,#d9782a 6px 12px)}.i-sfx{background:var(--sfx)}.i-music{background:#b69cff}.i-voice{background:var(--ok)}
.playhead{position:absolute;top:0;bottom:0;width:2px;background:var(--accent);pointer-events:none;box-shadow:0 0 6px var(--accent);z-index:3}
.status{display:flex;justify-content:space-between;font:10px var(--mono);color:var(--dim);padding:0 6px}.status .err{color:#ff8b8b}
.empty{display:grid;place-items:center;color:var(--dim);text-align:center;padding:30px}
.dock{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:8px;display:grid;gap:8px}
.tabs{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.tabs .grp{font:700 9px var(--mono);color:var(--faint);letter-spacing:.12em;margin:0 4px 0 8px}.tabs button{border:1px solid var(--line2);background:var(--panel2);border-radius:7px;padding:4px 9px;font-size:11px;display:flex;gap:6px;align-items:center}.tabs button i{width:6px;height:6px;border-radius:50%}.tabs button.on{background:var(--accent);color:#141408;border-color:var(--accent)}
.dock-body{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:8px}.form{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:6px 8px;align-content:start}.form .desc{grid-column:1/-1;color:var(--dim);font-size:11px;margin:0}
.field{display:grid;gap:3px;font-size:10px;color:var(--dim);min-width:0}.field b{font-weight:650;color:#cfcfd6;font-family:var(--mono);font-size:10px}.field.wide{grid-column:1/-1}.field input,.field textarea{width:100%;background:var(--panel2);border:1px solid var(--line2);color:var(--text);border-radius:6px;padding:4px 6px;font:11px var(--mono)}.field textarea{min-height:54px;resize:vertical}
.field .with{display:flex;gap:4px}.field .with button{border:1px solid var(--line2);background:var(--panel3);border-radius:6px;padding:0 6px;font-size:11px}
fieldset{grid-column:1/-1;border:1px solid var(--line);border-radius:8px;padding:6px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 8px;margin:0}legend{font:700 9px var(--mono);color:var(--dim);letter-spacing:.1em;text-transform:uppercase}
.run-row{grid-column:1/-1;display:flex;gap:6px;align-items:center}.result{background:#0d0d10;border:1px solid var(--line);border-radius:8px;padding:8px;font:10.5px/1.5 var(--mono);color:#cfd3c4;white-space:pre-wrap;overflow:auto;max-height:300px;margin:0}.result-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
@media(max-width:900px){.dock-body{grid-template-columns:1fr}}
@media(max-width:900px){.main{grid-template-columns:1fr 1fr}.main .col:nth-child(3){grid-row:1/3;grid-column:2}}
</style></head><body><div class="app">
<header class="top"><div class="brand"><b>style<i>my</i>video studio</b><nav class="menu" id="menu"><button data-focus="pool">File</button><button data-focus="source">Edit</button><button data-focus="source">Clip</button><button data-focus="color">Color</button><button data-focus="captions">Captions</button><button data-focus="loud">Audio</button><button data-focus="feed">Agents</button></nav></div>
<div class="title"><b id="name">No project yet</b><small id="sub">waiting for Claude</small></div>
<div class="actions"><span class="live"><i></i><span id="tools-live">14 tools live</span></span><button class="btn" id="copy" disabled>Copy</button><button class="btn" id="full">⤢ Fullscreen</button><button class="btn" id="open">Open editor</button><button class="btn primary" id="export" disabled>Export .smv.json</button></div></header>
<main class="main">
 <section class="col"><div class="panel" id="pool" style="flex:1"><div class="ph"><b>Pool</b><small id="pool-count">0 items</small></div><div class="pool" id="pool-items"></div></div>
  <div class="panel"><div class="ph"><b>Graphics · fx</b><small>add at playhead</small></div><div class="gfx" id="gfx"></div></div></section>
 <section class="col"><div class="panel source" id="source"><div class="ph"><b id="src-title">Source</b><small id="src-meta">—</small></div><div class="src-view" id="src-view">Select a clip, title, layer or sound on the timeline.</div><div class="src-actions" id="src-actions"></div></div>
  <div class="panel" id="feed-panel" style="flex:1"><div class="ph"><b>Agent activity</b><small id="ops">0 edits</small></div><div class="feed" id="feed"></div></div></section>
 <section class="col"><div class="panel program"><div class="ph" style="width:100%"><b>Program · <span style="color:var(--ok)">live</span></b><small id="prog-tc">00:00:00:00</small></div>
  <div class="monitor" id="monitor"><div class="person"></div><div class="safe"></div><div class="ttl" id="m-title" hidden></div><div class="layers" id="m-layers"></div><div class="cap" id="m-cap"></div><div class="hud"><span id="m-clip">no clip</span><span id="m-count">0 layers</span></div></div></div></section>
 <section class="col"><div class="panel"><div class="ph"><b>Waveform · cues</b><small>sound + speech</small></div><canvas id="wave" width="500" height="150"></canvas></div>
  <div class="panel" id="loud" style="flex:1"><div class="ph"><b>Vectorscope · grade</b><small id="master-label">natural</small></div><div class="scopes"><canvas id="vector" width="220" height="220"></canvas>
   <div class="meters"><div class="meter"><div class="bar"><i id="mv"></i></div>VOICE</div><div class="meter"><div class="bar"><i id="mm"></i></div>MUSIC</div><div class="meter"><div class="bar"><i id="ms"></i></div>SFX</div></div></div>
   <div class="row" style="justify-content:space-between"><span class="lufs" id="lufs">INTEGRATED −14.0 LUFS ✓</span><select id="master" style="width:auto"><option value="natural">Natural</option><option value="punchy">Punchy social</option><option value="hot">Hot</option><option value="off">Off</option></select></div></div></section>
 <section class="col"><div class="panel" id="color"><div class="ph"><b>Color · <span id="grade-target">all clips</span></b><select id="grade-preset" style="width:auto"><option value="">look…</option><option value="neutral">Neutral</option><option value="warm">Warm film</option><option value="teal">Teal shadows</option><option value="night">Cool night</option><option value="mono">Monochrome</option></select></div>
  <div class="wheels"><div><div class="wheel" data-wheel="lift"><i></i></div>LIFT</div><div><div class="wheel" data-wheel="gamma"><i></i></div>GAMMA</div><div><div class="wheel" data-wheel="gain"><i></i></div>GAIN</div></div>
  <div class="sliders" id="sliders"></div></div>
  <div class="panel" id="captions"><div class="ph"><b>Captions</b><small id="cap-count">0 cues</small></div>
   <div class="row" id="cap-modes"></div><div class="fonts" id="fonts"></div><div class="row"><span style="color:var(--dim);font-size:10px">Colors</span><div class="swatches" id="swatches"></div></div></div>
  <div class="panel"><div class="ph"><b>Swarm</b><small id="swarm-count">tools by area</small></div><div class="swarm" id="swarm"></div></div></section>
</main>
<section class="timeline"><div class="transport"><span class="tc" id="tc">00:00:00:00</span><span id="dur">/ 00:00:00:00</span><button class="btn" id="play">▶ Play</button><button class="btn" id="split" disabled>✂ Split at playhead</button><span class="spacer"></span><span>SNAP ● RIPPLE ●</span><span id="res">1080×1920 · 30p</span><button class="btn" id="undo" disabled>Undo</button></div>
 <div class="tracks" id="tracks"><div class="empty" style="grid-column:1/3">Ask Claude to create or edit a project. Its tracks appear here.</div></div></section>
<section class="dock" id="dock"><div class="ph"><b>Tool dock · every MCP tool</b><small id="dock-count">loading tools…</small></div><div class="tabs" id="tabs"></div>
 <div class="dock-body"><form class="form" id="form" autocomplete="off"></form><div><pre class="result" id="result">Pick a tool above. Each one has a form for all of its options.</pre><div class="result-actions" id="result-actions"></div></div></div></section>
<footer class="status"><span id="status">ready</span><span>style my video · mcp studio</span></footer>
</div><script type="module" src="${siteUrl}/mcp-project-widget.js"></script></body></html>`;
