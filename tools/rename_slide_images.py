#!/usr/bin/env python3
from __future__ import annotations

import re
import sys
from pathlib import Path


def pad3(n: int) -> str:
    return str(n).zfill(3)


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python3 tools/rename_slide_images.py <dir>", file=sys.stderr)
        return 2
    d = Path(sys.argv[1]).expanduser().resolve()
    if not d.exists() or not d.is_dir():
        print(f"Not a directory: {d}", file=sys.stderr)
        return 2

    # Common export patterns:
    # - Slide1.PNG, Slide2.PNG ...
    # - Slide 1.png ...
    # - images.001.png (Keynote export)
    candidates = sorted([p for p in d.iterdir() if p.is_file() and p.suffix.lower() in (".png", ".jpg", ".jpeg")])
    if not candidates:
        print("No images found to rename.", file=sys.stderr)
        return 2

    renamed = 0
    for p in candidates:
        idx = None

        m = re.search(r"(?i)\bslide\s*([0-9]+)\b", p.stem)
        if m:
            idx = int(m.group(1))
        else:
            # Keynote-style "images.001"
            m2 = re.search(r"\.([0-9]{1,4})$", p.stem)
            if m2:
                idx = int(m2.group(1))

        if idx is None:
            continue

        new_name = f"slide-{pad3(idx)}.png"
        new_path = d / new_name
        if new_path == p:
            continue
        if new_path.exists():
            # Don’t overwrite; skip.
            continue
        p.rename(new_path)
        renamed += 1

    print(f"Renamed {renamed} file(s) in {d}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

