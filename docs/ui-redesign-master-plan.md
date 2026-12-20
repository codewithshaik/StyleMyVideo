# Style My Video: UI redesign master plan

A full audit of the current interface, a design system to replace it, a page-by-page specification, a build plan, and one master prompt that drives the redesign.

The target is a grading-and-finishing-class editor (the depth of DaVinci Resolve) with its own identity. It should not copy Resolve's look. It should feel faster, calmer and more alive, and it should show the agents at work.

---

## 1. What was audited

- **Main editor** at `public/studio.html` + `public/studio.js` (markup built in JS), styled by three stacked layers: `public/studio.css` (minified base), `public/theme.css` (design layer) and `public/editor-pro.css` (the studio workspace pass from commit `8bd97eb`).
- **Inspector pages:** Generate, Edit, FX, Layers, Color, Audio ("Fairlight"), Fusion, Render ("Deliver").
- **Library pages:** Media, Titles, Motion, Auto edit, Assets, Graphics.
- **Timeline:** lanes P1 Person, G1 Graphics, T1 Titles, V1 Video, A1 SFX, plus a status bar with shortcuts.
- **Preset galleries:** the animated effect and cinematic-look galleries (`public/preset-previews.js`).
- **MCP studio app:** `mcp/project-widget-html.js`, `mcp/project-widget.js` and `mcp/tool-dock.js` (pool, source, agent feed, program, waveform, vectorscope, meters, wheels, captions, swarm, timeline, tool dock).
- **Your reference mock:** `agentcut-shorts.html` and the screenshot of the pro layout.

Everything was checked in the running app at 1440×900, on main at `8bd97eb` (after the workspace redesign, effect galleries and trial-gate removal).

---

## 2. Audit: what works and what holds it back

### 2.1 What already works

- A clear dark base, a strong lime accent (`#d9ff5c`), and Inter with an italic serif in the wordmark. The brand has a voice.
- Native controls are restyled: a custom select chevron, pill toggles, slim range tracks and focus rings.
- The feature depth is real. It has 41 clip effects and looks, transform keyframes, lift/gamma/gain, an RGB scope, silence removal, onset detection, master loudness, safe zones, render settings and person tracking.
- The timeline has trim handles, reorder by drag, zoom, a playhead with a head marker, clip-type icons and filmstrip clip bodies.
- The latest pass added icon tabs with readable 10.5px labels, a status bar with shortcuts, and **animated preset galleries** with search and pause for effects and cinematic looks. That gallery pattern is the right direction and should spread to every picker.

### 2.2 Gaps and problems

**Design system**

| # | Problem | Evidence |
|---|---|---|
| D1 | Three CSS layers fight each other. `theme.css` and then `editor-pro.css` each redefine `:root`, buttons, nav and inputs, and the base file redefines its own rules again further down. | Three `:root` blocks with three accents (`#deff61`, `#d9ff5c`, `#d9f76a`); `!important` is used to win. `.segment.graphic`, `footer .site-links` and `#head{height}` are each defined 2 to 3 times. |
| D2 | Colour has no system. | 532 distinct hex values across `public/*.css` and `*.js`. Track colours (`#294447`, `#3a3157`, `#5b1930`, `#4a3a1c`…) are one-offs, not tokens. |
| D3 | Type has no scale. | 17 different font sizes in the three CSS files, from 8px to 26px. Most control text is 10 to 11.5px, and some is still 8 to 9px. |
| D4 | Two products, two looks. The MCP studio uses the agentcut tokens, and the main editor uses the theme tokens. | Different panels, radii, accents and fonts. |
| D5 | Some styles are written in JS, so they can't be themed. | Inline `style=` in `studio.js` and widget code. |

**Layout and navigation**

