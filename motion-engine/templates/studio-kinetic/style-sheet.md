# Studio Kinetic: style sheet

This sheet comes from three reference reels Shaik shared (474×810, 436×810 and 492×810 screen recordings at 60 fps, 7–10 s each). I studied every cut with 60 fps bursts using `eyes`, then measured the audio. The engine preset `studio-kinetic` rebuilds the style in code. It copies none of their footage, images, music or characters.

## Structure (all three reels follow it)

| Beat | Time | What happens |
|---|---|---|
| Hook | 0–0.5 s | Top-down desk shot. A huge 3D extruded, glowing title is half off-frame ("…CE", "RE…", "CLAUDE CAN REPLACE EDITOR..!"). An LED halftone dot grid flashes over the first 0.15 s. |
| Studio A | 0.5–3.4 s | The cut-out speaker sits on a styled stage. It opens with a theme-colour duotone flash that drains from top to bottom (0.35 s). A small text line and a big display word build up on the beat. |
| Insert | ~1.6–2 s | One full-screen illustration (an astronaut in two of the three), a picture-in-picture card, or a collage. It carries a select-box line plus a big word. |
| Studio B | ~2 s | Back to the speaker, with a new line and big word. Social cards fan in beside them. |
| Outro | 0.5–1.5 s | A dark end card with a small "To" over a bracketed glowing word, or a poster collage with a meme sticker landing on the face. |

The pace is 25–42 cuts a minute, and every element enters on a beat of the bed (143.6 BPM, 0.418 s per beat). There is no voice-over and no subtitles. The music carries the reel, and the text is the script.

## Stage (background)

- The subject is cut out and placed centre-bottom, about 72% of the frame height, with a soft contact shadow on the floor.
- **Spotlight:** a cone from the top centre and an elliptical pool of light on the floor. The rest falls off to near-black, with a heavy vignette. Ref 1 and ref 3 use it.
- **Glass card:** a rounded rectangle behind the subject with a gradient border (blue to teal) and a faint inner glow, and the subject overlaps its bottom edge (ref 1).
- **Light studio (ref 2):** a seamless off-white cyclorama with a floor shadow and no spotlight.
- **Themes:**
  - neon blue on black (#1E6BFF, #36C6FF and #0A0F1E)
  - crimson on white (#D3122C and #F3F1F2)
  - burgundy and cream (#5A0A1C and #F7EBDD, with a magenta flash #FF2FB4)

## Typography

- **Small line:** a light grotesk (Inter 300–400) at 5–6% of the frame width, set above or beside the head. Each word fades up from 6 px blur and a 6–10° tilt with a 0.07 s stagger. A "•••" dot leader often comes first.
- **Big word:** a heavy display face, about 26–30% of the frame width for a short word. It sits behind the head (the subject overlaps it).
  - Neon theme: a blue gradient fill with an outer glow and a 6–10 px 3D extrusion.
  - Red theme: a red-to-dark-red gradient with a soft drop shadow.
  - Letters slide in from the left with motion blur, 0.04 s apart, about 0.25 s in total, and the word ends with a 2–4% scale settle.
  - Second big words take an outline or stroke version ("Impossible" in ref 1, "Agency" in ref 2).
- **Select box:** a phrase in a thin white rectangle with four square corner handles, like a design-app text selection. A theme-colour highlight bar fills behind it from left to right (0.3 s) while the words type in.
- **Corner brackets:** ⌜ ⌟ L-shaped corners draw around a big word.
- **Boxed word (ref 3):** one word in a white rounded box with dark text, next to a plain word ("Not [because]").
- **Arc text (ref 3):** a curved line tilted in 3D, with a light silver gradient.
- **Serif line:** a small Times-style serif headline on the poster collage.

## Motion graphics and decorations

- Crosses (× and +) pop in with a 90° spin and settle, two or three per shot.
- Pixel blocks are clusters of 2–6 squares in the theme colour. They flicker on, step around and vanish, usually in the top corners and around the big word.
- A row of 6 small squares lights up one per frame above the head (ref 1).
- A hand-drawn scribble ring draws around the small line (0.3 s).
- A scribble arc sweeps around the subject with a blue-to-white gradient stroke (ref 1, 7.2–7.8 s).
- Pill and chevron shapes (rounded capsules and a "‹") fly in from the corners in the theme colour (ref 1).
- Asterisk sparkles (✱) twinkle slowly, and blob outlines (organic white rings in groups of 3) float (ref 3).
- Pill widgets: a loading capsule with 3–4 dots filling, and a waveform capsule (ref 3).
- Social cards are phone-screen cards that fan in beside the subject, 3 to 4 of them, 0.12 s apart, with a slight tilt (refs 1 and 2).
- A picture-in-picture photo card with a theme-colour border and a halftone burst behind it (ref 2).
- A phone frame over the background image types its text in (ref 2).
- Sticker icons (a rocket and a play button) drift slowly (ref 2).
- The meme "deal-with-it" sunglasses drop onto the face and lock to the head track (ref 3).

## Transitions

1. **Duotone drain:** the new shot starts fully tinted in the theme colour (cyan or magenta), and the tint drains down the frame over 0.35 s with a ragged edge. A halftone dot border shrinks away at the same time.
2. **Halftone burst:** a ring of halftone dots expands from the centre and fades (0.3 s).
3. **Pixel dissolve:** blocks in the theme colour cover the cut for 3–4 frames.
4. **Zoom blur:** a 1.15× push with a 12 px blur on the outgoing shot (ref 2 CEO → next).
5. **Light streak:** a wavy white-hot streak with a red glow sweeps up through the subject (ref 2, 1.6 s).
6. **LED dot screen:** a halftone LED grid over the hook for its first 0.15 s.

## Sound

- One music bed for the whole reel. All three references use the same licensed vocal track, so the engine uses its own original 144 BPM bed instead.
- High-frequency bursts line up with the transitions (ref 2 at 1.75 s, ref 3 at 5.2 s), which points to soft whooshes on the cuts. The rest is the track's own hi-hats. Local analysis can't separate the two for certain.
- Loudness was −13.4 to −14.2 LUFS with a true peak of −0.7 dBTP. The engine targets −14 LUFS with a −1.5 dBTP peak.
- Engine sound plan:
  - a whoosh on every transition, with its peak on the cut
  - a soft pop as each big word lands
  - a light click as a select box fills
  - a short riser into the outro

## Grade

The stage is clean and contrasty. The subject is lifted and lightly sharpened. Cool themes get a slight blue tint in the shadows.
