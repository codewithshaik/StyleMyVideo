"""Download only the weights used by Reelcraft's default distilled pipeline."""
import os
import sys
from pathlib import Path

import mlx.core as mx
from huggingface_hub import snapshot_download

if not mx.metal.is_available():
    raise RuntimeError("The LTX engine could not access a Metal device.")

binary, *arguments = sys.argv[1:]
if "dgrauet/ltx-2.3-mlx-q4" in arguments:
    print("Preparing the LTX draft weights. This is a one-time download.", flush=True)
    local_weights = snapshot_download(
        "dgrauet/ltx-2.3-mlx-q4",
        allow_patterns=[
            "LICENSE", "*.json", "connector.safetensors",
            "transformer-distilled-1.1.safetensors",
            "vae_encoder.safetensors", "vae_decoder.safetensors",
            "audio_vae.safetensors", "vocoder.safetensors",
            "spatial_upscaler_x2_v1_1.safetensors",
        ],
        max_workers=3,
    )
    arguments[arguments.index("dgrauet/ltx-2.3-mlx-q4")] = str(Path(local_weights))
    print("Draft weights resolved. Starting inference.", flush=True)
os.execv(binary, [binary, *arguments])
