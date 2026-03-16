# DOS Learning Platform (static web app)

Static HTML/CSS/JS learning platform for **Dolphin Operating System (DOS)** training, organized by **Day → Topics**, with **per-topic video clips**, **slides**, and an **end-of-day quiz**.

## Run locally

Because the app loads JSON via `fetch()`, run a local static server from this folder:

```bash
python3 -m http.server 5173
```

Then open:
- `http://localhost:5173`

## Add Day 1 assets

### 1) Raw recordings (input)
Drop the full meeting recordings into:
- `assets/videos/raw/`

### 2) Slides (PDF)
Export the Day 1 PowerPoint to PDF and place it at:
- `assets/slides/day1/day1.pdf`

The app embeds that PDF on each topic page.

## Create per-topic clips (output)

1) Fill topic timestamps in:
- `tools/chapters/day1.json`

2) Generate clips:

```bash
node tools/cut_clips.mjs tools/chapters/day1.json
```

This will write:
- `assets/videos/clips/day1/intro_dos_databases.mp4`
- `assets/videos/clips/day1/business_introduction.mp4`
- `assets/videos/clips/day1/kt_operations_navigation.mp4`

If `ffmpeg` is missing, install it first (macOS commonly via Homebrew).

## Update training content (no code changes)

- Day list: `content/days.json`
- Day 1 content: `content/day1.json`
  - Topics (titles, key points, clip paths)
  - Quiz (questions/options/answers)

