# Local reference intelligence

This optional offline pipeline indexes user-provided reels and generates structured, candidate-only editing guidance. It does not install itself into the hosted editor. Private source media, extracted assets, models, local annotations and output catalogs remain outside Git.

- See [capabilities](VIDEO-INTELLIGENCE-CAPABILITIES.md) and [library rules](VIDEO-ASSET-LIBRARY-RULES.md).
- Start with `python3 scripts/reels-category-batch.py --help` and `python3 scripts/video-intelligence.py --help`. Use the local Python dependencies in `video-intelligence/requirements.txt` and the configured system tools.
- Start the independent stdio MCP with `node mcp/private-video-library.js`. To use a library outside the checkout, set `STYLE_MY_VIDEO_REFERENCE_LIBRARY` to its absolute asset-library directory.
- Source-specific visual refinements can be supplied as ignored JSON files under `out/video-intelligence/`: `review-annotations.json` maps filenames to scene IDs and label/crop arrays; `refinement-overrides.json` contains `preferred_frames` (filename → scene ID → frame number) and `asset_overrides` (reference name → frame number and normalized box).
- The tools expose reference recipes and storyboard guidance, not rights-cleared assets. Production use requires authorization and independent visual review. No hosted routes serve private files.