| # | Problem | Evidence |
|---|---|---|
| L1 | 14 icon tabs sit in a 3×2 and a 4×2 grid, using about 90px of height in each side panel. Nothing groups them by job, and colour, sound and delivery share one inspector column. | Library: Media/Titles/Motion/Auto edit/Assets/Graphics. Inspector: Generate/Edit/FX/Layers/Color/Audio/Fusion/Render. |
| L2 | Page names borrow Resolve's words but not their meaning. "Fusion" is five transform sliders, and "Fairlight" is a clip mixer. | Fusion panel text: "Transform and keyframes". |
| L3 | The Generate hero ("Imagine your next shot.") takes the inspector's whole first screen. | Default inspector view. |
| L4 | Panel sizes are fixed. A colourist or motion designer cannot resize, collapse or swap panels, and the timeline gets about 27% of the height. | Fixed grid `minmax(255px,278px) 1fr minmax(306px,334px)`. |
| L5 | There are no workspaces. Colour work, sound work and delivery all share one cramped inspector column. | |

**Controls**

| # | Problem |
|---|---|
| C1 | Buttons have one size and one look. There is no clear primary, secondary, ghost, danger or icon hierarchy outside `.primary`. Timeline tools (Add clip, Split, Duplicate, Remove) read as disabled grey. |
| C2 | Dropdowns are still native `<select>` elements, with no search, previews, grouping or recent items. "Apply a look preset" sits right above the new animated look gallery, so one job has two different pickers. |
| C3 | Sliders have no scrub-number fields, double-click reset, fine-adjust modifier, default tick or keyframe diamond. |
| C4 | Lift/gamma/gain are `<input type=color>` circles, not trackball wheels with a master ring and numeric RGB readouts. |
| C5 | The new effect and look galleries animate a stock demo character, not the user's own frame, and fit only two cards per row in a 330px column. They have search, but no categories, favourites or drag-to-apply. Stackable looks, transitions, templates and caption styles don't use the gallery yet. |
| C6 | Templates, motion presets and caption styles each use a different picker. |

**Viewer, timeline, graphs and scopes**

| # | Problem |
|---|---|
| V1 | The main editor has only an RGB histogram. It has no waveform, RGB parade, vectorscope, skin-tone line or false-colour exposure. The MCP studio's scopes are drawn from project data, not pixels. |
| V2 | There are no curves (custom, hue-vs-hue, hue-vs-sat, luma-vs-sat). |
| V3 | There is no keyframe graph editor. Keyframes can't be seen on clips, eased visually or dragged. |
| V4 | Timeline lanes are a fixed 35px. Clips have filmstrips, but sound clips have no waveforms, track headers have no mute/solo/lock or height control, and there are no markers, minimap or snapping indicators. |
| V5 | The viewer has no transform gizmo, so you can't drag position, scale or rotation on the picture. There are no zoom/fit controls, timecode overlay, A/B wipe or before/after split. |
| V6 | The audio meters have no peak hold, LUFS short-term/integrated history, true-peak or gain-reduction display. |

**Motion, feedback and access**

| # | Problem |
|---|---|
| M1 | UI animation is limited to 0.18s hover fades. There are no panel transitions, drag physics, apply confirmations or progress choreography. |
| M2 | Long jobs (transcribe, silence removal, render) show text status, not progress UI. |
| A1 | Text at 8 to 9px with `--muted` grey on `#141518` fails comfortable contrast. Many controls are under 28px tall. |
| A2 | Keyboard support is partial (space, S, Delete). There is no shortcut map, command palette or J/K/L shuttle. |

---

## 3. Design direction: "Signal"

The new identity is called **Signal**, an instrument-grade studio. Picture a precision lab instrument, not a toy: very dark graphite surfaces, hairline structure, one confident accent, and colour reserved for meaning (tracks, scopes, states). What makes it different from Resolve:

1. **Agent-native.** A Swarm rail shows each AI or MCP agent as a live lane with its edits. Every change can be scrubbed, compared and reverted, and AI actions are first-class citizens of the timeline.
2. **Rhythm-native.** A Beat lane and a Word lane sit under the ruler. Cuts, text pops and SFX visibly snap to beats and words.
3. **Intent bar.** One command palette (⌘K) takes natural language ("make captions karaoke, punchier grade, duck music under voice") or exact commands with shortcuts.
4. **Live previews everywhere.** Every preset, look, template, transition and caption style previews on the actual frame on hover, before you apply it.
5. **Phosphor scopes.** The scopes are GPU-drawn with a soft phosphor glow and exact hairline graticules. They are beautiful and accurate.

