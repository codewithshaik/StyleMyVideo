# Style My Video: plan for the peak editing tool

**Branch:** `claude/peak-editor-styles` (local, not pushed) · **Base:** `main` at `b2311d2` · **Date:** 11 December 2026

## 1. What this plan is based on

The reference styles come from the written edit breakdown of eight videos (V1 to V8) that Shaik shared, plus the frame-by-frame file for V1 and V2. I could not watch the MP4s, so every claim about a reference video comes from that breakdown, and its numbers (zoom %, blur px, timings) are the breakdown's own visual estimates. Everything about the editor comes from reading the code on `main` at `b2311d2`. All 29 existing tests pass on that commit.

The goal is not to clone those creators' templates. It is to give Style My Video the general building blocks so that any of these looks, and many others, can be built from the editor's own controls, presets and templates.

## 2. What the editor already has

| Area | What exists today | Where |
|---|---|---|
| Timeline | One magnetic video track (via `@elah/core`), plus title, person and SFX lanes. Split, trim, reorder, duplicate, undo. | `timeline-engine.js`, `studio.js` |
| Captions | Local Whisper word timestamps (`whisper-tiny`), `.srt` import, 11 caption animations (karaoke, pop, rise, slide, typewriter, bounce, float, fade, scroll, static, halo). One font, one style per cue, last word can take an accent colour. | `captions.mjs`, `transcribe.py`, `tracking.js`, `studio.js` |
| Head-halo type | Mixed weights and an italic serif word orbiting the tracked head, in front of and behind the person. | `halo.js` |
| Kinetic editorial | 17 hard-coded motion beats (type tunnel, whip flash, type wipe, word slam, card deck, light leak, mosaic, silhouette match, text ring, outro…) with fixed copy slots. | `motion.js` |
| Effects | 17 per-clip effects: orbit, couch wall, UI world, frame break, digital zoom, phone mockup, checklist, headline wall, zoom-through cut, chart grow, pull-back reveal, green screen, paper cut, doodle boil, vertigo, cover story, glass type. | `effects.js` |
| Person and face | MediaPipe person segmentation (256 px, ~12 fps, CPU) with text behind/in front of the person, backdrop swap and circle outline. Face tracking with camera lock and caption follow. | `person.js`, `tracking.js`, `headmodel.js` |
| Auto edit | Six "looks" that pick frames, caption styles, transitions and SFX from caption timing. | `autocut.js` |
| Frames | Full, neon, paper, gradient and soft-focus frames with cut, flash and vertical-reveal transitions. | `autocut.js`, `studio.js` |
| Fusion | Per-clip transform (position, scale, rotation, opacity, blend) with linear keyframes. | `compositing.js` |
| Color | Primaries, lift/gamma/gain, `.cube` LUTs on WebGL2, RGB scope. | `color.js` |
| Audio | Per-clip gain, mute, pan. Four synthesized SFX (boom, hit, whoosh, tick). | `motion.js`, `studio.js` |
| Deliver | MP4/WebM through Mediabunny and WebCodecs, real-time canvas render. | `deliver-engine-entry.js`, `studio.js` |

**Architecture constraints that drive the plan.** The whole frame is painted by one `draw()` function in `studio.js` (about 250 lines) in a fixed order: one clip, one effect, one motion beat, captions, matte, frame. Only one video source is decoded at a time. Keyframes are linear and only cover the five transform values. Text is one string per cue drawn in `system-ui`. These four limits block most of the reference looks, so they come first.

## 3. Gap analysis by technique

Legend: **Have** = works today · **Partial** = something close exists · **Missing** = not possible today.

