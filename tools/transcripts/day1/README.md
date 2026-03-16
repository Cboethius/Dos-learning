This folder is for timestamped transcripts derived from the raw Day 1 recordings.

## Option A (recommended): Whisper CLI (timestamped segments)

1) Install prerequisites:
- `ffmpeg` (required by Whisper)
- Python 3

2) Install Whisper:

```bash
python3 -m pip install -U openai-whisper
```

3) Transcribe each recording to WebVTT:

```bash
whisper "assets/videos/raw/<your-file>.mp4" --language en --model small --output_format vtt --output_dir "tools/transcripts/day1"
```

This produces `.vtt` files with timestamps, which you can use to find topic boundaries for `tools/chapters/day1.json`.

## Option B: Manual chaptering (no transcript)

If you already know the topic start/end times, fill them directly into `tools/chapters/day1.json` and cut clips using:

```bash
node tools/cut_clips.mjs tools/chapters/day1.json
```

