# Effect Reel · 3D & cut-outs

A spinning 3D carousel of clips, a freeze-frame sticker with a name tag, a number behind you, proof cards behind you, a colour-grade wipe and an over-the-shoulder push-in.

Each segment runs (length of the video minus the end card) / 6:

| # | Composer types | Then | Sounds |
|---|---|---|---|
| 1 | `/carousel-ring` | dot reveal onto you with `carousel-ring` and the label "carousel ring / with one prompt" | pop as the composer opens, click per key, whoosh on the reveal, then carousel-ring's own hits |
| 2 | `/freeze-frame` | dot reveal onto you with `freeze-frame` and the label "freeze frame / with one prompt" | pop as the composer opens, click per key, whoosh on the reveal, then freeze-frame's own hits |
| 3 | `/text-behind` | dot reveal onto you with `text-behind` and the label "text behind / with one prompt" | pop as the composer opens, click per key, whoosh on the reveal, then text-behind's own hits |
| 4 | `/proof-cards-behind` | dot reveal onto you with `proof-cards-behind` and the label "proof cards behind / with one prompt" | pop as the composer opens, click per key, whoosh on the reveal, then proof-cards-behind's own hits |
| 5 | `/color-grade-wipe` | dot reveal onto you with `color-grade-wipe` and the label "color grade wipe / with one prompt" | pop as the composer opens, click per key, whoosh on the reveal, then color-grade-wipe's own hits |
| 6 | `/over-the-shoulder-zoom` | dot reveal onto you with `over-the-shoulder-zoom` and the label "over the shoulder zoom / with one prompt" | pop as the composer opens, click per key, whoosh on the reveal, then over-the-shoulder-zoom's own hits |
| end | | "Comment “PROMPT”" over a grid of every effect, then your handle | pop, pop per tile |

Job: `"preset": "effect-reel", "params": {"theme": "depth-3d"}`. Change the segments with `skills`, the end word with `word`, and each effect's content with `skillParams`.
