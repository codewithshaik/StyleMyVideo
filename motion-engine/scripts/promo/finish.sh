#!/bin/bash
# Final sound for a rendered app-promo job:  scripts/promo/finish.sh <job> <9x16|16x9>   (run from motion-engine)
# Writes out/<job>-<ratio>.final.mp4 (full quality) and out/share/<job>-<ratio>.mp4 (about 17 MB for 47 s, for sending),
# then prints the loudness (want about -14 LUFS, peak at or under -1), the size and the length.
set -euo pipefail
JOB=$1; R=$2; J=jobs/$JOB; O=$J/out/$JOB-$R; PY=${MEDIAPIPE_PYTHON:-$HOME/AIVideoTools/mediapipe-env/bin/python}
MUSIC=$(node -e 'const m=require(require("path").resolve(process.argv[1])); if(!m.music) throw new Error("the manifest has no music"); console.log(m.music)' "$J/manifest.json")
case "$MUSIC" in /*) ;; *) MUSIC=$J/$MUSIC ;; esac
D=$(ffprobe -v error -select_streams v -show_entries stream=duration -of csv=p=0 "$O.mp4" | tr -d ',')
S=$J/out/share/$JOB-$R.mp4; mkdir -p "$J/out/share"
"$PY" -I scripts/py/app_promo_mix.py "$O.sfx.json" "$MUSIC" "$D" "$O.mix.wav" "$O.fx.wav"
ffmpeg -nostdin -v error -y -i "$O.mp4" -i "$O.mix.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -movflags +faststart "$O.final.mp4"
ffmpeg -nostdin -v error -y -i "$O.mp4" -i "$O.mix.wav" -map 0:v -map 1:a -c:v libx264 -preset medium -b:v 2900k -maxrate 6500k -bufsize 9000k -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -movflags +faststart "$S"
ffmpeg -nostdin -hide_banner -nostats -i "$S" -vn -af ebur128=peak=true -f null - 2>&1 | grep -E " I:|Peak:" | tail -2
ffprobe -v error -show_entries stream=codec_type,width,height,duration:format=size -of csv=p=0 "$S"