### 3.1 Workspaces (replacing the 14 tabs)

The 14 tabs become six workspaces. Switch with a bottom page bar or ⌘1 to ⌘6, and each workspace has its own layout that remembers panel sizes:

| Workspace | Purpose | Replaces |
|---|---|---|
| **Cut** | Fast assembly: media, auto edit, script to reel, silences | Media, Auto edit, Generate |
| **Edit** | Precision timeline, titles, captions, layers, transitions | Edit, Titles, Layers, Graphics, Assets |
| **Motion** | Node graph + keyframe graph editor + transform gizmo | Fusion, Motion, keyframes |
| **Color** | Wheels, curves, qualifiers, nodes, full scopes | Color |
| **Sound** | Mixer strips, EQ, ducking, loudness, beat sync | Audio |
| **Deliver** | Presets, queue, safe-zone checks, render progress | Render |

The **Swarm rail** (agents) and the **Intent bar** are available in every workspace.

---

## 4. Design system specification

### 4.1 Tokens (one file: `public/ui/tokens.css`, shared by the editor and the MCP studio)

**Surfaces** (graphite, slightly cool):
`--s0 #08090b` app background · `--s1 #0e1013` panel · `--s2 #14161a` raised · `--s3 #1b1e23` control · `--s4 #242830` hover · `--s5 #2e333c` active

**Lines:** `--hair #1f2329` (1px dividers) · `--edge #2c313a` (control borders) · `--edge-strong #3b414c`

**Text:** `--t1 #eef0f3` primary · `--t2 #b4b9c3` secondary · `--t3 #7d838f` tertiary (only at 12px or larger) · `--t-inv #0b0d0a`

**Accent (signal lime, kept from the brand):** `--acc #d4ff4f` · `--acc-hi #e6ff8f` · `--acc-dim rgba(212,255,79,.14)` · focus ring `0 0 0 2px var(--s0), 0 0 0 4px var(--acc)`

**Semantic:** `--ok #4ade9a` · `--warn #ffb547` · `--err #ff5d5d` · `--info #5cb8ff` · `--ai #b18cff` (anything an agent did)

**Track palette** (desaturated bodies, saturated 2px top edge): video `#4f8cff` · title `#b18cff` · caption `#ffd84a` · graphic `#ff9a4d` · fx `#ff5fa2` · person `#8fe36b` · sfx `#ff7a59` · music `#3fd0c9` · voice `#5ce1a5`. Body = 18% mix with `--s2`, label = 100% at 11px semibold.

**Scope palette:** R `#ff4d5e` · G `#4dff88` · B `#4d8dff` · luma `#e8ecf2` · graticule `rgba(255,255,255,.08)` · skin-tone line `#ffb38a` · phosphor glow = additive blend at 35%.

**Type:** Inter for UI and JetBrains Mono (or Geist Mono) for numbers and timecode. Instrument Serif italic only in the wordmark and empty states. Scale: 11 / 12 / 13 / 15 / 18 / 24 / 32 with line-height 1.35. The minimum is 11px, and all numbers use `font-variant-numeric: tabular-nums`.

**Space:** a 4px grid (4, 8, 12, 16, 20, 24, 32). Control heights are 24 compact, 28 default and 36 large. Radii are 4 for chips, 6 for controls, 10 for panels and 14 for modals.

**Elevation:** panels are flat with hairlines. Popovers use `0 12px 40px -12px rgba(0,0,0,.7)` plus a 1px `--edge-strong` border and a top inner highlight `inset 0 1px rgba(255,255,255,.04)`.

