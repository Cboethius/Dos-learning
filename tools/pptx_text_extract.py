#!/usr/bin/env python3
from __future__ import annotations

import argparse
import re
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET


NS = {
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
}


def extract_slide_text(xml_bytes: bytes) -> str:
    try:
        root = ET.fromstring(xml_bytes)
    except Exception:
        return ""
    texts = []
    for node in root.findall(".//a:t", NS):
        if node.text:
            texts.append(node.text)
    # Keep some structure but not too noisy
    out = "\n".join(texts)
    out = re.sub(r"\n{3,}", "\n\n", out).strip()
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description="Extract slide text from a PPTX.")
    ap.add_argument("pptx", help="Path to .pptx")
    ap.add_argument("--out", help="Output .txt path (defaults next to pptx)")
    args = ap.parse_args()

    pptx_path = Path(args.pptx).expanduser().resolve()
    if not pptx_path.exists():
        raise SystemExit(f"Missing: {pptx_path}")

    out_path = Path(args.out).expanduser().resolve() if args.out else pptx_path.with_suffix(".txt")

    with zipfile.ZipFile(pptx_path, "r") as z:
        slide_names = [n for n in z.namelist() if n.startswith("ppt/slides/slide") and n.endswith(".xml")]
        # slide1.xml, slide2.xml ... sort numerically
        def slide_key(n: str) -> int:
            m = re.search(r"slide(\d+)\.xml$", n)
            return int(m.group(1)) if m else 10**9

        slide_names.sort(key=slide_key)
        lines = []
        for name in slide_names:
            xml = z.read(name)
            text = extract_slide_text(xml)
            slide_num = slide_key(name)
            lines.append(f"===== Slide {slide_num} =====")
            lines.append(text if text else "(no text)")
            lines.append("")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(lines), encoding="utf-8", errors="replace")
    print(out_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

