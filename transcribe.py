"""Extract timestamped words from a locally supplied media file."""
import json
import sys
from pathlib import Path

import mlx_whisper

source, output = sys.argv[1:]
result = mlx_whisper.transcribe(
    source,
    path_or_hf_repo="mlx-community/whisper-tiny",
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