**Motion:** durations are 90ms (press), 140ms (hover), 220ms (panel) and 320ms (page). Easing `--ease-out: cubic-bezier(.16,1,.3,1)`, `--ease-spring: cubic-bezier(.34,1.56,.64,1)` (apply confirmations only). Everything respects `prefers-reduced-motion`.

### 4.2 Components (each with default, hover, active, focus, disabled, loading and selected states)

- **Button**: variants primary (lime fill), secondary (`--s3` fill + edge), ghost (no fill), danger (red text, red fill on confirm), ai (violet outline with a sparkle icon); sizes 24/28/36; icon-only square; button group with a shared border; split button (main action + caret menu). Each button shows its shortcut in its tooltip.
- **Dropdown / Listbox**: replaces every native `<select>`. A custom popover with search field (auto-focus when more than 8 items), groups with sticky headers, recent items, checkmarks, a thumbnail or swatch slot, a description line, and keyboard type-ahead. A *Preview dropdown* variant shows a live frame thumbnail per option (for looks, templates, captions and transitions).
- **Segmented control**: 2 to 5 options with a sliding indicator (220ms).
- **Scrub field**: a number that you drag horizontally to change, click to type, double-click to reset, hold ⇧ for ×10 and ⌥ for ×0.1, with a unit suffix and a ◆ keyframe toggle next to it.
- **Slider**: a 2px track, a fill from the default point (bipolar for −/+ values), a 12px thumb, a tick at the default, and a scrub field paired on the right.
- **Knob**: a 28px rotary for the sound mixer with an arc fill; drag vertically.
- **Toggle**: 28×16 with a spring thumb.
- **Colour wheel (trackball)**: 120px disc with a hue ring, a centre puck drag for colour offset, an outer ring drag for master luminance, numeric RGB+Y scrub fields under it, and double-click to reset.
- **Curve editor**: a 256×256 canvas with a grid, a diagonal reference line and spline handles (add with click, remove by dragging out). Channel chips: Y/R/G/B and hue-vs-hue, hue-vs-sat, luma-vs-sat.
- **Swatch row, font picker** (each font rendered in itself), **gradient bar**.
- **Tabs** (underline style inside panels), **Panel** (header 32px with title, tools and a collapse chevron, resizable via 4px gutters, can float or dock), **Tooltip** (400ms delay, with shortcut chip), **Context menu**, **Toast** (bottom-left, with undo action), **Modal / sheet**, **Progress** (bar, ring, and a timeline-embedded job bar), **Empty state** (serif line + one action), **Badge / chip** (track colour or semantic).

---

## 5. Page-by-page specification

### 5.1 Global frame
- **Top bar (40px):** wordmark; project name (editable) with its save state; the Intent bar (⌘K) in the centre; undo/redo; Swarm toggle; the trial pill moves here as a small chip; Export as a split button (Render now · Add to queue).
- **Page bar (bottom, 36px):** six workspace icons with labels, the current one in lime. On the right: timeline fps, resolution and dropped-frame indicator.
- **Panels** are resizable with 4px gutters, and each workspace stores its own sizes in `localStorage`.

### 5.2 Viewer
- Dual mode: Source | Program, or single. A/B wipe and split before/after for colour.
- Overlays (each toggled from a ⋯ menu): safe zones per platform, title-safe, grid of thirds, a transform gizmo (corner scale, edge rotate, centre move with snapping guides), mask edit handles, face-tracking box, and caption words with timing.
- Zoom: Fit / 50 / 100 / 200 and pinch. Timecode overlay. Full-screen preview (F).
- Transport: J/K/L shuttle, ←/→ frame step, I/O in-out marks, loop, playback-quality chip (Full / Half / Quarter).

