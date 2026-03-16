#!/usr/bin/env bash
set -euo pipefail

if ! command -v osascript >/dev/null 2>&1; then
  echo "osascript not found (macOS required)."
  exit 2
fi

export_one () {
  local dayId="$1"
  local pptxPath="$2"
  local outDir="$3"

  mkdir -p "$outDir"

  echo "Exporting $dayId slides to PNG..."
  if osascript -e 'tell application "Keynote" to version' >/dev/null 2>&1; then
    osascript "scripts/export_pptx_slides_to_png_keynote.applescript" "$pptxPath" "$outDir"
  else
    osascript "scripts/export_pptx_slides_to_png.applescript" "$pptxPath" "$outDir"
  fi
  python3 "tools/rename_slide_images.py" "$outDir" || true
  echo "Done: $outDir"
}

export_one "day2" "imports/eml_attachments/Mail Attachment-1/NS 2026-March_HRES_DAY2.pptx" "assets/slides/day2/images"
export_one "day3" "imports/eml_attachments/Mail Attachment-2/NS 2026-March_HRES_DAY3.pptx" "assets/slides/day3/images"
export_one "day4" "imports/eml_attachments/Mail Attachment-3/NS 2026-March_HRES_DAY4.pptx" "assets/slides/day4/images"
export_one "day5" "imports/eml_attachments/Mail Attachment-4/NS 2026-March_HRES_DAY5.pptx" "assets/slides/day5/images"
export_one "day6" "imports/eml_attachments/Mail Attachment/NS 2026-March_HRES_DAY6.pptx" "assets/slides/day6/images"

echo "All exports attempted."

