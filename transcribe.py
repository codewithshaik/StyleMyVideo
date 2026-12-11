"""Extract timestamped words from a locally supplied media file."""
import json
import sys
from pathlib import Path

import mlx_whisper

source, output = sys.argv[1:3]
model = sys.argv[3] if len(sys.argv) > 3 else "mlx-community/whisper-tiny"
if not model.startswith("mlx-community/whisper-"):
    raise SystemExit("unsupported model")
result = mlx_whisper.transcribe(
    source,
    path_or_hf_repo=model,
    word_timestamps=True,
    verbose=None,
)
words = [
    {"text": word["word"].strip(), "start": word["start"], "end": word["end"]}
    for segment in result["segments"]
    for word in segment.get("words", [])
    if word["word"].strip() and word["end"] >= word["start"]
]
Path(output).write_text(json.dumps(words), encoding="utf-8")
