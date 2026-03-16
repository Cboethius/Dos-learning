#!/usr/bin/env bash
set -euo pipefail

RAW_DIR="assets/videos/raw"
OUT_DIR="tools/transcripts/day1"

if ! command -v whisper >/dev/null 2>&1; then
  echo "Missing 'whisper' CLI."
  echo "Install: python3 -m pip install -U openai-whisper"
  exit 2
fi

mkdir -p "$OUT_DIR"

shopt -s nullglob
files=("$RAW_DIR"/*.mp4)
if [ ${#files[@]} -eq 0 ]; then
  echo "No MP4 files found in $RAW_DIR"
  exit 2
fi

for f in "${files[@]}"; do
  echo "Transcribing: $f"
  whisper "$f" --language en --model small --output_format vtt --output_dir "$OUT_DIR"
done

echo "Done. Transcripts in $OUT_DIR"