| Technique | Seen in | Today | Gap | Slice |
|---|---|---|---|---|
| Per-word captions with scale overshoot (80→105→100%) | all 8 | Partial: `pop` animates the whole line | Animation per word, overshoot curve, frame-accurate timing | T1, T2 |
| Blur-in on emphasis words (20→0 px) | V1, V3 | Missing | Per-word blur and emphasis flag | T2 |
| Keyword accent colour (yellow/red) | V3, V4, V5, V7, V8 | Partial: last word only | Any word, auto keyword detection, per-cue palette | T1, T3 |
| Mixed typefaces in one line (grotesk + italic serif + brush script + condensed) | V1, V2, V5 | Partial: halo only | Rich text runs, bundled fonts | F4, T1 |
| Highlight pill, underline bar, glow sweep behind a phrase | V1 | Missing | Text decorations with animation | T3 |
| Small subtext under a keyword | V1 | Missing | Stacked text layout | T1 |
| Typewriter with blinking cursor | V2 | Partial: typewriter without cursor | Cursor, character timing | T2 |
| Text on a curved or wavy path with per-word rotation | V2, V4, V5, V8 | Partial: hard-coded arcs in `motion.js` | Editable path text (arc, wave, bezier) | T4 |
| Giant kinetic type: stretched, outlined, rotated, wrapping the speaker | V4, V5, V6, V8 | Partial: 17 fixed beats | Free text layers with keyframes, outline/extrude, behind-person placement | T5, F3 |
| Caption safe zone (dashed box, avoid platform UI) | V2 | Missing | Platform overlay guides and auto-avoid | T6 |
| Before/after card layout (tilted greyscale back card, front edit, tabs, shadow, CTA) | V1 | Missing | Nested composition rendered into a card, second video stream | F1, F2, L1 |
| Raw vs edited split screen | V2 | Missing | Same, two cards side by side | L1 |
| Phone-frame picture-in-picture over a talking head | V3, V7 | Partial: `phone` effect frames the same clip | PiP of a different clip or playlist over the main clip | F2, L2 |
| Effect-list sidebar with stepping highlight | V3, V7 | Missing | List layer driven by markers | L3 |
| Social profile / comment card mockup | V3, V7 | Missing | Card template from user-entered handle, avatar and comment | L4 |
| Outro: dim to ~30%, centred logo that recolours, handle | all 8 | Partial: `outro` beat with bokeh | Outro builder with logo asset, gradient sweep, dim, sting | L5, A3 |
| Person cutout with collage stickers behind | V1, V5 | Partial: backdrop swap | Sticker layers, pop-in, drift, shadow | M3 |
| Solid silhouette (black on cream) | V2, V5 | Partial: `match` beat uses a drawn stand-in | Fill the real matte with a colour | M2 |
| Object passing behind the head and in front of the body | V2 | Missing | Depth split of a layer by the matte | M2 |
| Shape masks / track mattes (cross of 5 panels) | V1 | Partial: text matte in `glass` | Mask any layer with a shape, text or another layer | M4 |
| Face-tracking HUD (corner brackets, red handles, live mono readout) | V1, V2 | Partial: tracker exists, only a pick circle is drawn | HUD overlay bound to tracker data | M5 |
| Attach a graphic to the face | V1, V2 | Partial: captions follow the head | Any layer can follow a tracked point | M5 |
| Blur-to-sharp rack focus at a cut | V1, V3 | Missing | Transition library | X1 |
| Dip to black, fade to dim | V1, V2, all outros | Missing | Transition library | X1 |
| Whip / zoom blur, flash and strobe frames | V4, V6 | Partial: whip beat, flash frame transition | Transition library between any clips | X1 |
| White bar wipe intro | V5 | Missing | Transition library | X1 |
| Glitch, RGB split, pixel break, ghosting | V4, V5, V8 | Partial: mosaic beat on text only | Shader FX on footage and text over a time range | X2 |
| Halftone portrait, paper texture, misregistration, flat-colour posters | V6 | Missing | Shader FX and poster template | X2, L6 |
| Light leak, lens flare, red glow | V5, V8 | Partial: `flare` in beats | FX layer usable anywhere | X2 |
| Star burst, "!!" marks, doodles | V1, V6 | Partial: doodle effect | Shape/sticker library | X3 |
| Warm amber grade, grain, vignette, greyscale card | V1, V2, V5 | Partial: grade and LUTs | Grain, vignette and B&W in the grade, grade presets | X2 |
| Cuts and text pops on audio onsets | all 8 | Missing: SFX are placed from caption timing | Onset detection and snap | A1 |
| SFX: pops, whooshes, typewriter clicks, UI blips, stings | all 8 | Partial: 4 synth sounds | Bigger library and user SFX import | A2 |
| Silence before the outro sting | V1, V2 | Missing | Sting builder | A3 |
| Hot, compressed master (peaks at 0 dBFS) | all 8 | Missing | Master bus compressor, limiter, loudness target, ducking | A4 |
| Music bed under voice | implied | Missing | Audio track with waveform | A5 |

## 4. Roadmap

Each slice is sized to land as one pull request with tests. Phases are ordered by how many reference looks they unblock.

### Phase 0: Foundations (unblocks almost everything)