### 5.3 Timeline (Edit and Cut)
- **Track headers (160px):** colour stripe, name, lock, eye/mute, solo, target, and a height drag (24 / 44 / 72 / 120px).
- **Clip anatomy:** a 2px top edge in the track colour, a filmstrip thumbnail strip (video) or waveform (audio, peak + RMS in two tones), the name at 11px, a speed/freeze badge, an fx badge (stack count), keyframe diamonds along the bottom edge, transition bow-ties between clips, and an AI-made badge (violet dot).
- **Lanes under the ruler:** **Beat** (onset ticks, tempo), **Words** (caption words as tiny chips), **Markers** (colour flags with notes).
- **Interaction:** magnetic ripple with a visible snap line and snap target highlight, slip/slide/roll trims with cursor changes, blade tool (B), range select, multi-select with marquee, and drag media in with a ghost preview.
- **Navigation:** a minimap/overview strip, zoom to fit (⇧Z), and ⌘+scroll to zoom around the cursor.

### 5.4 Library (left)
- Tabs: Media · Templates · Effects · Titles · Audio · Assets, all with a search field and grid/list toggle.
- **Effects and Templates browser:** grow the existing animated gallery (`preset-previews.js`) into one shared browser with categories (Looks, Glitch, Stylise, Motion, Transitions, Frames, Captions), favourites ★, a size slider (2 to 5 cards per row), a thumbnail that plays the preset on the user's **current frame** on hover (the demo character only when there is no media), and drag-to-clip or double-click to apply.

### 5.5 Inspector (right)
It is context-aware: it shows the selected clip, title, layer or sound, with collapsible sections (Transform, Crop, Effects stack, Speed, Audio, Captions). Each property row has a label, scrub field or control, ◆ keyframe toggle and ↺ reset. The effects stack supports drag to reorder, on/off eye, amount and solo.

### 5.6 Color workspace
- **Left:** gallery of stills and looks with hover preview, and the grade presets.
- **Centre:** viewer with A/B wipe.
- **Right:** a node graph (serial, parallel and layer nodes, each with a thumbnail).
- **Bottom:** primaries (lift/gamma/gain/offset trackballs, plus temp, tint, contrast, pivot, sat, hue, luma-mix scrub fields), a curves tab (custom and hue curves), qualifier (HSL picker with matte preview), and windows (circle, linear, polygon with soften).
- **Scopes dock** (1, 2 or 4 up): waveform (luma or RGB overlay), RGB parade, vectorscope (with 75% targets, skin-tone line and zoom ×2), histogram, and a false-colour exposure overlay. All scopes are computed from real frames in WebGL at a quarter-resolution sample and refresh at 15 to 30 fps.

### 5.7 Motion workspace
- A **node graph** for compositing (Media In → Transform → Mask → Blur → Merge → Out). Nodes are 120×44 with an icon, name, on/off and a coloured port per data type. Wires are 1.5px bezier curves that light up along the active path.
- A **keyframe graph editor**: value-over-time curves per property, bezier handles, an easing preset strip (linear, ease, ease-out-back, spring, bounce, hold), a dope-sheet mode, and copy/paste of easing.
- **Templates**: motion text presets with hover preview on the current frame.

### 5.8 Sound workspace
- **Mixer strips:** per track and master, with fader, pan knob, mute/solo, an EQ thumbnail, insert slots, and meters with peak hold and clip indicator.
- **Loudness panel:** a momentary/short-term/integrated LUFS graph over time, true-peak readout, a target chip (−14 social, −16 podcast, −23 broadcast), and a gain-reduction meter.
- **Ducking:** shown as a curve drawn on the music clip under voice regions.
- **Beat sync:** tempo readout, a detect-onsets button, and actions to snap cuts and drop SFX on beats.

### 5.9 Deliver workspace
- Preset cards (YouTube 4K, Reels 9:16, TikTok, Shorts, ProRes master) with a summary line, a custom settings panel, a render queue with per-job progress, ETA, a cancel button and a thumbnail, and a pre-flight check (caption safe zones, loudness, black frames, missing media).

### 5.10 Swarm rail (agents, everywhere)
- A collapsible right rail (56px icons ↔ 320px). Each agent (razor, caps, grade, gfx, sfx, mix, track, style) has a live status dot, its current action, its last 20 edits with time, a diff preview (before/after thumbnail), and a revert button.
- Agent edits on the timeline get a violet underline. Hovering one highlights the agent card.

