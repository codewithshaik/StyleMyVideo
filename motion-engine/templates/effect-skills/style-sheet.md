# Effect Reel style sheet

- **Format:** 9:16, 30 fps. One segment per effect, equal length, then a 2.6 s end card (at most 30% of the video).
- **Composer:** dark #1f1e1d screen, rounded input, the `/command` typed at 75 ms a key from 0.2 s, caret blinking. A pop as it opens, a click on each key.
- **Reveal:** halftone dots shrink away over 0.5 s onto the speaker with the effect already running; whoosh peaks at the fastest moment.
- **Label:** two lines at 84% height, bold sans name in lower case, italic serif "with one prompt" under it, popping in 0.25 s after the reveal.
- **Effects:** drawn from SkillFx / Fx, each with its own sound table shared with its animation (see `templates/effect-skills/SKILL.md`).
- **End card:** "Comment WORD" headline, small "for every prompt" line, grid of up to 9 tiles popping in 0.12 s apart, handle pill with a generic camera glyph.
- **Sound:** one-shot sounds only (the first sound in each library file), each placed so it is heard on its picture event, then moved onto the measured picture frame after render. Music bed at −18 dB under the voice.
- **Never:** brand logos, a real creator's handle or face, or a reference reel's music.