- **F1 Layer compositor.** Split `draw()` into a list of layers (`clip`, `text`, `shape`, `image`, `fx`, `matte`, `comp`) each with `paint(ctx, time)`, drawn in z-order. Keep today's look identical, guarded by the existing render smoke tests plus a snapshot test of a few frames. Add a **nested composition** layer that renders a sub-timeline into an offscreen canvas, which is what the card and split-screen layouts need.
- **F2 Multi-source playback.** A small video element pool so two or more clips decode at once (PiP, before/after, split screen, transitions with overlap). Seek all active sources from one clock and keep export in sync.
- **F3 Keyframes for any property with easing.** Generalise `interpolateTransform` to any numeric property (blur, colour, path offset, mask size) with ease-in/out, cubic bezier and overshoot/back curves, and frame snapping at 24/30/60 fps.
- **F4 Bundled fonts.** Ship open-licence (OFL) fonts loaded with `FontFace` and awaited before preview and export: a grotesk (Inter Display), a condensed (Anton or Bebas Neue), an italic serif (Instrument Serif or Playfair Display), a mono (JetBrains Mono) and a brush script (e.g. Caveat Brush). Allow importing the user's own font files.

### Phase 1: Kinetic text engine (needed by all 8)

- **T1 Rich caption model.** A cue becomes a list of words, each with font, weight, italic, colour, size, emphasis flag and optional subtext line. The inspector edits words individually. Old cues migrate automatically.
- **T2 Per-word animation presets.** Pop with overshoot, blur-in, slide, rise, mask reveal, typewriter with blinking cursor, and stagger controls. All are built on F3 curves so they render the same in preview and export.
- **T3 Emphasis and decorations.** Automatic keyword picking (numbers, negations, the stressed word) with a palette per style. Highlight pill, underline bar, box outline (dashed or solid) that draws on, and a glow sweep behind a phrase.
- **T4 Text on a path.** Arc, wave and freehand bezier paths with per-glyph rotation, animated path offset and wave warp.
- **T5 Free kinetic type layers.** Big headline text with outline, stroke, extrude and stretch, placed in front of or behind the person, with keyframes. The 17 beats in `motion.js` become editable presets built from these layers instead of hard-coded drawings.
- **T6 Platform safe zones.** Toggleable Instagram Reels, TikTok and YouTube Shorts UI guides, captions that automatically stay out of those zones, and an optional visible safe-zone box as a design element.
- **T7 Better transcription.** Offer a larger Whisper model (base or small) alongside `whisper-tiny`, and a word-timing editor to fix words and timings quickly.

### Phase 2: Layouts and templates

- **L1 Card and split layouts.** Before/after (back card: raw clip, greyscale, ~85% scale, about -8°; front card: the finished edit), raw vs edited side by side, labelled tabs, rounded corners, soft shadow, gradient or textured background, title block, CTA and watermark. Built on F1 nested comps and F2.
- **L2 Picture-in-picture.** Device frames (phone, browser, rounded card) holding any clip or a sequence of short clips, with enter/exit animation, over the main clip.
- **L3 List and checklist overlays.** A list whose highlighted row steps forward on markers or at a set interval (the "16 effects" sidebar).
- **L4 Social card mockups.** A profile or comment card built from a handle, avatar and comment text that the user enters. Generic styling, not a copy of any app's interface.
- **L5 Outro builder.** Dip to black, dim to a set level, centred logo, handle and optional CTA, a gradient colour sweep across the logo, and an optional silent gap followed by a sting (A3). The logo is the user's own imported image or a generic built-in glyph. Platform logos are trademarks, so the app does not ship them.
- **L6 Poster frames.** Flat-colour backgrounds with thick type, halftone portrait and star burst, matching the "What is cinematic?" look.
- **L7 Style templates.** Save any project as a template with replaceable slots (footage, text, colours, logo), and apply it to new footage. This is how a user reuses one look across many videos.

### Phase 3: Mattes, cutouts and tracking

- **M1 Better matte.** Higher-resolution segmentation, temporal smoothing and edge feathering, plus an optional WebGPU/WebGL path when available. Measured with the existing device load test.
- **M2 Silhouette and depth split.** Fill the person matte with a colour or gradient. Let any layer be split by the matte so part of it passes behind the head and part in front of the body.
- **M3 Stickers and collage.** Image sticker layers with pop-in, drift and shadow. One-click "make sticker" that cuts the subject out of a still.
- **M4 Shape masks and track mattes.** Rectangle, rounded rectangle, ellipse, cross, polygon, text and layer mattes with feather and keyframes.
- **M5 Tracking HUD and attach.** HUD presets (corner brackets, handle box, crosshair) driven by the face tracker, with a live mono readout of confidence and position. Any layer can follow the face or a picked point.

### Phase 4: Transitions and FX