### 5.11 MCP studio (Claude app)
It is a compact Signal layout with the same tokens and components. Program monitor, Swarm, timeline and tool dock come first. Scopes switch to "project data" mode with a clear `DATA` chip so they never look like real pixel scopes.

---

## 6. Graphs, scopes and line drawing rules

- Draw on `<canvas>` sized to `devicePixelRatio`. Hairlines are exactly 1 device pixel, offset by 0.5 to stay crisp.
- Graticule: 10% steps at `rgba(255,255,255,.06)`, labelled every 20% at 10px mono `--t3`, with IRE or 0 to 1023 scale toggle.
- Traces are drawn in additive blend mode with alpha from density (phosphor), plus an optional 2px glow pass at 25%.
- The vectorscope has a circular graticule, 75% and 100% colour targets (R, Mg, B, Cy, G, Yl), a skin-tone line at about 123°, and a centre crosshair.
- Waveform and parade use 256 vertical bins per column; the parade gives R, G and B their own thirds with 4px gaps.
- Curves are anti-aliased 2px splines with a 1px darker outline for contrast. Handles are 8px circles that grow to 10px on hover.
- Charts (LUFS history, keyframe graphs) use a 1.5px line, a gradient area at 12%, and a crosshair with value tooltip on hover.
- Everything stays legible on both 1× and 2× screens.

---

## 7. UI animation and feedback

- Press feedback: scale 0.98 for 90ms. Hover: background step for 140ms.
- Panels and popovers: a 6px fade-and-rise over 220ms. Page switch: a 320ms crossfade with panels sliding 12px.
- Apply preset: the thumbnail flies to the target clip (220ms), then the clip pulses its track colour once.
- Agent edit: the clip gets a violet shimmer sweep (600ms) and the Swarm card ticks up.
- Snap: the snap line flashes lime for 120ms. Drop target: a dashed lime outline.
- Progress: an indeterminate shimmer for unknown jobs, and a determinate bar with ETA for known ones. Long jobs also draw a bar on the timeline over the affected range.

---

## 8. Accessibility, keyboard and responsiveness

- Text contrast is at least 4.5:1 for body text and 3:1 for 18px and up or icons. There is no text under 11px.
- Hit targets are at least 28px (24px only in dense timeline headers, with 4px spacing).
- Full keyboard map: ⌘K intent bar, ⌘1 to ⌘6 workspaces, J/K/L, I/O, B blade, A select, ⌘B split, ⇧Delete ripple delete, ⌘Z/⇧⌘Z, ? to show the shortcut sheet.
- ARIA roles for tabs, listbox, slider and tree (node graph). Focus is visible everywhere.
- Breakpoints: at 1440px or wider everything shows; 1100 to 1440 collapses Swarm to icons and the library to a drawer; 768 to 1100 uses a stacked viewer over timeline with sheets for panels; under 768 is a review/trim mode (viewer, simple timeline, captions).

---

## 9. Build plan

| Phase | Deliverable | Done when |
|---|---|---|
| 0. Foundations | `public/ui/tokens.css`, `public/ui/base.css` (reset, type, focus), fold `studio.css`, `theme.css` and `editor-pro.css` into one layer with no duplicates or `!important`, move inline JS styles to classes | No hard-coded hex outside tokens; screenshots unchanged except fonts and colours |
| 1. Components | `public/ui/components/*.js` + CSS: button, dropdown/listbox, preview dropdown, segmented, scrub field, slider, knob, toggle, tooltip, context menu, toast, panel, progress | A `/ui-kit.html` page shows every component in every state |
| 2. Shell | Top bar, intent bar, page bar, resizable panel layout, workspace switching with saved sizes | All 14 old tabs reachable from the 6 workspaces |
| 3. Edit and timeline | Track headers, clip anatomy, waveforms, thumbnails, beat/word/marker lanes, snapping, minimap, gizmo on the viewer | Existing timeline tests pass; drag/trim/split feel the same or better |
| 4. Color | WebGL scopes (waveform, parade, vectorscope, histogram), trackball wheels, curves, qualifier, node graph | Scopes match a test chart within 1% |
| 5. Motion | Node graph, keyframe graph editor, easing strip | Keyframes made in the old Fusion panel open and edit in the graph |
| 6. Sound | Mixer strips, LUFS graph, ducking curve, beat sync tools | Integrated LUFS matches the existing loudness engine |
| 7. Deliver and Swarm | Preset cards, queue, preflight; Swarm rail with diff and revert | MCP edits show in Swarm with revert |
| 8. MCP studio | Rebuild the widget from the same tokens and components | Both surfaces share `tokens.css` |
| 9. Polish | Motion pass, reduced-motion, contrast audit, keyboard map, responsive passes | Checks in section 10 pass |

