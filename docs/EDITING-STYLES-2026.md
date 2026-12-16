# Editing styles and creative assets · research pass

Updated 16 December 2026. Short-form formats change week by week, so this is a curated style kit, not a promise to mirror every creator trend or social platform effect.

## Research signals

- Later's December 2026 Reels roundup includes swipe-driven reveals and quick visual recaps. Its 2026 examples also describe leg-swipe cuts, stomp-to-reveal framing, and layered cutout imagery. These are reference patterns: the editor offers manually timed transitions and layouts, not automatic recognition of a leg swipe or stomp. [Later · Instagram Reels trends](https://later.com/blog/instagram-reels-trends/)
- Word-by-word captions, active-word color, karaoke highlighting, short grouped phrases, and boxed/high-contrast captions recur in current short-video caption guides. The editor keeps caption wording and timing editable and exposes design separately from animation. [shortshort · word-by-word captions](https://www.shortshort.io/learn/word-by-word-captions) · [Zella · short-form caption styles](https://zellahq.com/blog/best-caption-styles-for-short-form-video/)
- Trend audio, fonts, and creator footage are not automatically reusable because they appear in a trend roundup. Use platform-cleared audio or assets whose reuse rights are documented.

## Style kit in the editor

### One-click edit looks

- Head Halo typography
- Head-lock kinetic
- Neon showcase
- Ivory portrait cards
- Floating street captions
- Cinematic interview
- Handmade zine collage
- Editorial documentary
- Product proof split-screen

Auto edit applies a named caption animation/design, a frame treatment, optional head tracking, and generated sound cues. Users can turn tracking or sounds off and continue changing the result.

### Caption designs and motion

Designs: Creator bold outline, Marker highlight, Word pop box, Neon glow, Editorial serif, Zine cutout, and Clean minimal.

Animations: Head Halo, Karaoke highlight, Float, Rise, Pop, Bounce, Slide, Typewriter, Fade, Scroll, Static, Impact pop, and Soft drift.

Per-video controls include size, opacity, highlight color, typeface from the local font catalog, height for non-tracked captions, and offset for head-following captions. The head halo keeps its mixed outlined/fill and serif/sans word treatment, with selectable font, size, opacity, and horizontal/vertical offsets around the tracked head. Each caption can override the clip's design and animation. Head tracking retains the existing manual face-pick, camera lock, subtitle follow, and combined lock modes. The tracker still needs a reselect when it loses a face or the crop reaches its limits.

### Frames and transitions

Frame treatments: Full frame, Neon showcase, Ivory portrait cards, Gradient frame, Soft-focus frame, Cut-and-paste zine, Magazine poster, and Split-screen comparison.

Transitions: Cut, Flash, Vertical reveal, Color wipe, Whip streak, Motion-match slash (manual timing), and Impact ring. A motion-match transition is a visual overlay; it does not detect matching movement between two shots.

### Clip effects and graphic assets

The effect gallery includes the existing orbit cards, layered wall, interface, frame break, zoom, phone, checklist, headline wall, zoom-through, chart, pull-back, green screen, paper cut, doodle, vertigo, cover story, and glass type treatments, plus Zine Collage and Close/Wide Split, and now Fire Wipe, Lightning Flash, Frost Spread, and Pixel Shatter — canvas-rendered motion-graphics looks in the spirit of the categorized effect libraries reviewed below (fire, lightning, ice, impact). The local Creative Assets tab can place license-filtered motion graphics and design files on the graphics track.

### Procedural sound effects

Beyond the original 13 synthesized cues (boom, hit, whoosh, tick, pop, swoosh, type, blip, riser, shutter, sting, glitch, bell), the SFX engine now also synthesizes `coin`, `laser`, `powerup`, `explosion` (game), `notify`, `success`, `error`, `toggle` (UI), `wind`, `rain` (nature), and `arcade`, `chip` (retro) — all generated at request time in the browser with the same noise/tone-plus-envelope technique as the originals, so there is nothing to license or ship. `soundStyles` groups every id into one of these job-categories via the new `soundCategories` export, and both are exposed through the MCP `list_style_catalog` tool (`soundEffects`, `soundCategories`, and the previously unexposed clip-effect gallery as `clipEffects`).

### 2026-12 review: open-source video-tooling repos

Reviewed eight GitHub repos pitched as "turn Claude into a motion designer" (lemo-opuscar, three.js, mcp-for-blender, video-shotcraft, pixelfx, earshot, ClaudeAnimationBase, huashu-design). Two informed this pass directly:

- **earshot** ([Leonxlnx/earshot](https://github.com/Leonxlnx/earshot), MIT) — a procedural-SFX MCP server whose catalog is organized by job (`ui`, `game`, `action`, `nature`, `retro`, …) rather than by waveform. No code was copied — its code is Python/numpy and this editor's audio has to run as Web Audio in the browser — but its category taxonomy shaped the new `soundCategories` grouping above.
- **pixelfx** ([patch-gg/pixelfx](https://github.com/patch-gg/pixelfx), MIT) — a categorized canvas effect library (fire, ice, lightning, explosions, weather). No source was vendored (its pipeline targets a standalone pixel-art canvas and ffmpeg export, not this editor's `paintEffect` compositor), but its category list is what the four new clip effects above are modeled on.

The other six don't fit this editor as runtime engines: `mcp-for-blender` and `three.js` are 3D tools with no role in a 2D timeline editor; `lemo-opuscar` generates whole films via its own Playwright/ffmpeg pipeline at a different granularity than a single clip effect, and its style docs are CC BY-NC (non-commercial); `video-shotcraft`'s "shot card" taxonomy and `ClaudeAnimationBase`'s single-mascot kit didn't map onto anything this editor currently needs; `huashu-design` ships its own bundled SFX files, which would need their own license check before use rather than a code integration.

### 2026-12 review, round 2: 15 more repos from a social post

A follow-up list ("Turn Claude into a Video Editor") named 15 more repos. All 15 exist (verified by `git ls-remote` before cloning any of them), but almost none of them are runtime code this browser editor can call — most are **Claude Code/Codex agent skills**: instructions plus offline tooling the agent runs on your machine (Node/Python/Playwright/ffmpeg, sometimes a GPU model), not a library this project imports. Specifically:

- `yt-dlp`, `openai/whisper` — already covered: downloading isn't in scope for this local-first editor (kids-shorts-studio handles that), and on-device Whisper transcription is already built in.
- `kajisho5/ffmpeg-skill`, `remotion-dev/skills`, `CloudAI-X/threejs-skills`, `Impertio-Studio/Three.js-Claude-Skill-Package` — agent skills that teach a coding agent FFmpeg/Remotion/Three.js APIs, or hand it an FFmpeg MCP server. Useful to *me* (Claude) when scripting video work outside the browser, not something to embed in this project, which has no FFmpeg, Remotion or Three.js dependency.
- `WyattBlue/auto-editor`, `kurbaitaev/ghost-editor`, `AgriciDaniel/claude-shorts`, `mattypark/Motion-graphics-skill` (Motion Video Director) — overlap with features this editor already has natively (silence removal, auto-edit looks, head-tracking reels) but are themselves agent-driven offline CLIs, not in-browser code.
- `heygen-com/hyperframes` — HeyGen's own large monorepo; not evaluated for integration here.
- `iart-ai/motion-skills`, `Barty-Bart/motion-graphics` — the closest in spirit (code-drawn canvas animation, word-timed B-roll, on-device object separation via SAM 2.1), but their actual pipelines run headless Chromium/ffmpeg/an ML segmentation model outside the browser. One piece *was* genuinely portable — see below.
- `LPengYang/MotionClone` — an academic diffusion-model paper implementation (training-free motion transfer for video generation); a different domain (GPU research code) with no connection to a browser timeline editor.
- `zhuyansen/awesome-claude-video-skills` — a curated link list (691 repos indexed by a third-party site), not code.

**What was actually added:** `spring()` and three new named easings (`springSmooth`, `springBouncy`, `springSnappy`) in `public/keyframes.js` — a closed-form damped-spring curve adapted from the MIT-licensed engine in `Barty-Bart/motion-graphics` (`skills/motion-broll/engine/motion.js`), retuned for this editor's normalized 0–1 easing convention. Because every existing easing picker (Fusion keyframes, layer entry/exit animation) already lists every name in `easings`, the three new curves appear there with no further wiring — see `THIRD-PARTY-NOTICES.md` for the attribution.

### 2026-12 review, round 3: `awesome-opus5-5-videos`

A social post pointed at `yihui-dev/awesome-opus5-5-videos` as a repo to clone for this editor. Cloned it (verified it exists first with `git ls-remote`) and read its actual contents rather than assuming from the post: it is **703 individually attributed prompts** (`prompts/*.md` plus `data/videos.json`), each one creator's own text prompt and a link to their original post, that they used to ask Claude Opus 5.5 to *write a one-off HTML/Canvas/Three.js/GLSL program* that renders a video — a completely different architecture from this editor (a structured timeline + reusable style catalog). There is no shared engine or library code in it to import, and the individual prompts and linked media are other people's creative work, not something to copy wholesale into this project.

What *was* useful, and genuinely new: the repo's own `data/videos.json` tags each of the 703 entries by category and rendering technique, so the aggregate numbers are a real signal for what currently-viral Opus-made motion graphics actually use — `canvas` (267), `svg` (183), `threejs` (131), `shader` (92), `gsap` (86), `css` (57), plus smaller counts for audio, particles, pixel and physics effects, split across `motion` (369), `3d` (117), `explainer` (116) and `interactive` (101) categories. This editor's canvas effects already cover the `canvas`/`pixel` end well (including the `shatter` tile effect from round 1); the shader-glow and 3D-parallax looks were the two gaps. Added two more full-resolution canvas effects to close them without adding a WebGL or Three.js dependency:

- **Plasma Glow** (`plasma`) — layered radial gradients in additive (`lighter`) blend mode, animated by sine functions of time and position, giving the glowing-color-field look usually built with a GLSL shader.
- **Parallax Drift** (`parallax`) — three depth-staggered copies of the shot (via the existing `card()` helper) drifting at different speeds with depth-based blur and darkening, giving the pseudo-3D dolly-parallax look usually built in Three.js.

Both are original implementations in `public/effects.js`, not ports of anything in the cloned repo (which contains no reusable rendering code to port).

## Downloaded local library

Style My Video points at the sibling `kids-shorts-studio/_creative_assets` catalog. Its index has 2,748 media entries: 456 sound effects, 69 music files, 95 motion graphics, 869 design assets, 57 LUTs, 9 fonts, and 1,193 reference/preview items. The indexed set contains 2,741 CC0 entries and 7 SIL Open Font License entries. Each card exposes creator/source, license, and local evidence; the media collection is excluded from this Git repository and is not uploaded by the editor.

The ANVE motion pack's own [media license](https://github.com/ANVEAI/motion-pack/blob/main/LICENSE-MEDIA) identifies its generated media and LUTs as CC0; its code and fonts have separate licenses. Kenney's [UI Pack](https://kenney.nl/assets/ui-pack) is marked CC0 on the source page. Keep those distinctions when copying anything out of the catalog.

## Not included in the phrase “everything”

There is no finite or reliable download of every style that is trending online. Trends, music, and social-platform effects change continuously. This library is a curated, indexed set—not a complete copy of online media. We did not import third-party copyrighted trend audio, download arbitrary social videos, or claim the local assets are included in a hosted deployment. Additional packs should be added only with their source, exact license evidence, creator, checksum, and asset category recorded in the index.

## Source pages reviewed

- [Later · Instagram Reels trends (weekly, 2026)](https://later.com/blog/instagram-reels-trends/)
- [shortshort · word-by-word caption timing](https://www.shortshort.io/learn/word-by-word-captions)
- [Zella · short-form caption presets](https://zellahq.com/blog/best-caption-styles-for-short-form-video/)
- [ANVE · media license](https://github.com/ANVEAI/motion-pack/blob/main/LICENSE-MEDIA)
- [Kenney · UI Pack](https://kenney.nl/assets/ui-pack)