- **X1 Transition library.** Rack-focus blur, dip to black/white, fade to dim, whip and zoom blur, flash and strobe, white bar wipe, mask reveal, glitch cut and light-leak cut, applied at any clip boundary with a duration handle.
- **X2 Shader FX.** A WebGL2 pass next to the colour grade: RGB split, pixel glitch/displacement, ghost echo, halftone, paper texture and misregistration, grain, vignette, greyscale, glow and light leak. Each applies to a clip, a layer or a time range, with keyframes.
- **X3 Shape library.** Star burst, exclamation marks, arrows, glow trails and hand-drawn doodles as animated shape layers.

### Phase 5: Audio and rhythm

- **A1 Onset and beat detection.** Analyse the speech and music tracks offline, show onset markers on the timeline, and snap cuts, text pops and SFX to them. Autocut uses them too.
- **A2 SFX library.** Add pop, swoosh, typewriter, UI blip, riser, camera shutter and sting to the synthesized set, and allow importing the user's own SFX files.
- **A3 Sting builder.** A short silence then a loud hit, tied to the outro.
- **A4 Master bus.** Compressor and limiter, a loudness target (e.g. -14 LUFS for social), and voice-over ducking for music.
- **A5 Music and audio tracks.** Separate audio lanes with waveforms, fades and trimming.

### Phase 6: Beyond the references

- **B1 Multi-track timeline.** Stacked video and overlay tracks instead of one magnetic track, so B-roll, PiP and layouts are edited directly.
- **B2 Reference-driven auto edit.** Extend `autocut.js` from 6 looks to a planner that reads speech timing, onsets and emphasis, picks a template, places cuts, captions, transitions and SFX, and removes silences (jump cuts).
- **B3 Automatic reframing.** Re-cut 16:9 to 9:16, 1:1 or 4:5 with face-aware crop, and export every aspect ratio in one go.
- **B4 Editing API for AI agents.** A documented project-JSON API (and optionally an MCP server) so Claude or another agent can build the first cut, add titles and fix colour and audio, while the user keeps editing on the same timeline.
- **B5 Brand kit.** Saved fonts, colours, logo, handle and outro, applied to every template.
- **B6 Hosted rendering.** The upload, queue and render-worker design already described in the README, for long or 4K exports.

## 5. Which slices each reference video needs

| Video | Core slices to recreate it |
|---|---|
| V1 before/after card | F1, F2, F3, F4, T1–T3, L1, L5, M3, M4, M5, X1, A1, A3 |
| V2 raw vs edited | F1, F2, F4, T1, T2, T4, T6, L1, L5, M2, M5, X1, X2 (warm grade, grain), A3 |
| V3 / V7 effect demos | F2, T1–T3, L2, L3, L4, L5 |
| V4 / V8 kinetic type | F3, F4, T4, T5, X1, X2, A1 |
| V5 red-armchair interview | T4, T5, M2, M3, X1 (bar wipe), X2 (glitch, flare), L5 |
| V6 "What is cinematic?" | T5, L6, X2 (halftone, paper), X3 (star burst), X1 (flash cuts) |

## 6. Recommended order

1. **Phase 0 (F1, F3, F4)** first, because every later slice needs layers, curves and fonts. F2 can follow right after.
2. **Phase 1 (T1 to T3)** next, because per-word captions appear in all eight references and are the most visible quality jump.
3. **L1 and L5** (card layouts and outro), which together recreate the full V1 and V2 structure.
4. **X1 and A1** (transitions and onset snap), which make every edit feel cut to the beat.
5. Then M, X2/X3, the rest of A, and Phase 6 in the order Shaik prefers.

## 7. Risks and decisions to make

- **Performance.** Multiple decoded videos, shader FX and segmentation all run on the user's laptop in real time. Each slice should report its cost in the device load test, and heavy ones (M1, X2) need a reduced-quality preview mode.
- **Real-time export.** Export currently renders in real time from the canvas. Frame-stepped rendering through Mediabunny would make heavy effects exact instead of dropping frames, and should be considered alongside F1.
- **Trademarks and licences.** The app ships no platform logos and only OFL fonts. Users import their own logos and fonts.
- **Originality.** Templates are built from general controls, with their own names and default copy, not as copies of these creators' videos.

## 8. Questions for Shaik

1. Should the first build start with Phase 0 + Phase 1 as recommended, or would you rather see one complete look (V1 before/after) end to end first?
2. Is the editor meant to stay local-only and single-user, or should B6 hosted rendering move up?
3. Is an AI-agent editing API (B4) something you want early, given the "how Claude edits my videos" theme?
