---
name: effect-skills
description: Add one-prompt effect skills (glass graph, toggles, tier list, split headline, LED words, match cut, 3D carousel, proof cards, over-the-shoulder zoom, episode timeline, neon word, slash-command typing, end grid, dot and scan reveals and every other engine effect) to a video by their /name, or make a whole effect reel, with every sound on its frame.
---

# Effect skills

Every effect is a skill with a `/name`. Use it from Claude (MCP tools) or the MCP studio ("/" box under the prompt); both call the same tool.

## From Claude

1. `list_skills` (optionally `query: "glass"`) lists every skill: what it does, `engine` or `editor`, params, sounds.
2. `apply_skill` with `skill: "/glass-graph"`, `at` (seconds), optional `duration` and `params`
   (for example `{label: "Retention", value: 69, suffix: "%"}`). Or call the skill's own tool, e.g. `skill_glass_graph`.
   Editor skills (`/effect-orbit`, `/motion-slam`, `/caption-neon`, `/transition-whip-left`, `/sfx-pop` ...) run their editor tool.
3. `render_with_motion_engine` renders the project with its effect skills and measures it.
4. A whole reel: `make_video_from_prompt` with "make an effects reel", or a motion-engine job with
   `"preset": "effect-reel", "params": {"skills": ["glass-graph", "toggles", "tier-list"], "word": "“STYLE”", "handle": "@you"}`.

Prompt words pick skills too: "glass graph", "toggles", "tier list", "split headline", "LED words", "match cut", "carousel",
"over the shoulder", "proof cards behind me", "episode", "neon word", "end grid", "freeze frame", "text behind me",
"colour grade wipe", "dot reveal", "scan reveal", or a typed `/skill-name`.

## The skills

| /name | What it does | Sounds |
|---|---|---|
| /glass-widgets | Frosted stat, progress and profile cards around you, an "Edited by" pill | pop per card |
| /glass-graph | Glass card, a number counts up, a line climbs | pop in, click as the count lands |
| /toggles | iOS switches flip on one by one | pop in, click per toggle |
| /tier-list | Items drop into S to D rows, status pill turns "Ranked" | pop per item |
| /split-headline | A headline panel slides over half the frame, one word highlighted | whoosh on the slide, click on the highlight |
| /led-words | Words pushed through an LED dot screen, one at a time | click per word |
| /match-cut | One highlighted word holds still while the page behind it cuts | shutter per page |
| /carousel-ring | Your clips on a spinning 3D ring | whoosh as it spins up |
| /stat-cards, /proof-cards-behind, /over-the-shoulder-zoom | Before/after or proof cards beside or behind you, optionally with a push-in | pop per card |
| /episode-timeline | Red grade, EP title, REC timecode, editor timeline | impact, click on REC |
| /neon-word, /spotlight-word | Outlined neon word behind you (with the room going dark) | impact |
| /slash-command | A /command types into a chat composer | pop as it opens, click per key |
| /label-caption | Bold line plus an italic serif line ("glass graph / with one prompt") | none |
| /card-frame | Your shot in a rounded card over a blurred copy | none |
| /end-grid | "Comment WORD" over a grid of every effect, then your handle | pop, pop per tile |
| /freeze-frame | Freeze, white-outline cut-out, name tag | shutter, pop |
| /text-behind | A huge number or word behind you | impact |
| /color-grade-wipe | Slider wipes from flat to graded | whoosh |
| /dot-reveal, /scan-reveal | Halftone dots or a scan line reveal the shot | whoosh |

Plus every engine effect (orbit, zoom-through, vertigo, clone, shatter, comments, chips, checklist, prompt-box ...) and every editor
clip effect, motion graphic, subtitle style, template, transition, look, graphic, person effect and sound.

## Sound sync rules

- A sound belongs to a picture event and is placed so it is **heard** on it: a hit's attack, a whoosh's or riser's peak.
- Only the first sound in a library file plays (packs of clicks or pops are cut after the first).
- After the render each sound is moved onto the frame its picture actually changes; QA then measures every cue
  (heard within 25 ms of its placement, within one frame of its picture) and fails the render if one is off.
- In the editor, `edit_audio` → `sync_sounds` (and the QA check "sfx_sync", fixed automatically) moves every sound so it is heard
  on the caption, title, effect or cut it belongs to; `sfx_on_captions` adds a tap on every caption as it lands.