Engineering rules: keep vanilla JS modules (no framework), keep `project-io.js` and the editing engines untouched, one component per file, and Playwright screenshot tests per workspace at 1440×900 and 1280×800.

---

## 10. Definition of done (gap checklist)

- [ ] Every colour, size, radius and duration comes from `tokens.css`
- [ ] Every one of the 14 old tabs and every control in them has a home in a workspace
- [ ] Every dropdown with more than 8 options has search; looks, templates, transitions and caption styles preview live
- [ ] Every numeric property is a scrub field with reset and keyframe toggle
- [ ] Color has waveform, parade, vectorscope, histogram, wheels, curves, qualifier and nodes, computed from real frames
- [ ] Motion has a node graph and a keyframe graph editor
- [ ] Sound has mixer strips, LUFS history, true-peak and ducking curves
- [ ] The timeline shows thumbnails, waveforms, keyframes, beats, words, markers and AI badges
- [ ] The Swarm rail shows every agent edit with revert
- [ ] No text under 11px; contrast passes; full keyboard map; reduced motion respected
- [ ] The MCP studio and the editor look like one product

---

## 11. Master prompt

Copy everything inside the block into a fresh Claude session opened on this repository.

```text
You are the lead product designer and front-end engineer for Style My Video, a browser video editor
(vanilla JS modules, no framework). Repository: codewithshaik/StyleMyVideo. Read docs/ui-redesign-master-plan.md
first; it is the spec. Your job is to redesign the ENTIRE interface of the editor (public/studio.html,
public/studio.js, public/studio.css, public/theme.css and every *-ui module) and the MCP studio app
(mcp/project-widget-html.js, mcp/project-widget.js, mcp/tool-dock.js) into one professional,
grading-and-finishing-class tool, as deep as DaVinci Resolve but with its own identity, called "Signal".
Do not copy Resolve's look, names or layout. Make it more unique and more advanced.

NON-NEGOTIABLES
1. No gaps: every existing feature, tab and control keeps working and has a home in the new UI. Before you
   change anything, write an inventory of every control in the current UI and map each one to its new place.
   Finish by proving the map is complete.
2. One design system: fold studio.css, theme.css and editor-pro.css into one layer; create public/ui/tokens.css (surfaces s0-s5, lines, text t1-t3, accent lime #d4ff4f,
   semantic ok/warn/err/info/ai, track palette, scope palette, type scale 11/12/13/15/18/24/32, 4px spacing,
   radii 4/6/10/14, motion 90/140/220/320ms with ease-out and spring). No hard-coded colour, size or duration
   anywhere else. The MCP studio uses the same tokens.
3. Do not touch the editing engines or the project format (project-io.js, timeline-engine.js, effects, color,
   audio, motion, layers engines). Only the UI layer changes. All existing tests must stay green.

STRUCTURE
- Replace the 14 cramped tabs with six workspaces: Cut, Edit, Motion, Color, Sound, Deliver (⌘1-⌘6), a bottom
  page bar, a 40px top bar with an Intent bar (⌘K: natural language + commands), and a collapsible Swarm rail
  that shows every AI/MCP agent's live edits with before/after diff and revert.
- Resizable, dockable panels with 4px gutters; each workspace remembers its layout.

COMPONENTS (build each with default/hover/active/focus/disabled/loading/selected states, and a /ui-kit.html page
that shows them all)
- Buttons: primary, secondary, ghost, danger, ai; sizes 24/28/36; icon-only; groups; split buttons; shortcut in
  tooltip.
- Dropdowns: replace every native <select> with a custom listbox with search, groups, recents, thumbnails or swatches, descriptions, type-ahead; a
  Preview dropdown that renders each look/template/transition/caption style on the current frame on hover.
- Scrub fields (drag to change, click to type, double-click reset, shift x10, alt x0.1, unit, keyframe ◆),
  bipolar sliders with default tick, rotary knobs, spring toggles, segmented controls with sliding indicator,
  trackball colour wheels with master ring and RGB+Y readouts, spline curve editor, swatch rows, font picker
  rendering each font in itself, tooltips, context menus, toasts with undo, progress bars/rings, empty states.

WORKSPACES
- Viewer: Source/Program, A/B wipe, safe zones per platform, thirds grid, on-canvas transform gizmo with snapping,
  mask handles, face box, caption word timing, zoom Fit/50/100/200, J/K/L, I/O, frame step, quality chip.
- Timeline: 160px track headers (colour stripe, lock, mute, solo, target, height 24/44/72/120), clips with 2px
  track-colour top edge, filmstrip thumbnails, two-tone audio waveforms, fx and speed badges, keyframe diamonds,
  transition bow-ties, violet AI badge; Beat, Words and Markers lanes under the ruler; visible snap line, slip,
  slide, roll, blade, marquee select, minimap.
- Library: Media, Templates, Effects, Titles, Audio, Assets with search, categories, favourites and live
  hover previews on the user's current frame (grow the existing preset-previews.js gallery into every picker);
  drag onto clips to apply.
- Inspector: context-aware sections; every property row = label + scrub field + keyframe ◆ + reset; effect stack
  with reorder, bypass, amount and solo.
- Color: stills gallery, node graph (serial/parallel/layer), lift/gamma/gain/offset trackballs, primaries,
  custom and hue curves, HSL qualifier with matte view, windows; scopes dock with waveform, RGB parade,
  vectorscope (75%/100% targets, skin-tone line, x2 zoom), histogram and false colour, computed from real
  frames in WebGL at 15-30 fps.
- Motion: compositing node graph with typed ports and bezier wires, keyframe graph editor with bezier handles,
  easing presets (linear, ease, ease-out-back, spring, bounce, hold), dope sheet.
- Sound: mixer strips with faders, pan knobs, mute/solo, EQ thumbnails, peak-hold meters; LUFS momentary,
  short-term and integrated graph, true peak, targets -14/-16/-23; ducking drawn as a curve; beat sync tools.
- Deliver: platform preset cards, custom settings, render queue with progress/ETA/cancel, pre-flight checks.

GRAPHS AND LINES
DPR-aware canvases, 1-device-pixel hairlines on half-pixel offsets, graticule at rgba(255,255,255,.06) with
mono labels, additive phosphor traces with optional glow, 2px anti-aliased curves with darker outline, 8-10px
handles, 1.5px chart lines with 12% gradient area and hover crosshair.

MOTION
Press 0.98 scale 90ms, hover 140ms, panels fade-rise 6px 220ms, page crossfade 320ms, preset-applied fly and
pulse, violet shimmer on agent edits, lime snap flash, progress shown on the timeline range. Honour
prefers-reduced-motion.

QUALITY BAR
No text under 11px; contrast 4.5:1 body / 3:1 large; targets ≥28px; full keyboard map with a ? sheet; ARIA
roles; breakpoints at 1440 / 1100 / 768. Playwright screenshot tests for each workspace at 1440x900 and
1280x800. Work in the phases of section 9 of the plan, one pull request per phase, each with before/after
screenshots and the updated gap checklist from section 10.
```
